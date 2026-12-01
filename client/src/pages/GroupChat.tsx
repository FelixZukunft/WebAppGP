// The group chat: the messages of one group, newest at the bottom, and the box to write.
// Text only (report Table 3). The word filter runs on the server; a message it changed
// carries a small note so that nobody wonders about the ＊＊.
import { MESSAGE_MAX_LENGTH, type ChatMessage, type Group, type Me } from "@buju/shared";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useGroup, useLeaveGroup, useLiveMessages, useMessages, useSendMessage } from "../api";
import { MeetupPanel } from "../components/MeetupPanel";
import { SafetySheet, Sheet, type SafetyTarget } from "../components/SafetySheet";
import { RoomArt, roomTileBackground } from "../components/RoomArt";
import { Avatar, Button, ErrorNote, IconBack, IconForward, Loading } from "../components/ui";
import { useLanguage, useNames, useT } from "../i18n";

export function GroupChat({ me }: { me: Me }) {
  const groupId = Number(useParams().id);
  const group = useGroup(groupId);
  const t = useT();

  if (group.isPending) return <Loading shape="chat" />;
  if (group.error) {
    return (
      <>
        <BackLink />
        <ErrorNote>{t(group.error.message)}</ErrorNote>
      </>
    );
  }
  return <Chat group={group.data} me={me} />;
}

function BackLink() {
  const t = useT();
  return (
    <Link to="/groups" className="-ml-2 inline-flex min-h-11 items-center gap-1 pr-3 text-[15px] font-semibold text-ink-soft">
      <IconBack /> {t("Groups")}
    </Link>
  );
}

function Chat({ group, me }: { group: Group; me: Me }) {
  const messages = useMessages(group.id);
  useLiveMessages(group.id, me.id);

  const list = [...(messages.data?.pages ?? [])].reverse().flatMap((page) => page.messages);
  const bottom = useRef<HTMLDivElement>(null);
  const lastId = list.at(-1)?.id;
  const [safety, setSafety] = useState<SafetyTarget | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const blocked = new Set(group.members.filter((m) => m.blockedByMe).map((m) => m.userId));
  const t = useT();
  const names = useNames();
  const { lang } = useLanguage();

  // jump to the newest message when the chat opens and whenever one arrives
  useLayoutEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [lastId]);

  return (
    <div className="flex min-h-[calc(100dvh-4.5rem)] flex-col">
      <header
        className="grain sticky top-0 z-10 -mx-5 -mt-7 mb-4 flex items-center gap-3 border-b border-line px-5 pt-5 pb-3"
        style={{ background: roomTileBackground(group.room) }}
      >
        <BackLink />
        <RoomArt room={group.room} size={40} />
        <button type="button" onClick={() => setShowMembers(true)} className="min-w-0 flex-1 text-left" aria-label={t("Members and safety")}>
          <h1 className="truncate text-lg leading-tight font-bold">{names(group.room).main}</h1>
          <p className="flex items-center text-sm text-ink-soft">
            <span className="truncate">{group.members.map((m) => (m.isMe ? t("you") : m.displayName)).join(lang === "zh" ? "、" : ", ")}</span>
            <IconForward size={16} />
          </p>
        </button>
      </header>

      <div className="flex-1">
        <MeetupPanel groupId={group.id} />
        {messages.hasNextPage && (
          <button
            type="button"
            onClick={() => messages.fetchNextPage()}
            disabled={messages.isFetchingNextPage}
            className="mx-auto mb-4 block min-h-11 rounded-full border border-line-strong px-4 text-sm font-semibold"
          >
            {messages.isFetchingNextPage ? t("Loading…") : t("Show earlier messages")}
          </button>
        )}
        {messages.isPending && <p className="text-ink-soft">{t("Loading messages…")}</p>}
        {messages.error && <ErrorNote>{t(messages.error.message)}</ErrorNote>}
        {messages.data && list.length === 0 && (
          <div className="rounded-[var(--radius-inner)] bg-peach-soft px-4 py-4 text-[15px] leading-relaxed">
            <p className="font-semibold">{t("Say hi to your group 👋")}</p>
            <p className="mt-1 text-ink-soft">
              {t(
                "Tell the others what you like about {room}, and find a time that works for everyone. Be kind: offensive words are hidden automatically. Tap someone's message to report or block them.",
                { room: lang === "zh" ? group.room.nameZh : group.room.nameEn.toLowerCase() },
              )}
            </p>
          </div>
        )}
        <ol className="space-y-2.5">
          {list.map((message, i) => (
            <Bubble
              key={message.id}
              message={message}
              showName={list[i - 1]?.sender.userId !== message.sender.userId}
              onOpen={() =>
                setSafety({
                  userId: message.sender.userId,
                  displayName: message.sender.displayName,
                  blockedByMe: blocked.has(message.sender.userId),
                  message: { id: message.id, text: message.text },
                })
              }
            />
          ))}
        </ol>
        <div ref={bottom} className="h-2" />
      </div>

      <Composer groupId={group.id} />
      {safety && <SafetySheet target={safety} onClose={() => setSafety(null)} />}
      {showMembers && (
        <MembersSheet
          group={group}
          onClose={() => setShowMembers(false)}
          onMember={(target) => {
            setShowMembers(false);
            setSafety(target);
          }}
        />
      )}
    </div>
  );
}

