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
import { Avatar, Button, Chip, ErrorNote, Field, IconEye, IconLock, OffReason, SelectBox, Switch, TextInput } from "../components/ui";
import { useLanguage, useT } from "../i18n";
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
  const t = useT();
  const { lang } = useLanguage();
  const other = lang === "zh" ? "en" : "zh";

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
  for (const field of Object.keys(errors)) errors[field] = t(errors[field]!); // the rules speak English; shown in the chosen language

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
      {/* the language switch sits in the name bar on top (Shell), so this title starts where the other pages' titles do */}
      <ScreenTitle title={firstTime ? t("Tell us a bit about you") : t("Your profile")}>
        {firstTime
          ? t("The matching uses this to put you into a group that fits. It takes about a minute.")
          : t("Signed in as {id}", { id: me.studentId })}
      </ScreenTitle>

      <div className="mb-7 flex items-center gap-4">
        <Avatar name={displayName || me.studentId} seed={me.id} size={68} />
        <p className="text-sm leading-relaxed text-ink-soft">
          {t("BUJU has no profile photos. Your picture is drawn from your display name, so nobody is judged by a photo.")}
        </p>
      </div>

      <Section icon={<IconEye size={18} />} title={t("Public")} note={t("Your group sees this.")}>
        <Field label={t("Display name")} hint={t("A nickname is fine.")} error={errors.displayName}>
          <TextInput
            name="displayName"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={30}
            autoComplete="nickname"
          />
        </Field>

        <Group label={t("I am a")} error={errors.studentType}>
          {STUDENT_TYPES.map((type) => (
            <Chip key={type} selected={studentType === type} onClick={() => setStudentType(type)}>
              {STUDENT_TYPE_LABEL[type][lang]} <span className="text-ink-soft">{STUDENT_TYPE_LABEL[type][other]}</span>
            </Chip>
          ))}
        </Group>

        <Group label={t("I am here for")} error={errors.goal}>
          {GOALS.map((value) => (
            <Chip key={value} selected={goal === value} onClick={() => setGoal(value)}>
              {GOAL_LABEL[value][lang]}
            </Chip>
          ))}
        </Group>

        <LanguagePicker
          label={t("I speak (native)")}
          kind="native"
          languages={languages}
          onToggle={toggleLanguage}
          error={errors.languages}
        />

        <LanguagePicker label={t("I am learning")} kind="learning" languages={languages} onToggle={toggleLanguage} />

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

        <Group label={t("I like")} error={errors.interestIds}>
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
              {lang === "zh" ? interest.nameZh : interest.nameEn}
            </Chip>
          ))}
        </Group>
      </Section>

      <Section icon={<IconLock size={18} />} title={t("Private")} note={t("Only you see this, unless you switch it on.")}>
        <PrivateRow name="realName" label={t("Real name")} value={realName} onValue={setRealName} shown={showRealName} onShown={setShowRealName} />
        <PrivateRow
          name="homeCountry"
          label={t("Home country")}
          value={homeCountry}
          onValue={setHomeCountry}
          shown={showHomeCountry}
          onShown={setShowHomeCountry}
        />
        <p className="text-sm text-ink-soft">{t("Your student ID and your email are never shown to anyone.")}</p>
      </Section>

      {Object.keys(errors).length > 0 && <ErrorNote>{t("Please check the marked fields above.")}</ErrorNote>}
      {save.error && Object.keys(errors).length === 0 && <ErrorNote>{t(save.error.message)}</ErrorNote>}
      {saved && (
        <p role="status" className="mb-3 rounded-[var(--radius-chip)] bg-leaf-soft px-4 py-3 text-[15px] font-medium text-leaf">
          {t("Saved.")}
        </p>
      )}

      {!firstTime && <BlockedList />}

      <div className="mt-5 space-y-3">
        {me.isAdmin && !firstTime && (
          <Link to="/admin" className="block">
            <Button type="button" variant="quiet">
              {t("Admin page (BUJU team)")}
            </Button>
          </Link>
        )}
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? t("Saving…") : firstTime ? t("Save and find a group") : t("Save profile")}
        </Button>
        <Button type="button" variant="quiet" onClick={() => signOut.mutate()}>
          {t("Sign out")}
        </Button>
        {!firstTime && (
          <button type="button" onClick={() => setDeleting(true)} className="min-h-11 w-full text-[15px] font-semibold text-lantern-dark underline underline-offset-4">
            {t("Delete my account")}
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
  const t = useT();
  return (
    <Sheet title={t("Delete your account?")} onClose={onClose}>
      <p className="mb-3 text-[15px] leading-relaxed">
        {t("Your profile, your languages and interests, your messages, your votes and your place in every group are deleted. This cannot be undone.")}
      </p>
      <p className="mb-5 text-[15px] leading-relaxed text-ink-soft">
        {t("Blocks and reports stay on record under your student ID, so deleting an account is no way around them. You can sign in again later and start with an empty profile.")}
      </p>
      {remove.error && <ErrorNote>{t(remove.error.message)}</ErrorNote>}
      <div className="space-y-3">
        <Button type="button" disabled={remove.isPending} onClick={() => remove.mutate()}>
          {remove.isPending ? t("Deleting…") : t("Yes, delete my account")}
        </Button>
        <Button type="button" variant="quiet" onClick={onClose}>
          {t("Keep my account")}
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
  const t = useT();
  const { lang } = useLanguage();
  return (
    <div>
      <Field label={props.label}>
        <TextInput name={props.name} value={props.value} onChange={(e) => props.onValue(e.target.value)} maxLength={60} />
      </Field>
      <div className="mt-2 flex items-center justify-between gap-3 text-[15px]">
        <span className={props.shown ? "font-medium text-leaf" : "text-ink-soft"}>
          {props.shown ? t("Shown to my group") : t("Hidden from my group")}
        </span>
        <Switch
          checked={props.shown}
          onChange={props.onShown}
          label={t("Show my {field} to my group", { field: lang === "zh" ? props.label : props.label.toLowerCase() })}
        />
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
  const t = useT();
  const { lang } = useLanguage();

  // the extra languages already picked stay visible even when the list is folded
  const listed = LANGUAGES.filter((l, i) => showAll || i < MAIN_LANGUAGE_COUNT || mine.includes(l.code));
  const custom = mine.filter((code) => code.startsWith(CUSTOM_LANGUAGE_PREFIX));

  function addTyped() {
    const name = typed.trim();
    if (name.length < 1) return;
    const known = LANGUAGES.find((l) => l.nameEn.toLowerCase() === name.toLowerCase() || l.nameZh === name);
    const code = known ? known.code : customLanguageCode(name);
    if (!mine.includes(code)) props.onToggle(code, props.kind);
    setTyped("");
    setTyping(false);
  }

  return (
    <Group label={props.label} error={props.error}>
      {listed.map((language) => (
        <Chip key={language.code} selected={mine.includes(language.code)} onClick={() => props.onToggle(language.code, props.kind)}>
          {lang === "zh" ? language.nameZh : language.nameEn}
        </Chip>
      ))}
      {custom.map((code) => (
        <Chip key={code} selected onClick={() => props.onToggle(code, props.kind)}>
          {languageName(code, lang)}
        </Chip>
      ))}
      <button
        type="button"
        onClick={() => setShowAll(!showAll)}
        className="min-h-11 rounded-[var(--radius-chip)] px-3 text-[15px] font-semibold text-lantern"
      >
        {showAll ? t("Fewer languages") : t("More languages ({n})", { n: LANGUAGES.length - MAIN_LANGUAGE_COUNT })}
      </button>
      {typing ? (
        <div className="w-full">
          <div className="flex items-end gap-2">
            {/* a label that stays when the student types (DESIGN.md rule 2), as in the meetup form */}
            <label className="min-w-0 flex-1">
              <span className="mb-1 block text-sm text-ink-soft">{t("Which language?")}</span>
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
                maxLength={30}
                autoFocus
              />
            </label>
            <button
              type="button"
              onClick={addTyped}
              disabled={!typed.trim()}
              aria-describedby={typed.trim() ? undefined : `other-missing-${props.kind}`}
              className="min-h-13 rounded-[var(--radius-chip)] bg-ink px-4 text-[15px] font-semibold text-paper disabled:opacity-40"
            >
              {t("Add")}
            </button>
          </div>
          {!typed.trim() && (
            <OffReason id={`other-missing-${props.kind}`} className="mt-1.5">
              {t("Type a language first")}
            </OffReason>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setTyping(true)}
          className="min-h-11 rounded-[var(--radius-chip)] border border-dashed border-line-strong px-3.5 text-[15px] text-ink-soft"
        >
          {t("Other…")}
        </button>
      )}
    </Group>
  );
}

/** One language being learned: the level (A1 to C2) and what the student wants from it. */
function LearningCard({ entry, onChange }: { entry: LanguageEntry; onChange: (entry: LanguageEntry) => void }) {
  const t = useT();
  const { lang } = useLanguage();
  const name = languageName(entry.code, lang);
  return (
    <div className="rounded-[var(--radius-inner)] border border-line bg-card px-4 py-3.5">
      <label className="flex items-center justify-between gap-3 text-[15px]">
        <span>{t("My level in {language}", { language: name })}</span>
        <SelectBox
          name={`level-${entry.code}`}
          value={entry.level}
          onChange={(e) => onChange({ ...entry, level: e.target.value as LanguageEntry["level"] })}
          boxClassName="max-w-[55%] shrink-0"
          className="min-h-11 rounded-[var(--radius-chip)] border border-line-strong bg-card px-3"
        >
          {LEARNING_LEVELS.map((level) => (
            <option key={level} value={level}>
              {LEVEL_LABEL[level][lang]} ({LEVEL_CEFR[level]})
            </option>
          ))}
        </SelectBox>
      </label>
      <fieldset className="mt-3">
        <legend className="mb-2 text-sm font-semibold">{t("What I want from {language}", { language: name })}</legend>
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
                {lang === "zh" ? goal.nameZh : goal.nameEn}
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
  const t = useT();
  if (!blocks.data || blocks.data.length === 0) return null;
  return (
    <section className="mb-8">
      <h2 className="mb-3 border-b border-line pb-2 text-lg font-bold">{t("Blocked students")}</h2>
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
              {t("Unblock")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
