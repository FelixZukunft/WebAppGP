// Wireframe I: welcome and sign-in. Two steps on one screen:
// 1. type the student ID  ->  the server sends a code to <ID>@ntu.edu.tw
// 2. type the 6-digit code ->  signed in
import { NTU_EMAIL_DOMAIN, studentIdSchema } from "@buju/shared";
import { useState, type FormEvent } from "react";
import { useRequestCode, useSignIn } from "../api";
import { Button, Contours, ErrorNote, Field, TextInput } from "../components/ui";

export function SignIn() {
  const [studentId, setStudentId] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [testAccount, setTestAccount] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const requestCode = useRequestCode();
  const signIn = useSignIn();

  function sendCode(event: FormEvent) {
    event.preventDefault();
    // the same rule the server uses, checked here first so the student gets the answer at once
    const checked = studentIdSchema.safeParse(studentId);
    if (!checked.success) {
      setInputError(checked.error.issues[0]?.message ?? "Enter your NTU student ID");
      return;
    }
    setInputError(null);
    signIn.reset();
    requestCode.mutate(checked.data, {
      onSuccess: (data) => {
        setStudentId(checked.data);
        setSentTo(data.email);
        setTestAccount(data.testAccount === true);
        setCode("");
      },
    });
  }

  function checkCode(event: FormEvent) {
    event.preventDefault();
    signIn.mutate({ studentId, code });
  }

  return (
    <div className="glow grain relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col overflow-hidden px-6 pt-16 pb-10 shadow-[0_0_60px_oklch(0.33_0.035_55/0.12)]">
      <Contours className="-top-4 -right-10 w-[120%]" />

      <header className="relative">
        <p className="text-[15px] font-semibold tracking-[0.2em] text-ink-soft">BUJIU</p>
        <h1 className="mt-1 text-[64px] leading-none font-black tracking-tight">
          不揪<span className="text-lantern">？</span>
        </h1>
        <p className="mt-5 max-w-[16ch] text-[22px] leading-snug font-semibold" style={{ fontFamily: "var(--font-display)" }}>
          Meet beyond borders, connect beyond classes.
        </p>
        <p className="mt-3 max-w-[32ch] text-[15px] leading-relaxed text-ink-soft">
          Small groups of local and international NTU students, matched every evening by what you want to do together.
        </p>
      </header>

      <div className="relative mt-auto pt-10">
        {sentTo === null ? (
          <form onSubmit={sendCode} className="space-y-4" noValidate>
            <Field label="Sign in with your NTU student ID" error={inputError ?? requestCode.error?.message}>
              <TextInput
                name="studentId"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="b12345678"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
              />
            </Field>
            <Button type="submit" disabled={requestCode.isPending}>
              {requestCode.isPending ? "Sending…" : "Send my code"}
            </Button>
            <p className="text-center text-sm text-ink-soft">
              The code goes to your @{NTU_EMAIL_DOMAIN} mailbox. No password, and only NTU students get in.
            </p>
          </form>
        ) : (
          <form onSubmit={checkCode} className="space-y-4" noValidate>
            <Field
              label={testAccount ? "Enter the test code" : "Enter the 6-digit code"}
              hint={
                testAccount
                  ? `${studentId} is a test account: no email is sent. Its code is the last digit of the ID (${studentId.slice(-1)}).`
                  : `We sent it to ${sentTo}. It is valid for 10 minutes. Nothing there? Look in your junk folder.`
              }
            >
              <TextInput
                name="code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••••"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                className="text-center text-[26px] font-semibold tracking-[0.4em]"
              />
            </Field>
            {signIn.error && <ErrorNote>{signIn.error.message}</ErrorNote>}
            <Button type="submit" disabled={(testAccount ? code.length === 0 : code.length !== 6) || signIn.isPending}>
              {signIn.isPending ? "Checking…" : "Sign in"}
            </Button>
            <Button
              type="button"
              variant="quiet"
              onClick={() => {
                setSentTo(null);
                signIn.reset();
              }}
            >
              Use another student ID
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
