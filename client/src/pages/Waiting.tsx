// Wireframe III: matching in progress. Shows the rooms the student is waiting in
// and lets them step out again before the matching runs.
import { MATCHING_TIME, NOTICE_AFTER_EVENINGS, type Room } from "@buju/shared";
import { Link } from "react-router";
import { useCancelRequest, useRooms } from "../api";
import { Invitations } from "../components/Invitations";
import { ScreenTitle } from "../components/Shell";
import { Button, Contours, ErrorNote } from "../components/ui";
import { useLanguage, useNames, useT } from "../i18n";
import { useMatchingDay } from "../when";

export function Waiting() {
  const rooms = useRooms();
  const cancel = useCancelRequest();
  const waiting = (rooms.data ?? []).filter((room) => room.myRequest);
  const t = useT();
  const names = useNames();
  const when = useMatchingDay();

  if (rooms.isPending) return <p className="text-ink-soft">{t("Loading…")}</p>;

  if (waiting.length === 0) {
    return (
      <>
        <ScreenTitle title={t("You are not in the matching {when}", { when })}>
          {t("Pick what you are up for, and BUJU finds your group at {time}.", { time: MATCHING_TIME })}
        </ScreenTitle>
        <Invitations />
        <Link to="/">
          <Button type="button">{t("Find a group")}</Button>
        </Link>
      </>
    );
  }

  return (
    <>
      <div className="glow grain relative -mx-5 -mt-7 mb-7 overflow-hidden px-5 pt-10 pb-8">
        <Contours className="-top-6 -right-16 w-[115%]" />
        <p className="relative text-[76px] leading-none font-black tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          {MATCHING_TIME}
        </p>
        <h1 className="relative mt-3 text-[24px] leading-tight font-bold">{t("We'll find your group {when}", { when })}</h1>
        <p className="relative mt-2 max-w-[34ch] text-[15px] leading-relaxed text-ink-soft">
          {t("Groups are formed once a day, so there are enough students to choose from. Come back after {time}: your group will be under Groups.", {
            time: MATCHING_TIME,
          })}
        </p>
      </div>
      <Invitations />

      <h2 className="mb-3 text-lg font-bold">{t("You are waiting in")}</h2>
      <ul className="space-y-3">
        {waiting.map((room) => (
          <li key={room.id} className="rounded-[var(--radius-inner)] border border-line bg-card px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <p className="text-[17px] font-semibold">
                  {names(room).main} <span className="text-sm font-normal text-ink-soft">{names(room).other}</span>
                </p>
                <p className="text-sm text-ink-soft">
                  {!room.myRequest?.friendStudentId
                    ? t("On your own")
                    : room.myRequest.friendConfirmed
                      ? t("Together with {id}", { id: room.myRequest.friendStudentId })
                      : room.myRequest.friendDeclined
                        ? t("{id} can't join this time. You take part on your own.", { id: room.myRequest.friendStudentId })
                        : t("Waiting for {id} to answer your invitation", { id: room.myRequest.friendStudentId })}
                </p>
              </div>
              <button
                type="button"
                disabled={cancel.isPending}
                onClick={() => room.myRequest && cancel.mutate(room.myRequest.id)}
                className="min-h-11 rounded-[var(--radius-chip)] border border-line-strong px-3 text-sm font-semibold text-ink"
              >
                {t("Step out")}
              </button>
            </div>
            <LongWaitNotice room={room} />
          </li>
        ))}
      </ul>
      {cancel.error && <ErrorNote>{t(cancel.error.message)}</ErrorNote>}

      <Link to="/" className="mt-6 block">
        <Button type="button" variant="quiet">
          {t("Join another room")}
        </Button>
      </Link>
    </>
  );
}

/** After three evenings without a group: say so, and point to the room where most students are waiting. */
function LongWaitNotice({ room }: { room: Room }) {
  const t = useT();
  const { lang } = useLanguage();
  const request = room.myRequest;
  if (!request || request.eveningsWaited < NOTICE_AFTER_EVENINGS) return null;
  const busier = request.tryRoom;
  // English names the room in both languages ("Beach 海邊"), Chinese only in Chinese
  const busierName = busier ? (lang === "zh" ? busier.nameZh : `${busier.nameEn} ${busier.nameZh}`) : "";
  return (
    <div role="status" className="mt-3 border-t border-line pt-3 text-[15px] leading-relaxed">
      <p>
        <span className="font-semibold">{t("{n} evenings without a group here.", { n: request.eveningsWaited })}</span>
        {lang === "zh" ? "" : " "}
        {busier
          ? busier.waiting === 1
            ? t("{room} has {n} student waiting right now.", { room: busierName, n: busier.waiting })
            : t("{room} has {n} students waiting right now.", { room: busierName, n: busier.waiting })
          : t("No other room has students waiting right now. Your request stays open, and a friend who joins the same room helps.")}
      </p>
      {busier && (
        <Link to={`/match/${busier.type}`} className="mt-1 inline-flex min-h-11 items-center font-semibold text-lantern-dark underline underline-offset-4">
          {t("Join {room} too", { room: lang === "zh" ? busier.nameZh : busier.nameEn })}
        </Link>
      )}
    </div>
  );
}
