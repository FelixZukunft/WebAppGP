// Wireframe I: welcome and sign-in. Two steps on one screen:
// 1. type the student ID  ->  the server sends a code to <ID>@ntu.edu.tw
// 2. type the 6-digit code ->  signed in
import { NTU_EMAIL_DOMAIN, studentIdSchema } from "@buju/shared";
import { useState, type FormEvent } from "react";
import { useRequestCode, useSignIn } from "../api";
import { NameZh } from "../components/Logo";
import { Button, Contours, ErrorNote, Field, OffReason, TextInput } from "../components/ui";
import { LanguageSwitch, useT } from "../i18n";

export function SignIn() {
  const [studentId, setStudentId] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [testAccount, setTestAccount] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  // a test account's code is one digit; a real one has six
  const codeMissing = testAccount ? code.length === 0 : code.length !== 6;
  const requestCode = useRequestCode();
  const signIn = useSignIn();
  const t = useT();

  function sendCode(event: FormEvent) {
    event.preventDefault();
    // the same rule the server uses, checked here first so the student gets the answer at once
    const checked = studentIdSchema.safeParse(studentId);
    if (!checked.success) {
      setInputError(checked.error.issues[0]?.message ?? "Enter your NTU student ID"); // shown through t() below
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

      <LanguageSwitch className="absolute top-3 right-4 z-10" />

      <header className="relative">
        <p className="text-[15px] font-semibold tracking-[0.2em] text-ink-soft">BUJU</p>
        <h1 className="mt-1 text-[64px] leading-none font-black tracking-tight">
          <NameZh />
        </h1>
        <p className="mt-5 max-w-[16ch] text-[22px] leading-snug font-semibold" style={{ fontFamily: "var(--font-display)" }}>
          {t("Meet beyond borders, connect beyond classes.")}
        </p>
        <p className="mt-3 max-w-[32ch] text-[15px] leading-relaxed text-ink-soft">
          {t("Small groups of local and international NTU students, matched every evening by what you want to do together.")}
        </p>
      </header>

      <div className="relative mt-auto pt-10">
        {sentTo === null ? (
          <form onSubmit={sendCode} className="space-y-4" noValidate>
            <Field label={t("Sign in with your NTU student ID")} error={t(inputError ?? requestCode.error?.message ?? "") || undefined}>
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
              {requestCode.isPending ? t("Sending…") : t("Send my code")}
            </Button>
            <p className="text-center text-sm text-ink-soft">
              {t("The code goes to your @{domain} mailbox. No password, and only NTU students get in.", { domain: NTU_EMAIL_DOMAIN })}
            </p>
          </form>
        ) : (
          <form onSubmit={checkCode} className="space-y-4" noValidate>
            <Field
              label={testAccount ? t("Enter the test code") : t("Enter the 6-digit code")}
              hint={
                testAccount
                  ? t("{id} is a test account: no email is sent. Its code is the last digit of the ID ({digit}).", { id: studentId, digit: studentId.slice(-1) })
                  : t("We sent it to {email}. It is valid for 10 minutes. Nothing there? Look in your junk folder.", { email: sentTo })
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
            {signIn.error && <ErrorNote>{t(signIn.error.message)}</ErrorNote>}
            <Button type="submit" disabled={codeMissing || signIn.isPending} aria-describedby={codeMissing ? "code-missing" : undefined}>
              {signIn.isPending ? t("Checking…") : t("Sign in")}
            </Button>
            {codeMissing && (
              <OffReason id="code-missing" className="-mt-2 text-center">
                {testAccount ? t("Type the test code first") : t("Type all 6 digits of the code first")}
              </OffReason>
            )}
            <Button
              type="button"
              variant="quiet"
              onClick={() => {
                setSentTo(null);
                signIn.reset();
              }}
            >
              {t("Use another student ID")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
