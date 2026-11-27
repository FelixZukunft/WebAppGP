// Wireframe III: matching in progress. Shows the rooms the student is waiting in
// and lets them step out again before the matching runs.
import { MATCHING_TIME, NOTICE_AFTER_EVENINGS, type Room } from "@buju/shared";
import { Link } from "react-router";
import { useCancelRequest, useRooms } from "../api";
import { ScreenTitle } from "../components/Shell";
import { Button, Contours, ErrorNote } from "../components/ui";

export function Waiting() {
  const rooms = useRooms();
  const cancel = useCancelRequest();
  const waiting = (rooms.data ?? []).filter((room) => room.myRequest);

  if (rooms.isPending) return <p className="text-ink-soft">Loading…</p>;

  if (waiting.length === 0) {
    return (
      <>
        <ScreenTitle title="You are not in tonight's matching">
          Pick what you are up for, and BUJIU finds your group at {MATCHING_TIME}.
        </ScreenTitle>
        <Link to="/">
          <Button type="button">Find a group</Button>
        </Link>
      </>
    );
  }

  return (
    <>
      <div className="glow grain relative -mx-5 -mt-7 mb-7 overflow-hidden px-5 pt-10 pb-8">
        <Contours className="-top-6 -right-16 w-[115%]" />
        <p className="relative text-[13px] font-semibold tracking-wide text-lantern uppercase">Matching in progress</p>
        <p className="relative mt-2 text-[76px] leading-none font-black tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
          {MATCHING_TIME}
        </p>
        <h1 className="relative mt-3 text-[24px] leading-tight font-bold">We'll find your group tonight.</h1>
        <p className="relative mt-2 max-w-[34ch] text-[15px] leading-relaxed text-ink-soft">
          Groups are formed once a day, so there are enough students to choose from. Come back after {MATCHING_TIME}: your
          group will be under Groups.
        </p>
      </div>

      <h2 className="mb-3 text-lg font-bold">You are waiting in</h2>
      <ul className="space-y-3">
        {waiting.map((room) => (
          <li key={room.id} className="rounded-[var(--radius-inner)] border border-line bg-card px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <p className="text-[17px] font-semibold">
                  {room.nameEn} <span className="text-sm font-normal text-ink-soft">{room.nameZh}</span>
                </p>
                <p className="text-sm text-ink-soft">
                  {room.myRequest?.friendStudentId ? `Together with ${room.myRequest.friendStudentId}` : "On your own"}
                </p>
              </div>
              <button
                type="button"
                disabled={cancel.isPending}
                onClick={() => room.myRequest && cancel.mutate(room.myRequest.id)}
                className="min-h-11 rounded-[var(--radius-chip)] border border-line-strong px-3 text-sm font-semibold text-ink"
              >
                Step out
              </button>
            </div>
            <LongWaitNotice room={room} />
          </li>
        ))}
      </ul>
      {cancel.error && <ErrorNote>{cancel.error.message}</ErrorNote>}

      <Link to="/" className="mt-6 block">
        <Button type="button" variant="quiet">
          Join another room
        </Button>
      </Link>
    </>
  );
}

/** After three evenings without a group: say so, and point to the room where most students are waiting. */
function LongWaitNotice({ room }: { room: Room }) {
  const request = room.myRequest;
  if (!request || request.eveningsWaited < NOTICE_AFTER_EVENINGS) return null;
  const busier = request.tryRoom;
  return (
    <div role="status" className="mt-3 border-t border-line pt-3 text-[15px] leading-relaxed">
      <p>
        <span className="font-semibold">{request.eveningsWaited} evenings without a group here.</span>{" "}
        {busier
          ? `${busier.nameEn} ${busier.nameZh} has ${busier.waiting} ${busier.waiting === 1 ? "student" : "students"} waiting right now.`
          : "No other room has students waiting right now. Your request stays open, and a friend who joins the same room helps."}
      </p>
      {busier && (
        <Link to={`/match/${busier.type}`} className="mt-1 inline-flex min-h-11 items-center font-semibold text-lantern-dark underline underline-offset-4">
          Join {busier.nameEn} too
        </Link>
      )}
    </div>
  );
}
