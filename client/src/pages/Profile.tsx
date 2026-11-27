// Wireframe V: the profile. It is split the way the wireframe splits it:
// "Public" is what the group sees, "Private" stays with the student unless a switch is turned on.
import {
  CUSTOM_LANGUAGE_PREFIX,
  GOALS,
  LANGUAGES,
  LEARNING_GOALS,
  LEARNING_LEVELS,
  MAIN_LANGUAGE_COUNT,
  customLanguageCode,
  STUDENT_TYPES,
  profileInput,
  type Goal,
  type LanguageEntry,
  type Me,
  type StudentType,
} from "@buju/shared";
import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Link } from "react-router";
import { ApiError, useBlocks, useDeleteAccount, useOptions, useSaveProfile, useSignOut, useUnblock } from "../api";
import { Sheet } from "../components/SafetySheet";
import { ScreenTitle } from "../components/Shell";
import { Avatar, Button, Chip, ErrorNote, Field, IconEye, IconLock, Switch, TextInput } from "../components/ui";
import { GOAL_LABEL, LEVEL_CEFR, LEVEL_LABEL, STUDENT_TYPE_LABEL, languageName } from "../labels";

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
  const [deleting, setDeleting] = useState(false);

  /** Tapping a language under "I speak" or "I am learning" adds it there, or removes it again. */
  function toggleLanguage(code: string, kind: "native" | "learning") {
    setLanguages((current) => {
      const existing = current.find((l) => l.code === code);
      const others = current.filter((l) => l.code !== code);
      if (existing?.kind === kind) return others;
      return [...others, { code, kind, level: kind === "native" ? "native" : "beginner", goals: [] }];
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

        <LanguagePicker
          label="I speak (native)"
          kind="native"
          languages={languages}
          onToggle={toggleLanguage}
          error={errors.languages}
        />

        <LanguagePicker label="I am learning" kind="learning" languages={languages} onToggle={toggleLanguage} />

        {learning.length > 0 && (
          <div className="space-y-3">
            {learning.map((entry) => (
              <LearningCard
                key={entry.code}
                entry={entry}
                onChange={(changed) => setLanguages((current) => current.map((l) => (l.code === entry.code ? changed : l)))}
              />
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

      {!firstTime && <BlockedList />}

      <div className="mt-5 space-y-3">
        {me.isAdmin && !firstTime && (
          <Link to="/admin" className="block">
            <Button type="button" variant="quiet">
              Admin page (BUJIU team)
            </Button>
          </Link>
        )}
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : firstTime ? "Save and find a group" : "Save profile"}
        </Button>
        <Button type="button" variant="quiet" onClick={() => signOut.mutate()}>
          Sign out
        </Button>
        {!firstTime && (
          <button type="button" onClick={() => setDeleting(true)} className="min-h-11 w-full text-[15px] font-semibold text-lantern-dark underline underline-offset-4">
            Delete my account
          </button>
        )}
      </div>
      {deleting && <DeleteAccountSheet onClose={() => setDeleting(false)} />}
    </form>
  );
}

/** Asks once more, says what goes and what stays, then deletes. Afterwards the app shows the sign-in screen. */
function DeleteAccountSheet({ onClose }: { onClose: () => void }) {
  const remove = useDeleteAccount();
  return (
    <Sheet title="Delete your account?" onClose={onClose}>
      <p className="mb-3 text-[15px] leading-relaxed">
        Your profile, your languages and interests, your messages, your votes and your place in every group are deleted. This cannot be undone.
      </p>
      <p className="mb-5 text-[15px] leading-relaxed text-ink-soft">
        Blocks and reports stay on record under your student ID, so deleting an account is no way around them. You can sign in again later and
        start with an empty profile.
      </p>
      {remove.error && <ErrorNote>{remove.error.message}</ErrorNote>}
      <div className="space-y-3">
        <Button type="button" disabled={remove.isPending} onClick={() => remove.mutate()}>
          {remove.isPending ? "Deleting…" : "Yes, delete my account"}
        </Button>
        <Button type="button" variant="quiet" onClick={onClose}>
          Keep my account
        </Button>
      </div>
    </Sheet>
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

/**
 * The chips for one kind of language. The common languages are shown right away, the others behind
 * "More languages"; a language that is not in the list can be typed in under "Other…".
 */
function LanguagePicker(props: {
  label: string;
  kind: "native" | "learning";
  languages: LanguageEntry[];
  onToggle: (code: string, kind: "native" | "learning") => void;
  error?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const mine = props.languages.filter((l) => l.kind === props.kind).map((l) => l.code);

  // the extra languages already picked stay visible even when the list is folded
  const listed = LANGUAGES.filter((l, i) => showAll || i < MAIN_LANGUAGE_COUNT || mine.includes(l.code));
  const custom = mine.filter((code) => code.startsWith(CUSTOM_LANGUAGE_PREFIX));

  function addTyped() {
    const name = typed.trim();
    if (name.length < 1) return;
    const known = LANGUAGES.find((l) => l.nameEn.toLowerCase() === name.toLowerCase());
    const code = known ? known.code : customLanguageCode(name);
    if (!mine.includes(code)) props.onToggle(code, props.kind);
    setTyped("");
    setTyping(false);
  }

  return (
    <Group label={props.label} error={props.error}>
      {listed.map((language) => (
        <Chip key={language.code} selected={mine.includes(language.code)} onClick={() => props.onToggle(language.code, props.kind)}>
          {language.nameEn}
        </Chip>
      ))}
      {custom.map((code) => (
        <Chip key={code} selected onClick={() => props.onToggle(code, props.kind)}>
          {languageName(code)}
        </Chip>
      ))}
      <button
        type="button"
        onClick={() => setShowAll(!showAll)}
        className="min-h-11 rounded-[var(--radius-chip)] px-3 text-[15px] font-semibold text-lantern"
      >
        {showAll ? "Fewer languages" : `More languages (${LANGUAGES.length - MAIN_LANGUAGE_COUNT})`}
      </button>
      {typing ? (
        <div className="flex w-full gap-2">
          <TextInput
            name={`otherLanguage-${props.kind}`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTyped();
              }
            }}
            placeholder="Which language?"
            maxLength={30}
            autoFocus
            className="min-h-11 flex-1"
          />
          <button
            type="button"
            onClick={addTyped}
            disabled={!typed.trim()}
            className="min-h-11 rounded-[var(--radius-chip)] bg-ink px-4 text-[15px] font-semibold text-paper disabled:opacity-40"
          >
            Add
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setTyping(true)}
          className="min-h-11 rounded-[var(--radius-chip)] border border-dashed border-line-strong px-3.5 text-[15px] text-ink-soft"
        >
          Other…
        </button>
      )}
    </Group>
  );
}

/** One language being learned: the level (A1 to C2) and what the student wants from it. */
function LearningCard({ entry, onChange }: { entry: LanguageEntry; onChange: (entry: LanguageEntry) => void }) {
  const name = languageName(entry.code);
  return (
    <div className="rounded-[var(--radius-inner)] border border-line bg-card px-4 py-3.5">
      <label className="flex items-center justify-between gap-3 text-[15px]">
        <span>
          My level in <b>{name}</b>
        </span>
        <select
          name={`level-${entry.code}`}
          value={entry.level}
          onChange={(e) => onChange({ ...entry, level: e.target.value as LanguageEntry["level"] })}
          className="min-h-11 max-w-[55%] rounded-[var(--radius-chip)] border border-line-strong bg-card px-3"
        >
          {LEARNING_LEVELS.map((level) => (
            <option key={level} value={level}>
              {LEVEL_LABEL[level]} ({LEVEL_CEFR[level]})
            </option>
          ))}
        </select>
      </label>
      <fieldset className="mt-3">
        <legend className="mb-2 text-sm font-semibold">What I want from {name}</legend>
        <div className="flex flex-wrap gap-1.5">
          {LEARNING_GOALS.map((goal) => {
            const selected = entry.goals.includes(goal.code);
            return (
              <button
                key={goal.code}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onChange({
                    ...entry,
                    goals: selected ? entry.goals.filter((g) => g !== goal.code) : [...entry.goals, goal.code],
                  })
                }
                className={`min-h-9 rounded-full border px-3 text-sm transition-colors ${
                  selected ? "border-ink bg-peach font-semibold" : "border-line-strong bg-paper"
                }`}
              >
                {goal.nameEn}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

/** The students this student has blocked, with a way to undo it. */
function BlockedList() {
  const blocks = useBlocks();
  const unblock = useUnblock();
  if (!blocks.data || blocks.data.length === 0) return null;
  return (
    <section className="mb-8">
      <h2 className="mb-3 border-b border-line pb-2 text-lg font-bold">Blocked students</h2>
      <ul className="space-y-2">
        {blocks.data.map((b) => (
          <li key={b.userId} className="flex items-center justify-between gap-3 text-[15px]">
            <span>{b.displayName}</span>
            <button
              type="button"
              disabled={unblock.isPending}
              onClick={() => unblock.mutate(b.userId)}
              className="min-h-11 rounded-[var(--radius-chip)] border border-line-strong px-3 text-sm font-semibold"
            >
              Unblock
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
