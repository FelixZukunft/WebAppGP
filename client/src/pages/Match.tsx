// Wireframe II: the two filter screens.
//   MatchStart: "Meet friends" or "Language exchange"
//   MatchRooms: the rooms of that kind as tiles; a tap opens the sheet to join tonight's matching
// BUJIU sets no place and no time. A tile such as "Night market" only says what a student is up for;
// the group decides in its chat where and when to meet.
import { MATCHING_TIME, matchingIsTonight, studentIdSchema, type Me, type Room, type RoomType } from "@buju/shared";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { useJoinRoom, useRooms } from "../api";
import { ScreenTitle } from "../components/Shell";
import { RoomArt, roomTileBackground } from "../components/RoomArt";
import { Button, ErrorNote, Field, IconBack, IconCheck, TextInput } from "../components/ui";
import { useLanguage, useNames, useT } from "../i18n";

export function MatchStart({ me }: { me: Me }) {
  const rooms = useRooms();
  const waiting = (rooms.data ?? []).filter((room) => room.myRequest);
  const t = useT();
  const names = useNames();
  const { lang } = useLanguage();
  const tonight = matchingIsTonight();
  const waitingNames = waiting.map((room) => names(room).main).join(lang === "zh" ? "、" : ", ");

  return (
    <>
      <ScreenTitle title={t("Hi {name}, what are you looking for?", { name: me.displayName ?? "" })}>
        {tonight
          ? t("Pick one. Tonight at {time} BUJIU puts you into a small group of local and international students.", { time: MATCHING_TIME })
          : t("Pick one. Tomorrow at {time} BUJIU puts you into a small group of local and international students.", { time: MATCHING_TIME })}
      </ScreenTitle>

      {waiting.length > 0 && (
        <Link
          to="/waiting"
          className="mb-5 flex items-center gap-3 rounded-[var(--radius-inner)] bg-leaf-soft px-4 py-3 text-[15px] font-medium text-leaf"
        >
          <IconCheck size={20} />
          <span className="flex-1">
            {tonight ? t("You are in tonight's matching: {rooms}", { rooms: waitingNames }) : t("You are in tomorrow's matching: {rooms}", { rooms: waitingNames })}
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3">
        <KindTile to="/match/interest" {...names({ nameEn: "Meet friends", nameZh: "交朋友" })} hue={45} art={<FriendsArt />} />
        <KindTile to="/match/language" {...names({ nameEn: "Language exchange", nameZh: "語言交換" })} hue={300} art={<LanguageArt />} />
      </div>
    </>
  );
}

/** `main` is the name in the chosen language, `other` the same in the other language, shown small. */
function KindTile(props: { to: string; main: string; other: string; hue: number; art: React.ReactNode }) {
  return (
    <Link
      to={props.to}
      style={{ background: `radial-gradient(130% 90% at 100% 0% in oklch, oklch(0.9 0.085 ${props.hue} / 0.95), oklch(0.96 0.03 ${props.hue} / 0.5) 45%, transparent 70%), var(--color-card)` }}
      className="tile grain flex aspect-[3/4] flex-col justify-between overflow-hidden p-4"
    >
      <div className="text-ink">{props.art}</div>
      <div>
        <h2 className="text-[19px] leading-tight font-bold">{props.main}</h2>
        <p className="mt-0.5 text-sm text-ink-soft">{props.other}</p>
      </div>
    </Link>
  );
}

export function MatchRooms() {
  const { type } = useParams();
  const rooms = useRooms();
  const [chosen, setChosen] = useState<Room | null>(null);
  const t = useT();
  const names = useNames();

  if (type !== "interest" && type !== "language") return <Navigate to="/" replace />;
  const kind: RoomType = type;
  const list = (rooms.data ?? []).filter((room) => room.type === kind);

  return (
    <>
      <Link to="/" className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1 pr-3 text-[15px] font-semibold text-ink-soft">
        <IconBack /> {t("Back")}
      </Link>
      <ScreenTitle title={kind === "interest" ? t("What are you up for?") : t("Which languages?")}>
        {kind === "interest"
          ? t("Pick the kind of outing. Your group decides where and when to meet.")
          : t("Pick the pair you want to practise. Your group decides where and when to meet.")}
      </ScreenTitle>

      {rooms.isPending && <p className="text-ink-soft">{t("Loading…")}</p>}
      {rooms.error && <ErrorNote>{t(rooms.error.message)}</ErrorNote>}

      <div className="grid grid-cols-2 gap-3">
        {list.map((room) => (
          <button
            key={room.id}
            type="button"
            onClick={() => setChosen(room)}
            style={{ background: roomTileBackground(room) }}
            className={`tile grain relative flex aspect-square flex-col justify-between p-4 text-left ${
              room.myRequest ? "!border-leaf outline-2 outline-leaf" : ""
            }`}
          >
            <RoomArt room={room} />
            {room.myRequest && (
              <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-leaf px-2.5 py-1 text-xs font-semibold text-white">
                <IconCheck size={14} /> {t("waiting")}
              </span>
            )}
            <span>
              <span className="block text-[13px] text-ink-soft">{names(room).other}</span>
              <span className="block text-[20px] leading-tight font-bold" style={{ fontFamily: "var(--font-display)" }}>
                {names(room).main}
              </span>
            </span>
          </button>
        ))}
      </div>

      {chosen && <JoinSheet room={chosen} onClose={() => setChosen(null)} />}
    </>
  );
}

/** The sheet that slides up after a tap on a room tile. */
function JoinSheet({ room, onClose }: { room: Room; onClose: () => void }) {
  const join = useJoinRoom();
  const navigate = useNavigate();
  const [friend, setFriend] = useState("");
  const [friendError, setFriendError] = useState<string | null>(null);
  const t = useT();
  const tonight = matchingIsTonight();
  const names = useNames();
  const problem = friendError ?? join.error?.message;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    let friendStudentId: string | undefined;
    if (friend.trim() !== "") {
      const checked = studentIdSchema.safeParse(friend);
      if (!checked.success) {
        setFriendError(checked.error.issues[0]?.message ?? "Check the student ID");
        return;
      }
      friendStudentId = checked.data;
    }
    setFriendError(null);
    join.mutate({ roomId: room.id, friendStudentId }, { onSuccess: () => navigate("/waiting") });
  }

  return (
    <div className="fixed inset-0 z-20 mx-auto flex max-w-[430px] items-end bg-ink/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full rounded-t-[28px] bg-paper px-5 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] shadow-[var(--shadow-lift)]"
      >
        <div className="flex items-center gap-4">
          <RoomArt room={room} size={56} />
          <div>
            <p className="text-sm text-ink-soft">{names(room).other}</p>
            <h2 id="join-title" className="text-2xl font-bold">
              {names(room).main}
            </h2>
          </div>
        </div>

        {room.myRequest ? (
          <>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
              {tonight
                ? t("You are already in tonight's matching for this room. Groups are formed at {time}.", { time: MATCHING_TIME })
                : t("You are already in tomorrow's matching for this room. Groups are formed at {time}.", { time: MATCHING_TIME })}
            </p>
            <div className="mt-5 space-y-3">
              <Button type="button" onClick={() => navigate("/waiting")}>
                {t("See what I am waiting for")}
              </Button>
              <Button type="button" variant="quiet" onClick={onClose}>
                {t("Close")}
              </Button>
            </div>
          </>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
              {tonight
                ? t("Tonight at {time} you get a group of 3 to 6 students, local and international mixed.", { time: MATCHING_TIME })
                : t("Tomorrow at {time} you get a group of 3 to 6 students, local and international mixed.", { time: MATCHING_TIME })}
            </p>
            <div className="mt-5">
              <Field
                label={t("Bring a friend (optional)")}
                hint={t("Enter their student ID. You end up in the same group if your friend enters yours too.")}
                error={problem ? t(problem) : undefined}
              >
                <TextInput
                  name="friendStudentId"
                  value={friend}
                  onChange={(e) => setFriend(e.target.value)}
                  placeholder="b12345678"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </Field>
            </div>
            <div className="mt-5 space-y-3">
              <Button type="submit" disabled={join.isPending}>
                {join.isPending ? t("Joining…") : tonight ? t("Join tonight's matching") : t("Join tomorrow's matching")}
              </Button>
              <Button type="button" variant="quiet" onClick={onClose}>
                {t("Not now")}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// ---------- the two little drawings on the first filter screen, in the hand-drawn spirit of the wireframes ----------

function FriendsArt() {
  return (
    <svg viewBox="0 0 120 90" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-full" aria-hidden>
      <circle cx="34" cy="30" r="12" fill="oklch(0.88 0.075 68)" />
      <circle cx="62" cy="24" r="13" fill="oklch(0.95 0.035 160)" />
      <circle cx="88" cy="32" r="11" fill="oklch(0.945 0.04 70)" />
      <path d="M14 78c2-16 9-25 20-25 6 0 10 2 13 6M108 78c-2-15-8-23-20-23-5 0-9 2-12 5M40 80c2-19 10-30 22-30s20 11 22 30" />
      <path d="M29 30h.01M38 30h.01M57 23h.01M67 23h.01M84 32h.01M92 32h.01" strokeWidth="3.2" />
      <path d="M58 30c2 2 6 2 8 0" />
    </svg>
  );
}

function LanguageArt() {
  return (
    <svg viewBox="0 0 120 90" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-full" aria-hidden>
      <path d="M10 14h54a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H34L20 64V52h-10a8 8 0 0 1-8-8V22a8 8 0 0 1 8-8Z" fill="oklch(0.88 0.075 68)" />
      <path d="M58 40h50a8 8 0 0 1 8 8v20a8 8 0 0 1-8 8h-6v10L90 76H58a8 8 0 0 1-8-8V48a8 8 0 0 1 8-8Z" fill="oklch(0.992 0.006 85)" />
      <text x="37" y="41" textAnchor="middle" fontSize="19" fontWeight="700" fill="currentColor" stroke="none" fontFamily="PingFang TC, Noto Sans TC, sans-serif">
        你好
      </text>
      <text x="83" y="65" textAnchor="middle" fontSize="17" fontWeight="700" fill="currentColor" stroke="none">
        ABC
      </text>
    </svg>
  );
}
