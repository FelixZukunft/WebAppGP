// Invitations from friends, under the title of the start page, the waiting page and the groups page.
// A student who joins a room can name one friend. That friend sees it here, looking like the group card it leads
// to, and joins the same room with one tap or says no. It appears without a reload (useLiveInvitations).
// The card shows the student ID next to the name: a display name is free text, the student ID is checked by email.
import { MATCHING_TIME, type Invitation } from "@buju/shared";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useAcceptInvitation, useBlock, useDeclineInvitation, useInvitations, useLiveInvitations } from "../api";
import { useNames, useT } from "../i18n";
import { useMatchingDay } from "../when";
import { RoomArt, roomTileBackground } from "./RoomArt";
import { Button, ErrorNote } from "./ui";

export function Invitations() {
  const invitations = useInvitations();
  useLiveInvitations();
  // invitations this student said no to on this screen: the place to block the sender, until "Done"
  const [declined, setDeclined] = useState<Invitation[]>([]);
  const t = useT();
  const open = invitations.data ?? [];

  if (open.length === 0 && declined.length === 0) return null;
  return (
    <section aria-label={t("Invitations")} className="mb-6 space-y-3">
      {open.map((invitation) => (
        <InvitationCard key={invitation.id} invitation={invitation} onDeclined={() => setDeclined((all) => [...all, invitation])} />
      ))}
      {declined.map((invitation) => (
        <DeclinedNote key={invitation.id} invitation={invitation} onDone={() => setDeclined((all) => all.filter((other) => other.id !== invitation.id))} />
      ))}
    </section>
  );
}

function InvitationCard({ invitation, onDeclined }: { invitation: Invitation; onDeclined: () => void }) {
  const accept = useAcceptInvitation();
  const decline = useDeclineInvitation();
  const navigate = useNavigate();
  const t = useT();
  const names = useNames();
  const when = useMatchingDay();
  const name = invitation.from.displayName;
  const busy = accept.isPending || decline.isPending;
  const error = accept.error ?? decline.error;

  return (
    <article className="overflow-hidden rounded-[var(--radius-tile)] border border-line bg-card shadow-[var(--shadow-soft)]">
      <header className="grain flex items-center gap-4 px-5 py-4" style={{ background: roomTileBackground(invitation.room) }}>
        <RoomArt room={invitation.room} size={52} />
        <div className="min-w-0">
          <h2 className="text-[20px] leading-tight font-bold">{t("{name} invites you to {room}", { name, room: names(invitation.room).main })}</h2>
          <p className="mt-1 text-sm leading-snug text-ink-soft">
            {t("Student ID {id}. Join, and you two end up in the same group {when} at {time}.", { id: invitation.from.studentId, when, time: MATCHING_TIME })}
          </p>
        </div>
      </header>
      {/* one action first; the no is a plain line below it, so a long name never squeezes the two */}
      <div className="border-t border-line px-5 pt-4 pb-2">
        <Button type="button" disabled={busy} onClick={() => accept.mutate(invitation.id, { onSuccess: () => navigate("/waiting") })}>
          {accept.isPending ? t("Joining…") : t("Join with {name}", { name })}
        </Button>
        <button
          type="button"
          disabled={busy}
          onClick={() => decline.mutate(invitation.id, { onSuccess: onDeclined })}
          className="mt-1 min-h-11 w-full text-[15px] font-semibold text-ink-soft disabled:opacity-50"
        >
          {t("No thanks")}
        </button>
        {error && <ErrorNote>{t(error.message)}</ErrorNote>}
      </div>
    </article>
  );
}

/** After a no: one line that says so, and the way to stop further invitations from a student one does not know. */
function DeclinedNote({ invitation, onDone }: { invitation: Invitation; onDone: () => void }) {
  const block = useBlock();
  const t = useT();
  const name = invitation.from.displayName;
  return (
    <div role="status" className="rounded-[var(--radius-inner)] border border-line bg-card px-4 py-3 text-[15px] leading-relaxed">
      <p className="font-semibold">{block.isSuccess ? t("{name} is blocked.", { name }) : t("You said no to {name}.", { name })}</p>
      <p className="text-ink-soft">
        {block.isSuccess
          ? t("{name} is not told. You can unblock later in your profile.", { name })
          : t("Don't know this student? Block them, and they cannot invite you again.")}
      </p>
      {block.error && <ErrorNote>{t(block.error.message)}</ErrorNote>}
      <div className="mt-1 flex items-center gap-5">
        <button type="button" onClick={onDone} className="min-h-11 text-[15px] font-semibold text-lantern-dark">
          {t("Done")}
        </button>
        {!block.isSuccess && (
          <button type="button" disabled={block.isPending} onClick={() => block.mutate(invitation.from.userId)} className="min-h-11 text-[15px] font-semibold text-ink-soft">
            {t("Block {name}", { name })}
          </button>
        )}
      </div>
    </div>
  );
}
