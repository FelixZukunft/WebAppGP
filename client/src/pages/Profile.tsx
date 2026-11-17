// Wireframe V: the profile. It is split the way the wireframe splits it:
// "Public" is what the group sees, "Private" stays with the student unless a switch is turned on.
import {
  GOALS,
  LANGUAGES,
  LEARNING_LEVELS,
  STUDENT_TYPES,
  profileInput,
  type Goal,
  type LanguageEntry,
  type Me,
  type StudentType,
} from "@buju/shared";
import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { ApiError, useOptions, useSaveProfile, useSignOut } from "../api";
import { ScreenTitle } from "../components/Shell";
import { Avatar, Button, Chip, ErrorNote, Field, IconEye, IconLock, Switch, TextInput } from "../components/ui";
import { GOAL_LABEL, LEVEL_LABEL, STUDENT_TYPE_LABEL } from "../labels";

export function Profile({ me, firstTime = false }: { me: Me; firstTime?: boolean }) {
  const options = useOptions();
  const save = useSaveProfile();
  const signOut = useSignOut();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(me.displayName ?? "");
  const [studentType, setStudentType] = useState<StudentType | null>(me.studentType);
  const [goal, setGoal] = useState<Goal | null>(me.goal);
  const [languages, setLanguages] = useState<LanguageEntry[]>(me.languages);
  const [interestIds, setInterestIds] = useState<number[]>(me.interestIds);
  const [realName, setRealName] = useState(me.realName);
  const [homeCountry, setHomeCountry] = useState(me.homeCountry);
  const [showRealName, setShowRealName] = useState(me.showRealName);
  const [showHomeCountry, setShowHomeCountry] = useState(me.showHomeCountry);
  const [triedToSave, setTriedToSave] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  /** Tapping a language under "I speak" or "I am learning" adds it there, or removes it again. */
  function toggleLanguage(code: string, kind: "native" | "learning") {
    setLanguages((current) => {
      const existing = current.find((l) => l.code === code);
      const others = current.filter((l) => l.code !== code);
      if (existing?.kind === kind) return others;
      return [...others, { code, kind, level: kind === "native" ? "native" : "beginner" }];
    });
  }

  // The same rules as on the server (shared/src/index.ts), checked in the browser on every change.
  // The messages are only shown after the first try to save, and each one disappears as soon as its field is right.
  const checked = profileInput.safeParse({
    displayName,
    studentType,
    goal,
    languages,
    interestIds,
    realName,
    homeCountry,
    showRealName,
    showHomeCountry,
  });
  const errors: Record<string, string> = { ...serverErrors };
  if (triedToSave && !checked.success) {
    for (const issue of checked.error.issues) errors[String(issue.path[0])] ??= issue.message;
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    setTriedToSave(true);
    setServerErrors({});
    if (!checked.success) return;
    save.mutate(checked.data, {
      onSuccess: () => (firstTime ? navigate("/") : setSaved(true)),
      onError: (error) => setServerErrors(error instanceof ApiError ? error.fields : {}),
    });
  }

  const learning = languages.filter((l) => l.kind === "learning");

  return (
    <form onSubmit={onSubmit} noValidate>
      <ScreenTitle eyebrow={firstTime ? "Step 2 of 2" : "Profile"} title={firstTime ? "Tell us a bit about you" : "Your profile"}>
        {firstTime
          ? "The matching uses this to put you into a group that fits. It takes about a minute."
          : `Signed in as ${me.studentId}`}
      </ScreenTitle>

      <div className="mb-7 flex items-center gap-4">
        <Avatar name={displayName || me.studentId} seed={me.id} size={68} />
        <p className="text-sm leading-relaxed text-ink-soft">
          BUJIU has no profile photos. Your picture is drawn from your display name, so nobody is judged by a photo.
        </p>
      </div>

      <Section icon={<IconEye size={18} />} title="Public" note="Your group sees this.">
        <Field label="Display name" hint="A nickname is fine." error={errors.displayName}>
          <TextInput
            name="displayName"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={30}
            autoComplete="nickname"
          />
        </Field>

        <Group label="I am a" error={errors.studentType}>
          {STUDENT_TYPES.map((type) => (
            <Chip key={type} selected={studentType === type} onClick={() => setStudentType(type)}>
              {STUDENT_TYPE_LABEL[type].en} <span className="text-ink-soft">{STUDENT_TYPE_LABEL[type].zh}</span>
            </Chip>
          ))}
        </Group>

        <Group label="I am here for" error={errors.goal}>
          {GOALS.map((value) => (
            <Chip key={value} selected={goal === value} onClick={() => setGoal(value)}>
              {GOAL_LABEL[value].en}
            </Chip>
          ))}
        </Group>

        <Group label="I speak (native)" error={errors.languages}>
          {LANGUAGES.map((language) => (
            <Chip
              key={language.code}
              selected={languages.some((l) => l.code === language.code && l.kind === "native")}
              onClick={() => toggleLanguage(language.code, "native")}
            >
              {language.nameEn}
            </Chip>
          ))}
        </Group>

        <Group label="I am learning">
          {LANGUAGES.map((language) => (
            <Chip
              key={language.code}
              selected={learning.some((l) => l.code === language.code)}
              onClick={() => toggleLanguage(language.code, "learning")}
            >
              {language.nameEn}
            </Chip>
          ))}
        </Group>

        {learning.length > 0 && (
          <div className="space-y-2">
            {learning.map((entry) => (
              <label key={entry.code} className="flex items-center justify-between gap-3 text-[15px]">
                <span>
                  My level in <b>{LANGUAGES.find((l) => l.code === entry.code)?.nameEn}</b>
                </span>
                <select
                  value={entry.level}
                  onChange={(e) =>
                    setLanguages((current) =>
                      current.map((l) =>
                        l.code === entry.code ? { ...l, level: e.target.value as LanguageEntry["level"] } : l,
                      ),
                    )
                  }
                  className="min-h-11 rounded-[var(--radius-chip)] border border-line-strong bg-card px-3"
                >
                  {LEARNING_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {LEVEL_LABEL[level]}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}

        <Group label="I like" error={errors.interestIds}>
          {(options.data?.interests ?? []).map((interest) => (
            <Chip
              key={interest.id}
              selected={interestIds.includes(interest.id)}
              onClick={() =>
                setInterestIds((current) =>
                  current.includes(interest.id) ? current.filter((id) => id !== interest.id) : [...current, interest.id],
                )
              }
            >
              {interest.nameEn}
            </Chip>
          ))}
        </Group>
      </Section>

      <Section icon={<IconLock size={18} />} title="Private" note="Only you see this, unless you switch it on.">
        <PrivateRow name="realName" label="Real name" value={realName} onValue={setRealName} shown={showRealName} onShown={setShowRealName} />
        <PrivateRow
          name="homeCountry"
          label="Home country"
          value={homeCountry}
          onValue={setHomeCountry}
          shown={showHomeCountry}
          onShown={setShowHomeCountry}
        />
        <p className="text-sm text-ink-soft">Your student ID and your email are never shown to anyone.</p>
      </Section>

      {Object.keys(errors).length > 0 && <ErrorNote>Please check the marked fields above.</ErrorNote>}
      {save.error && Object.keys(errors).length === 0 && <ErrorNote>{save.error.message}</ErrorNote>}
      {saved && (
        <p role="status" className="mb-3 rounded-[var(--radius-chip)] bg-leaf-soft px-4 py-3 text-[15px] font-medium text-leaf">
          Saved.
        </p>
      )}

      <div className="mt-5 space-y-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : firstTime ? "Save and find a group" : "Save profile"}
        </Button>
        <Button type="button" variant="quiet" onClick={() => signOut.mutate()}>
          Sign out
        </Button>
      </div>
    </form>
  );
}

function Section(props: { icon: ReactNode; title: string; note: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <div className="mb-4 flex items-baseline gap-2 border-b border-line pb-2">
        <span className="translate-y-0.5 text-ink-soft">{props.icon}</span>
        <h2 className="text-lg font-bold">{props.title}</h2>
        <span className="text-sm text-ink-soft">{props.note}</span>
      </div>
      <div className="space-y-6">{props.children}</div>
    </section>
  );
}

/** A row of chips with a label above and an error below. */
function Group(props: { label: string; error?: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[15px] font-semibold">{props.label}</legend>
      <div className="flex flex-wrap gap-2">{props.children}</div>
      {props.error && <ErrorNote>{props.error}</ErrorNote>}
    </fieldset>
  );
}

function PrivateRow(props: {
  name: string;
  label: string;
  value: string;
  onValue: (value: string) => void;
  shown: boolean;
  onShown: (shown: boolean) => void;
}) {
  return (
    <div>
      <Field label={props.label}>
        <TextInput name={props.name} value={props.value} onChange={(e) => props.onValue(e.target.value)} maxLength={60} />
      </Field>
      <div className="mt-2 flex items-center justify-between gap-3 text-[15px]">
        <span className={props.shown ? "font-medium text-leaf" : "text-ink-soft"}>
          {props.shown ? "Shown to my group" : "Hidden from my group"}
        </span>
        <Switch checked={props.shown} onChange={props.onShown} label={`Show my ${props.label.toLowerCase()} to my group`} />
      </div>
    </div>
  );
}
