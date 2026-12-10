// The admin page of the BUJU team. Only students listed in ADMIN_STUDENT_IDS get here.
// Six tabs: overview (numbers, run the matching), reports, students, groups, rooms, and the log
// of every decision. Each decision can carry a note ("why"), which is kept in the log.
import { REPORT_REASONS, type EveningMatchingEntry, type Me } from "@buju/shared";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  useAdmin,
  useAdminAction,
  type AdminActionEntry,
  type AdminGroup,
  type AdminOverview,
  type AdminReport,
  type AdminRoom,
  type AdminStudent,
  type MatchingSummary,
} from "../api";
import { Chip, ErrorNote, IconBack, Loading as LoadingShape, TextInput } from "../components/ui";

const TABS = ["Overview", "Reports", "Students", "Groups", "Rooms", "Log"] as const;
type Tab = (typeof TABS)[number];

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function Admin({ me }: { me: Me }) {
  const [tab, setTab] = useState<Tab>("Overview");
  const overview = useAdmin<AdminOverview>("/overview");
  const open = overview.data?.openReports ?? 0;

  return (
    <div className="min-h-dvh bg-paper">
      <div className="mx-auto max-w-5xl px-5 pt-6 pb-16">
        <header className="mb-5 flex flex-wrap items-center gap-3">
          <Link to="/profile" className="-ml-2 inline-flex min-h-11 items-center gap-1 pr-3 text-[15px] font-semibold text-ink-soft">
            <IconBack /> Back to the app
          </Link>
          <h1 className="flex-1 text-[28px] leading-tight font-bold">Team admin</h1>
          <p className="text-sm text-ink-soft">Signed in as {me.studentId}</p>
        </header>

        <nav className="mb-6 flex flex-wrap gap-2" aria-label="Admin sections">
          {TABS.map((name) => (
            <Chip key={name} selected={tab === name} onClick={() => setTab(name)}>
              {name}
              {name === "Reports" && open > 0 && (
                <span className="ml-1.5 rounded-full bg-lantern px-1.5 text-xs font-bold text-white">{open}</span>
              )}
            </Chip>
          ))}
        </nav>

        {tab === "Overview" && <OverviewTab onOpenReports={() => setTab("Reports")} />}
        {tab === "Reports" && <ReportsTab />}
        {tab === "Students" && <StudentsTab />}
        {tab === "Groups" && <GroupsTab />}
        {tab === "Rooms" && <RoomsTab />}
        {tab === "Log" && <LogTab />}
      </div>
    </div>
  );
}

// ---------- building blocks ----------

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[var(--radius-inner)] border border-line bg-card p-4 ${className}`}>{children}</div>;
}

function Loading<T>({ query, children }: { query: { data?: T; error: Error | null; isPending: boolean }; children: (data: T) => ReactNode }) {
  if (query.isPending) return <LoadingShape shape="rows" />;
  if (query.error) return <ErrorNote>{query.error.message}</ErrorNote>;
  return <>{children(query.data as T)}</>;
}

/**
 * A decision button. The first tap opens a small form for the note; "Confirm" sends it.
 * `danger` paints it in the strong colour (suspend, close, hide).
 */
function Decide(props: { label: string; danger?: boolean; onConfirm: (note: string) => Promise<unknown>; pending?: boolean }) {
  const [opened, setOpened] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const look = props.danger ? "border-lantern text-lantern-dark" : "border-line-strong text-ink";
  if (!opened) {
    return (
      <button type="button" onClick={() => setOpened(true)} className={`min-h-10 rounded-[var(--radius-chip)] border px-3 text-sm font-semibold ${look}`}>
        {props.label}
      </button>
    );
  }
  return (
    // nested corners: a 24px box holds the 16px field at an 8px inset
    <div className="flex w-full flex-wrap items-end gap-2 rounded-[var(--radius-tile)] bg-peach-soft p-2">
      {/* wide enough for the example; on a phone the field takes its own line and the buttons go below it */}
      <label className="min-w-[min(100%,17rem)] flex-1">
        <span className="mb-1 block px-1 text-sm font-semibold">Why? (optional, logged)</span>
        <TextInput
          name="adminNote"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. test run with the team"
          maxLength={300}
          className="!min-h-10 text-[15px]"
          autoFocus
        />
      </label>
      <button
        type="button"
        disabled={props.pending}
        onClick={() =>
          props.onConfirm(note).then(
            () => setOpened(false),
            (e: unknown) => setError(e instanceof Error ? e.message : "Failed"),
          )
        }
        className={`min-h-10 rounded-[var(--radius-chip)] px-3 text-sm font-semibold text-white ${props.danger ? "bg-lantern" : "bg-ink"}`}
      >
        Confirm: {props.label.toLowerCase()}
      </button>
      <button type="button" onClick={() => setOpened(false)} className="min-h-10 px-2 text-sm text-ink-soft">
        Cancel
      </button>
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  );
}

function Badge({ children, tone = "soft" }: { children: ReactNode; tone?: "soft" | "warn" | "ok" }) {
  const look = tone === "warn" ? "bg-lantern text-white" : tone === "ok" ? "bg-leaf-soft text-leaf" : "bg-peach-soft text-ink";
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${look}`}>{children}</span>;
}

