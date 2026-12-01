// The meetup plan inside a group chat. A short card under the chat header shows where the plan stands;
// tapping it opens a sheet for that phase:
//   no plan   -> propose one (1 to 4 options: time + place)
//   voting    -> tick the options that work for you; the proposer fixes one
//   upcoming  -> "I'm in" / "Can't come"
//   past      -> "Did you meet?" and "Would you come again?", then plan the next meetup
import { MEETUP_MAX_OPTIONS, meetupInput, type MeetupView } from "@buju/shared";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  useCancelMeetup,
  useFixMeetup,
  useMeetups,
  useProposeMeetup,
  useRespondMeetup,
  useVoteMeetup,
} from "../api";
import { useLanguage, useT } from "../i18n";
import { dayChoices, dayValue, formatWhen, TIME_CHOICES, toIso } from "../meetupTime";
import { Sheet } from "./SafetySheet";
import { Button, ErrorNote, IconCalendar, IconCheck, IconForward, SelectBox, TextInput } from "./ui";

export function MeetupPanel({ groupId }: { groupId: number }) {
  const meetups = useMeetups(groupId);
  const [open, setOpen] = useState<"plan" | number | null>(null);
  const t = useT();

  if (!meetups.data) return null;
  const { meetups: list, canPlanNew } = meetups.data;
  // the plan that matters now: one that is voting or ahead, otherwise the last one that took place
  const current = list.find((m) => m.phase === "voting" || m.phase === "upcoming") ?? list.find((m) => m.phase === "past");
  const shown = typeof open === "number" ? list.find((m) => m.id === open) : undefined;

  return (
    <>
      {current ? <MeetupCard meetup={current} onOpen={() => setOpen(current.id)} /> : null}
      {canPlanNew && (!current || current.phase === "past") && (
        <button
          type="button"
          onClick={() => setOpen("plan")}
          className="mb-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-inner)] border border-dashed border-line-strong bg-card text-[15px] font-semibold"
        >
          <IconCalendar size={20} /> {current ? t("Plan the next meetup") : t("Plan a meetup")}
        </button>
      )}
      {open === "plan" && <ProposeSheet groupId={groupId} onClose={() => setOpen(null)} />}
      {shown && <MeetupSheet meetup={shown} onClose={() => setOpen(null)} />}
    </>
  );
}

// ---------- the short card ----------

function MeetupCard({ meetup, onOpen }: { meetup: MeetupView; onOpen: () => void }) {
  const voted = new Set(meetup.options.flatMap((o) => o.voters)).size;
  const going = meetup.responses.filter((r) => r.going === true).length;
  const t = useT();
  const { lang } = useLanguage();
  const when = meetup.chosen ? formatWhen(meetup.chosen.startsAt, lang) : "";
  let line: ReactNode;
  let action: string;
  if (meetup.phase === "voting") {
    const mine = meetup.options.some((o) => o.votedByMe);
    line = t("{voted} of {all} voted, {n} options", { voted, all: meetup.responses.length, n: meetup.options.length });
    action = mine ? t("See the vote") : t("Vote now");
  } else if (meetup.phase === "upcoming") {
    line = t("{when}, {place}, {n} going", { when, place: meetup.chosen!.place, n: going });
    action = meetup.myResponse.going === null ? t("Are you in?") : meetup.myResponse.going ? t("You're in") : t("You can't come");
  } else {
    line = t("{when}, {place}", { when, place: meetup.chosen!.place });
    action = meetup.myResponse.met === null ? t("Did you meet?") : t("Thanks for answering");
  }
  const needsMe =
    (meetup.phase === "voting" && !meetup.options.some((o) => o.votedByMe)) ||
    (meetup.phase === "upcoming" && meetup.myResponse.going === null) ||
    (meetup.phase === "past" && meetup.myResponse.met === null);

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`mb-4 flex w-full items-center gap-3 rounded-[var(--radius-inner)] border px-4 py-3 text-left ${
        needsMe ? "border-lantern bg-peach-soft" : "border-line bg-card"
      }`}
    >
      <IconCalendar size={24} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{meetup.title}</span>
        <span className="block truncate text-sm text-ink-soft">{line}</span>
      </span>
      <span className={`inline-flex shrink-0 items-center text-sm font-semibold ${needsMe ? "text-lantern-dark" : "text-ink-soft"}`}>
        {action}
        {meetup.phase === "upcoming" && meetup.myResponse.going && <IconCheck size={14} />}
        {/* the drawing has air round it; pulled in, it takes the room the character took */}
        <span className="-mr-1 inline-flex">
          <IconForward size={14} />
        </span>
      </span>
    </button>
  );
}