/** Who is in the group, with report/block for each member, and leaving the group. */
function MembersSheet(props: { group: Group; onClose: () => void; onMember: (target: SafetyTarget) => void }) {
  const leave = useLeaveGroup();
  const navigate = useNavigate();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const t = useT();
  return (
    <Sheet title={t("Your group")} onClose={props.onClose}>
      <ul className="mb-5 divide-y divide-line">
        {props.group.members.map((member) => (
          <li key={member.userId} className="flex items-center gap-3 py-3">
            <Avatar name={member.displayName} seed={member.userId} size={36} />
            <p className="flex-1 text-[16px] font-semibold">
              {member.displayName}
              {member.isMe && <span className="ml-2 text-sm font-normal text-ink-soft">{t("you")}</span>}
              {member.blockedByMe && <span className="ml-2 text-sm font-normal text-lantern-dark">{t("blocked")}</span>}
            </p>
            {!member.isMe && (
              <button
                type="button"
                onClick={() => props.onMember({ userId: member.userId, displayName: member.displayName, blockedByMe: member.blockedByMe })}
                className="min-h-11 rounded-[var(--radius-chip)] border border-line-strong px-3 text-sm font-semibold"
              >
                {t("Report or block")}
              </button>
            )}
          </li>
        ))}
      </ul>
      {confirmLeave ? (
        <div className="space-y-3">
          <p className="text-[15px] leading-relaxed">{t("You will not see this chat again, and the others go on without you.")}</p>
          <Button
            type="button"
            disabled={leave.isPending}
            onClick={() => leave.mutate(props.group.id, { onSuccess: () => navigate("/groups") })}
          >
            {t("Leave the group")}
          </Button>
          <Button type="button" variant="quiet" onClick={() => setConfirmLeave(false)}>
            {t("Stay")}
          </Button>
        </div>
      ) : (
        <Button type="button" variant="quiet" onClick={() => setConfirmLeave(true)}>
          {t("Leave this group")}
        </Button>
      )}
    </Sheet>
  );
}

function Bubble({ message, showName, onOpen }: { message: ChatMessage; showName: boolean; onOpen: () => void }) {
  const t = useT();
  const time = new Date(message.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return (
    <li className={`flex items-end gap-2 ${message.isMine ? "flex-row-reverse" : ""}`}>
      {!message.isMine && (
        <span className={showName ? "" : "invisible"}>
          <Avatar name={message.sender.displayName} seed={message.sender.userId} size={30} />
        </span>
      )}
      <div className={`max-w-[78%] ${message.isMine ? "items-end" : "items-start"} flex flex-col`}>
        {showName && !message.isMine && <p className="mb-0.5 ml-1 text-xs font-semibold text-ink-soft">{message.sender.displayName}</p>}
        {message.isMine ? (
          <div className="rounded-[18px] rounded-br-md bg-lantern px-3.5 py-2 text-[16px] leading-snug break-words whitespace-pre-wrap text-white">
            {message.text}
          </div>
        ) : (
          // tapping someone else's message opens report / block
          <button
            type="button"
            onClick={onOpen}
            title={t("Report or block")}
            className="rounded-[18px] rounded-bl-md border border-line bg-card px-3.5 py-2 text-left text-[16px] leading-snug break-words whitespace-pre-wrap"
          >
            {message.text}
          </button>
        )}
        <p className="mx-1 mt-0.5 text-[11px] text-ink-soft">
          {time}
          {message.filtered && t(", some words were hidden")}
        </p>
      </div>
    </li>
  );
}

function Composer({ groupId }: { groupId: number }) {
  const [text, setText] = useState("");
  const send = useSendMessage(groupId);
  const box = useRef<HTMLTextAreaElement>(null);
  const t = useT();

  // the box grows with the text, up to about five lines
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || send.isPending) return;
    send.mutate(trimmed, { onSuccess: () => setText("") });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter makes a new line; not while an input method (Chinese, Japanese…) is composing
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  const tooLong = text.length > MESSAGE_MAX_LENGTH;
  return (
    <form
      onSubmit={submit}
      className="sticky bottom-0 -mx-5 mt-3 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur"
    >
      <div className="flex items-end gap-2">
        <label className="sr-only" htmlFor="chat-text">
          {t("Message")}
        </label>
        <textarea
          id="chat-text"
          ref={box}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t("Write to your group…")}
          className="min-h-12 flex-1 resize-none rounded-[22px] border border-line-strong bg-card px-4 py-3 text-[16px] leading-snug"
        />
        <button
          type="submit"
          disabled={!text.trim() || tooLong || send.isPending}
          // a button that is off says why (the too-long case has its own line below the box)
          title={!text.trim() ? t("Write a message first") : undefined}
          className="min-h-12 shrink-0 rounded-full bg-lantern px-5 text-[16px] font-semibold text-white disabled:opacity-40"
        >
          {t("Send")}
        </button>
      </div>
      {tooLong && <ErrorNote>{t("A message has at most {max} characters.", { max: MESSAGE_MAX_LENGTH })}</ErrorNote>}
      {send.error && <ErrorNote>{t(send.error.message)}</ErrorNote>}
    </form>
  );
}