// ---------- overview ----------

const taipeiTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Taipei", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Whether the last evening matching ran by itself; so the team notices a missed evening the next morning. */
function LastEvening({ run }: { run: EveningMatchingEntry | null }) {
  if (!run) return <p className="mb-3 text-sm">Last evening matching: none yet.</p>;
  const how = { timer: "server clock", startup: "made up when the server woke", cron: "outside timer" }[run.trigger] ?? run.trigger;
  return (
    <p className="mb-3 text-sm">
      Last evening matching ({taipeiTime(run.evening)}, Taipei):{" "}
      {run.finishedAt ? (
        <>
          <Badge tone="ok">ran</Badge> at {taipeiTime(run.finishedAt)} by the {how}, {run.groupsFormed} groups, {run.studentsMatched} students
        </>
      ) : run.error ? (
        <>
          <Badge tone="warn">failed</Badge> {run.error} (tried again every 2 minutes until midnight)
        </>
      ) : (
        <Badge>running</Badge>
      )}
    </p>
  );
}

function OverviewTab({ onOpenReports }: { onOpenReports: () => void }) {
  const overview = useAdmin<AdminOverview>("/overview");
  const run = useAdminAction<MatchingSummary>();
  const [summary, setSummary] = useState<MatchingSummary | null>(null);

  return (
    <Loading query={overview}>
      {(o) => (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Students" value={o.students} note={`${o.profilesComplete} with profile, ${o.newStudentsLast7Days} new this week`} />
            <Stat label="Waiting tonight" value={o.waitingNow} />
            <Stat label="Active groups" value={o.activeGroups} />
            <Stat label="Messages, 7 days" value={o.messagesLast7Days} />
            <Stat label="Open reports" value={o.openReports} warn={o.openReports > 0} onClick={onOpenReports} />
            <Stat label="Suspended" value={o.suspended} />
            <Stat label="Blocks" value={o.blocks} />
          </div>

          <Card>
            <h2 className="mb-1 text-lg font-bold">Matching</h2>
            <p className="mb-3 text-sm text-ink-soft">
              Runs by itself every evening at 20:00. A group needs 3 to 6 students with both local and international students.
            </p>
            <LastEvening run={o.lastEvening} />
            <table className="mb-4 w-full text-left text-[15px]">
              <thead className="text-sm text-ink-soft">
                <tr>
                  <th className="py-1 pr-3 font-semibold">Room</th>
                  <th className="py-1 pr-3 font-semibold">Local</th>
                  <th className="py-1 pr-3 font-semibold">International</th>
                  <th className="py-1 font-semibold">Enough for a group?</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {o.rooms.map((room) => {
                  const total = room.waitingLocal + room.waitingInternational;
                  const enough = total >= 3 && room.waitingLocal > 0 && room.waitingInternational > 0;
                  return (
                    <tr key={room.id} className={room.active ? "" : "text-ink-soft line-through"}>
                      <td className="py-1.5 pr-3">{room.nameEn}</td>
                      <td className="pr-3">{room.waitingLocal}</td>
                      <td className="pr-3">{room.waitingInternational}</td>
                      <td>{total === 0 ? "–" : enough ? <Badge tone="ok">yes</Badge> : <Badge>not yet</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Decide
              label="Run the matching now"
              pending={run.isPending}
              onConfirm={(note) =>
                run.mutateAsync({ method: "POST", path: "/matching", body: { note } }).then((result) => setSummary(result))
              }
            />
            {summary && (
              <ul className="mt-3 space-y-1 text-[15px]">
                {summary.length === 0 && <li>Nobody was waiting.</li>}
                {summary.map((room) => (
                  <li key={room.room}>
                    <b>{room.room}</b>: {room.groupsFormed} groups, {room.studentsMatched} matched, {room.stillWaiting} still waiting
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-lg font-bold">Last decisions</h2>
            <ActionList actions={o.recentActions} />
          </Card>
        </div>
      )}
    </Loading>
  );
}

function Stat(props: { label: string; value: number; note?: string; warn?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <p className="text-sm text-ink-soft">{props.label}</p>
      <p className={`text-[32px] leading-tight font-black ${props.warn ? "text-lantern" : ""}`} style={{ fontFamily: "var(--font-display)" }}>
        {props.value}
      </p>
      {props.note && <p className="text-xs text-ink-soft">{props.note}</p>}
    </>
  );
  return props.onClick ? (
    <button type="button" onClick={props.onClick} className="rounded-[var(--radius-inner)] border border-line bg-card p-4 text-left">
      {body}
    </button>
  ) : (
    <Card>{body}</Card>
  );
}

// ---------- reports ----------

function ReportsTab() {
  const [showAll, setShowAll] = useState(false);
  const reports = useAdmin<AdminReport[]>(showAll ? "/reports?status=all" : "/reports");
  const act = useAdminAction();
  const reasonName = (code: string) => REPORT_REASONS.find((r) => r.code === code)?.nameEn ?? code;

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Chip selected={!showAll} onClick={() => setShowAll(false)}>
          Open
        </Chip>
        <Chip selected={showAll} onClick={() => setShowAll(true)}>
          All
        </Chip>
      </div>
      <Loading query={reports}>
        {(list) =>
          list.length === 0 ? (
            <p className="text-ink-soft">No {showAll ? "" : "open "}reports.</p>
          ) : (
            <div className="space-y-3">
              {list.map((r) => (
                <Card key={r.id}>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Badge tone="warn">{reasonName(r.reason)}</Badge>
                    {r.status !== "open" && <Badge>{r.status}</Badge>}
                    <span className="text-sm text-ink-soft">
                      {when(r.createdAt)}
                      {r.group && `, group ${r.group.id} (${r.group.roomNameEn})`}
                    </span>
                  </div>
                  <p className="text-[15px]">
                    <b>{r.reporter.displayName}</b> <span className="text-ink-soft">({r.reporter.studentId})</span> reported{" "}
                    <b>{r.reported.displayName}</b> <span className="text-ink-soft">({r.reported.studentId})</span>
                  </p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {r.reported.displayName} has {r.reported.reportCount} report{r.reported.reportCount === 1 ? "" : "s"} in total and is
                    blocked by {r.reported.blockCount}.{r.reported.suspended && " Suspended."}
                  </p>
                  {r.details && <p className="mt-2 text-[15px]">“{r.details}”</p>}
                  {r.message && (
                    <blockquote className={`mt-2 rounded-[var(--radius-chip)] bg-paper px-3 py-2 text-[15px] ${r.message.hidden ? "text-ink-soft line-through" : ""}`}>
                      Message: “{r.message.text}”{r.message.hidden && " (hidden)"}
                    </blockquote>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.message && (
                      <Decide
                        label={r.message.hidden ? "Show message again" : "Hide message"}
                        danger={!r.message.hidden}
                        pending={act.isPending}
                        onConfirm={(note) => act.mutateAsync({ method: "PATCH", path: `/messages/${r.message!.id}`, body: { hidden: !r.message!.hidden, note } })}
                      />
                    )}
                    <Decide
                      label={r.reported.suspended ? "Unsuspend student" : "Suspend student"}
                      danger={!r.reported.suspended}
                      pending={act.isPending}
                      onConfirm={(note) => act.mutateAsync({ method: "PATCH", path: `/users/${r.reported.userId}`, body: { suspended: !r.reported.suspended, note } })}
                    />
                    {r.status === "open" ? (
                      <>
                        <Decide
                          label="Mark reviewed"
                          pending={act.isPending}
                          onConfirm={(note) => act.mutateAsync({ method: "PATCH", path: `/reports/${r.id}`, body: { status: "reviewed", note } })}
                        />
                        <Decide
                          label="Dismiss"
                          pending={act.isPending}
                          onConfirm={(note) => act.mutateAsync({ method: "PATCH", path: `/reports/${r.id}`, body: { status: "dismissed", note } })}
                        />
                      </>
                    ) : (
                      <Decide
                        label="Open again"
                        pending={act.isPending}
                        onConfirm={(note) => act.mutateAsync({ method: "PATCH", path: `/reports/${r.id}`, body: { status: "open", note } })}
                      />
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )
        }
      </Loading>
    </div>
  );
}

// ---------- students ----------

function StudentsTab() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const students = useAdmin<AdminStudent[]>(`/students${search ? `?q=${encodeURIComponent(search)}` : ""}`);
  const act = useAdminAction();

  return (
    <div className="space-y-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Student ID or display name" className="flex-1" />
        <button type="submit" className="min-h-13 rounded-[var(--radius-inner)] bg-ink px-5 font-semibold text-paper">
          Search
        </button>
      </form>
      <Loading query={students}>
        {(list) => (
          <div className="space-y-2">
            {list.length === 0 && <p className="text-ink-soft">Nobody found.</p>}
            {list.map((s) => (
              <Card key={s.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-[200px] flex-1">
                  <p className="font-semibold">
                    {s.displayName} <span className="font-normal text-ink-soft">{s.studentId}</span>{" "}
                    {s.isAdmin && <Badge tone="ok">team</Badge>} {s.suspended && <Badge tone="warn">suspended</Badge>}
                  </p>
                  <p className="text-sm text-ink-soft">
                    {s.studentType ?? "no profile"}, joined {when(s.createdAt)}, {s.groupCount} groups, {s.messageCount} messages
                  </p>
                  <p className="text-sm">
                    {s.reportCount} reports ({s.openReportCount} open), blocked by {s.blockedByCount}
                  </p>
                </div>
                {!s.isAdmin && (
                  <Decide
                    label={s.suspended ? "Unsuspend" : "Suspend"}
                    danger={!s.suspended}
                    pending={act.isPending}
                    onConfirm={(note) => act.mutateAsync({ method: "PATCH", path: `/users/${s.userId}`, body: { suspended: !s.suspended, note } })}
                  />
                )}
              </Card>
            ))}
          </div>
        )}
      </Loading>
    </div>
  );
}

// ---------- groups ----------

function GroupsTab() {
  const groups = useAdmin<AdminGroup[]>("/groups");
  const act = useAdminAction();
  return (
    <Loading query={groups}>
      {(list) => (
        <div className="space-y-2">
          {list.length === 0 && <p className="text-ink-soft">No groups yet.</p>}
          {list.map((g) => (
            <Card key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-[220px] flex-1">
                <p className="font-semibold">
                  Group {g.id}, {g.roomNameEn} {g.status === "closed" && <Badge>closed</Badge>}{" "}
                  {g.openReports > 0 && <Badge tone="warn">{g.openReports} open reports</Badge>}
                </p>
                <p className="text-sm text-ink-soft">
                  formed {when(g.createdAt)}, {g.messageCount} messages
                  {g.lastMessageAt ? `, last ${when(g.lastMessageAt)}` : ", nobody wrote yet"}
                </p>
                <p className="text-sm">
                  {g.members.map((m, i) => (
                    <span key={m.userId} className={m.left ? "text-ink-soft line-through" : ""}>
                      {i > 0 && ", "}
                      {m.displayName} ({m.studentType === "international" ? "intl" : "local"})
                    </span>
                  ))}
                </p>
              </div>
              <Decide
                label={g.status === "active" ? "Close group" : "Reopen group"}
                danger={g.status === "active"}
                pending={act.isPending}
                onConfirm={(note) =>
                  act.mutateAsync({ method: "PATCH", path: `/groups/${g.id}`, body: { status: g.status === "active" ? "closed" : "active", note } })
                }
              />
            </Card>
          ))}
        </div>
      )}
    </Loading>
  );
}

// ---------- rooms ----------

function RoomsTab() {
  const rooms = useAdmin<AdminRoom[]>("/rooms");
  const act = useAdminAction<AdminRoom[]>();
  const [type, setType] = useState<"interest" | "language">("interest");
  const [nameEn, setNameEn] = useState("");
  const [nameZh, setNameZh] = useState("");

  return (
    <div className="space-y-5">
      <Loading query={rooms}>
        {(list) => (
          <div className="space-y-2">
            {list.map((room) => (
              <Card key={room.id} className="flex flex-wrap items-center gap-3">
                <div className="flex-1">
                  <p className={`font-semibold ${room.active ? "" : "text-ink-soft line-through"}`}>
                    {room.nameEn} <span className="font-normal text-ink-soft">{room.nameZh}</span>
                  </p>
                  <p className="text-sm text-ink-soft">
                    {room.type}, {room.waiting} waiting, {room.groups} groups so far
                  </p>
                </div>
                <Decide
                  label={room.active ? "Switch off" : "Switch on"}
                  danger={room.active}
                  pending={act.isPending}
                  onConfirm={(note) => act.mutateAsync({ method: "PATCH", path: `/rooms/${room.id}`, body: { active: !room.active, note } })}
                />
              </Card>
            ))}
          </div>
        )}
      </Loading>
      <p className="text-sm text-ink-soft">Switching a room off hides it from students and ends tonight's waiting requests in it.</p>

      <Card>
        <h2 className="mb-3 text-lg font-bold">Add a room</h2>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            act.mutate(
              { method: "POST", path: "/rooms", body: { type, nameEn, nameZh } },
              {
                onSuccess: () => {
                  setNameEn("");
                  setNameZh("");
                },
              },
            );
          }}
        >
          <div className="flex gap-2">
            <Chip selected={type === "interest"} onClick={() => setType("interest")}>
              Interest
            </Chip>
            <Chip selected={type === "language"} onClick={() => setType("language")}>
              Language
            </Chip>
          </div>
          <TextInput value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="English name, e.g. Board games" className="min-w-[200px] flex-1" />
          <TextInput value={nameZh} onChange={(e) => setNameZh(e.target.value)} placeholder="中文, 例如 桌遊" className="w-40" />
          <button type="submit" disabled={act.isPending} className="min-h-13 rounded-[var(--radius-inner)] bg-ink px-5 font-semibold text-paper">
            Add room
          </button>
        </form>
        {act.error && <ErrorNote>{act.error.message}</ErrorNote>}
      </Card>
    </div>
  );
}

// ---------- log ----------

function LogTab() {
  const actions = useAdmin<AdminActionEntry[]>("/actions");
  return <Loading query={actions}>{(list) => <ActionList actions={list} />}</Loading>;
}

const ACTION_LABEL: Record<string, string> = {
  suspend: "suspended student",
  unsuspend: "unsuspended student",
  hide_message: "hid message",
  show_message: "showed message again",
  report_reviewed: "marked report reviewed",
  report_dismissed: "dismissed report",
  report_open: "opened report again",
  close_group: "closed group",
  reopen_group: "reopened group",
  add_room: "added room",
  room_on: "switched room on",
  room_off: "switched room off",
  run_matching: "ran the matching",
};

function ActionList({ actions }: { actions: AdminActionEntry[] }) {
  if (actions.length === 0) return <p className="text-ink-soft">No decisions yet.</p>;
  return (
    <ul className="divide-y divide-line">
      {actions.map((a) => (
        <li key={a.id} className="py-2 text-[15px]">
          <span className="text-sm text-ink-soft">{when(a.createdAt)}</span>, <b>{a.admin.displayName}</b>{" "}
          {ACTION_LABEL[a.action] ?? a.action}
          {a.targetId !== null && ` #${a.targetId}`}
          {a.note && <span className="text-ink-soft"> — “{a.note}”</span>}
        </li>
      ))}
    </ul>
  );
}