// ---------- propose ----------

type Option = { day: string; time: string; place: string };
// A field inside an option's box: the day, the time and the place wear the same, so the box reads as one thing.
// The day and the time are two lists of BUJU's own, so they read the same on every phone (see meetupTime.ts).
// Nested corners: the box has the tile's radius (24px) and its fields the chip's (12px) at a 12px inset, so the
// gap between a field and the box is the same at the sides and round the corner.
const OPTION_FIELD = "min-h-12 w-full rounded-[var(--radius-chip)] border border-line-strong bg-paper px-3 text-[16px] text-ink";
// the label above a field of an option; it stays when the student types
const SMALL_LABEL = "mb-1 block text-sm text-ink-soft";

/** What the form suggests for a new option: an evening some days from now. */
function suggested(daysAhead: number, place = ""): Option {
  return { day: dayValue(daysAhead), time: "19:00", place };
}

function ProposeSheet({ groupId, onClose }: { groupId: number; onClose: () => void }) {
  const propose = useProposeMeetup(groupId);
  const [title, setTitle] = useState("");
  const [options, setOptions] = useState<Option[]>([suggested(2)]);
  const [error, setError] = useState<string | null>(null);
  const t = useT();
  const { lang } = useLanguage();
  const days = useMemo(() => dayChoices(lang), [lang]);
  const change = (i: number, changed: Partial<Option>) => setOptions((all) => all.map((o, j) => (j === i ? { ...o, ...changed } : o)));

  function submit(event: FormEvent) {
    event.preventDefault();
    const input = {
      title,
      options: options.map((o) => ({ startsAt: toIso(o.day, o.time), place: o.place })),
    };
    const checked = meetupInput.safeParse(input);
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Check the plan");
      return;
    }
    setError(null);
    propose.mutate(checked.data, { onSuccess: onClose, onError: (e) => setError(e.message) });
  }

  return (
    <Sheet title={t("Plan a meetup")} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-[15px] leading-relaxed text-ink-soft">
          {t("Suggest one or more times and places. Everyone ticks what works; then you fix the one that suits most.")}
        </p>
        <label className="block">
          <span className="mb-1.5 block text-[15px] font-semibold">{t("What is the plan?")}</span>
          <TextInput name="meetupTitle" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("Night market on the weekend")} maxLength={60} />
        </label>
        {options.map((option, i) => (
          // each option has a box of its own: with two to four options it tells which day, time and place belong together
          <fieldset key={i} className="min-w-0 rounded-[var(--radius-tile)] border border-line bg-card p-3">
            {/* the heading starts after the box's rounded corner */}
            <legend className="ml-3 px-1 text-sm font-semibold">{t("Option {n}", { n: i + 1 })}</legend>
            <div className="space-y-2">
              <div className="flex gap-2">
                <label className="min-w-0 flex-1">
                  <span className={SMALL_LABEL}>{t("Day")}</span>
                  <SelectBox name={`day${i}`} value={option.day} onChange={(e) => change(i, { day: e.target.value })} className={OPTION_FIELD}>
                    {days.map((day) => (
                      <option key={day.value} value={day.value}>
                        {day.label}
                      </option>
                    ))}
                  </SelectBox>
                </label>
                <label className="w-28">
                  <span className={SMALL_LABEL}>{t("Time")}</span>
                  <SelectBox name={`time${i}`} value={option.time} onChange={(e) => change(i, { time: e.target.value })} className={OPTION_FIELD}>
                    {TIME_CHOICES.map((time) => (
                      <option key={time} value={time}>
                        {time}
                      </option>
                    ))}
                  </SelectBox>
                </label>
              </div>
              <label className="block">
                <span className={SMALL_LABEL}>{t("Where?")}</span>
                <TextInput
                  name={`place${i}`}
                  value={option.place}
                  onChange={(e) => change(i, { place: e.target.value })}
                  placeholder={t("Shilin night market, MRT exit 1")}
                  maxLength={80}
                  className="!min-h-12 !rounded-[var(--radius-chip)] !bg-paper !px-3 !text-[16px]"
                />
              </label>
              {options.length > 1 && (
                <button type="button" onClick={() => setOptions((all) => all.filter((_, j) => j !== i))} className="min-h-11 text-sm font-semibold text-ink-soft">
                  {t("Remove this option")}
                </button>
              )}
            </div>
          </fieldset>
        ))}
        {options.length < MEETUP_MAX_OPTIONS && (
          <button
            type="button"
            onClick={() => setOptions((all) => [...all, suggested(all.length + 2, all.at(-1)?.place ?? "")])}
            className="min-h-11 text-[15px] font-semibold text-lantern"
          >
            {t("+ Add another option")}
          </button>
        )}
        {error && <ErrorNote>{t(error)}</ErrorNote>}
        <Button type="submit" disabled={propose.isPending}>
          {propose.isPending ? t("Sending…") : t("Send to the group")}
        </Button>
        <p className="text-sm text-ink-soft">{t("Meet in a public place for the first time. BUJU never sets the place for you.")}</p>
      </form>
    </Sheet>
  );
}

// ---------- the plan in each phase ----------

function MeetupSheet({ meetup, onClose }: { meetup: MeetupView; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet title={meetup.title} onClose={onClose}>
      <p className="-mt-2 mb-4 text-sm text-ink-soft">
        {meetup.isMine ? t("Proposed by you") : t("Proposed by {name}", { name: meetup.createdBy.displayName })}
      </p>
      {meetup.phase === "voting" && <Voting meetup={meetup} />}
      {meetup.phase === "upcoming" && <Upcoming meetup={meetup} />}
      {meetup.phase === "past" && <Past meetup={meetup} />}
      {meetup.phase === "cancelled" && <p className="text-[15px]">{t("This plan was cancelled.")}</p>}
      <Button type="button" variant="quiet" className="mt-5" onClick={onClose}>
        {t("Close")}
      </Button>
    </Sheet>
  );
}

function Voting({ meetup }: { meetup: MeetupView }) {
  const vote = useVoteMeetup(meetup.groupId);
  const fix = useFixMeetup(meetup.groupId);
  const cancel = useCancelMeetup(meetup.groupId);
  const mine = meetup.options.filter((o) => o.votedByMe).map((o) => o.id);
  const most = Math.max(...meetup.options.map((o) => o.voters.length));
  const error = vote.error ?? fix.error ?? cancel.error;
  const t = useT();
  const { lang } = useLanguage();

  return (
    <>
      <p className="mb-3 text-[15px] font-semibold">{t("Tick every option that works for you")}</p>
      <ul className="space-y-2">
        {meetup.options.map((option) => {
          const ticked = option.votedByMe;
          return (
            <li key={option.id} className={`rounded-[var(--radius-tile)] border p-3 ${ticked ? "border-ink bg-peach-soft" : "border-line bg-card"}`}>
              <button
                type="button"
                aria-pressed={ticked}
                disabled={vote.isPending}
                onClick={() =>
                  vote.mutate({ meetupId: meetup.id, optionIds: ticked ? mine.filter((id) => id !== option.id) : [...mine, option.id] })
                }
                className="flex w-full items-center gap-3 text-left"
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${ticked ? "border-ink bg-ink text-paper" : "border-line-strong"}`}
                >
                  {ticked && <IconCheck size={18} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold">{formatWhen(option.startsAt, lang)}</span>
                  <span className="block text-[15px]">{option.place}</span>
                  <span className="block text-sm text-ink-soft">
                    {option.voters.length === 0 ? t("No votes yet") : t("Works for {names}", { names: option.voters.join(lang === "zh" ? "、" : ", ") })}
                  </span>
                </span>
              </button>
              {meetup.isMine && (
                <button
                  type="button"
                  disabled={fix.isPending}
                  onClick={() => fix.mutate({ meetupId: meetup.id, optionId: option.id })}
                  className={`mt-2 min-h-10 w-full rounded-[var(--radius-chip)] text-sm font-semibold ${
                    option.voters.length === most && most > 0 ? "bg-lantern text-white" : "border border-line-strong"
                  }`}
                >
                  {option.voters.length === most && most > 0 ? t("Fix this one (most votes)") : t("Fix this one")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!meetup.isMine && (
        <p className="mt-3 text-sm text-ink-soft">{t("{name} fixes the option once everyone voted.", { name: meetup.createdBy.displayName })}</p>
      )}
      {error && <ErrorNote>{t(error.message)}</ErrorNote>}
      {meetup.isMine && (
        <button type="button" onClick={() => cancel.mutate(meetup.id)} className="mt-4 text-sm font-semibold text-ink-soft">
          {t("Cancel this plan")}
        </button>
      )}
    </>
  );
}

function Upcoming({ meetup }: { meetup: MeetupView }) {
  const respond = useRespondMeetup(meetup.groupId);
  const cancel = useCancelMeetup(meetup.groupId);
  const going = meetup.myResponse.going;
  const t = useT();
  const { lang } = useLanguage();
  return (
    <>
      <div className="mb-4 rounded-[var(--radius-inner)] bg-leaf-soft px-4 py-3">
        <p className="text-[18px] font-bold">{formatWhen(meetup.chosen!.startsAt, lang)}</p>
        <p className="text-[16px]">{meetup.chosen!.place}</p>
      </div>
      <p className="mb-2 text-[15px] font-semibold">{t("Will you come?")}</p>
      <div className="grid grid-cols-2 gap-2">
        <Choice selected={going === true} onClick={() => respond.mutate({ meetupId: meetup.id, going: true })}>
          {t("I'm in")}
        </Choice>
        <Choice selected={going === false} onClick={() => respond.mutate({ meetupId: meetup.id, going: false })}>
          {t("Can't come")}
        </Choice>
      </div>
      <Who meetup={meetup} label={(r) => (r.going === true ? t("in") : r.going === false ? t("can't come") : t("no answer yet"))} />
      {(respond.error ?? cancel.error) && <ErrorNote>{t((respond.error ?? cancel.error)!.message)}</ErrorNote>}
      {meetup.isMine && (
        <button type="button" onClick={() => cancel.mutate(meetup.id)} className="mt-4 text-sm font-semibold text-ink-soft">
          {t("Call the meetup off")}
        </button>
      )}
    </>
  );
}

function Past({ meetup }: { meetup: MeetupView }) {
  const respond = useRespondMeetup(meetup.groupId);
  const { met, wouldComeAgain } = meetup.myResponse;
  const t = useT();
  const { lang } = useLanguage();
  return (
    <>
      <p className="mb-4 text-[15px] text-ink-soft">
        {t("{when}, {place}", { when: formatWhen(meetup.chosen!.startsAt, lang), place: meetup.chosen!.place })}
      </p>
      <p className="mb-2 text-[15px] font-semibold">{t("Did the group meet?")}</p>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Choice selected={met === true} onClick={() => respond.mutate({ meetupId: meetup.id, met: true })}>
          {t("Yes, we met")}
        </Choice>
        <Choice selected={met === false} onClick={() => respond.mutate({ meetupId: meetup.id, met: false })}>
          {t("No")}
        </Choice>
      </div>
      <p className="mb-2 text-[15px] font-semibold">{t("Would you meet this group again?")}</p>
      <div className="grid grid-cols-2 gap-2">
        <Choice selected={wouldComeAgain === true} onClick={() => respond.mutate({ meetupId: meetup.id, wouldComeAgain: true })}>
          {t("Yes")}
        </Choice>
        <Choice selected={wouldComeAgain === false} onClick={() => respond.mutate({ meetupId: meetup.id, wouldComeAgain: false })}>
          {t("Not really")}
        </Choice>
      </div>
      {respond.error && <ErrorNote>{t(respond.error.message)}</ErrorNote>}
      <p className="mt-4 text-sm text-ink-soft">{t("Only the BUJU team sees these answers, to learn whether groups really meet.")}</p>
    </>
  );
}

function Who({ meetup, label }: { meetup: MeetupView; label: (r: MeetupView["responses"][number]) => string }) {
  return (
    <ul className="mt-4 divide-y divide-line text-[15px]">
      {meetup.responses.map((r) => (
        <li key={r.userId} className="flex justify-between py-2">
          <span>{r.displayName}</span>
          <span className="text-ink-soft">{label(r)}</span>
        </li>
      ))}
    </ul>
  );
}

function Choice({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-12 rounded-[var(--radius-inner)] border text-[16px] font-semibold ${
        selected ? "border-ink bg-peach" : "border-line-strong bg-card"
      }`}
    >
      {children}
    </button>
  );
}
