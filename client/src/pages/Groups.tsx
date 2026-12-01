// Wireframe IV: the groups page. Lists the groups the matching put the student into,
// with the public profile of every member, and the way into each group's chat.
import type { Group, PublicProfile } from "@buju/shared";
import { Link } from "react-router";
import { useGroups, useInvitations } from "../api";
import { Invitations } from "../components/Invitations";
import { RoomArt, roomTileBackground } from "../components/RoomArt";
import { ScreenTitle } from "../components/Shell";
import { Avatar, Button, ErrorNote, Loading } from "../components/ui";
import { useLanguage, useNames, useT } from "../i18n";
import { LEVEL_CEFR, LEVEL_LABEL, STUDENT_TYPE_LABEL, languageName, learningGoalName } from "../labels";

export function Groups() {
  const groups = useGroups();
  // with an invitation on the screen, joining the friend is the one main action
  const invited = (useInvitations().data ?? []).length > 0;
  const t = useT();

  if (groups.isPending) return <Loading shape="card" />;
  if (groups.error) return <ErrorNote>{t(groups.error.message)}</ErrorNote>;

  if (groups.data.length === 0) {
    return (
      <>
        <ScreenTitle title={t("No group yet")}>
          {t("Groups are formed every evening at 20:00 from everyone who joined a room that day.")}
        </ScreenTitle>
        <Invitations />
        <Link to="/">
          <Button type="button" variant={invited ? "quiet" : "primary"}>
            {t("Find a group")}
          </Button>
        </Link>
      </>
    );
  }

  return (
    <>
      <ScreenTitle title={t("Your groups")}>{t("Say hi, and decide together where and when to meet.")}</ScreenTitle>
      <Invitations />
      <div className="space-y-5">
        {groups.data.map((group) => (
          <GroupCard key={group.id} group={group} />
        ))}
      </div>
    </>
  );
}

function GroupCard({ group }: { group: Group }) {
  const t = useT();
  const names = useNames();
  const { lang } = useLanguage();
  const formed = new Date(group.createdAt).toLocaleDateString(lang === "zh" ? "zh-TW" : "en-GB", { day: "numeric", month: "short" });
  return (
    <article className="overflow-hidden rounded-[var(--radius-tile)] border border-line bg-card shadow-[var(--shadow-soft)]">
      <header className="grain flex items-center gap-4 px-5 py-4" style={{ background: roomTileBackground(group.room) }}>
        <RoomArt room={group.room} size={52} />
        <div>
          <h2 className="text-[22px] leading-tight font-bold">
            {names(group.room).main} <span className="text-base font-normal text-ink-soft">{names(group.room).other}</span>
          </h2>
          <p className="text-sm text-ink-soft">
            {t("{count} students, matched on {date}", { count: group.members.length, date: formed })}
          </p>
        </div>
      </header>
      {/* the way on comes first: with five members the list below is longer than a screen */}
      <div className="border-b border-line px-5 py-4">
        <Link to={`/groups/${group.id}`}>
          <Button type="button">{t("Open group chat")}</Button>
        </Link>
      </div>
      <ul className="divide-y divide-line px-5">
        {group.members.map((member) => (
          <MemberRow key={member.userId} member={member} />
        ))}
      </ul>
    </article>
  );
}

function MemberRow({ member }: { member: PublicProfile }) {
  const t = useT();
  const { lang } = useLanguage();
  const comma = lang === "zh" ? "、" : ", ";
  const lower = (text: string) => (lang === "zh" ? text : text.toLowerCase());
  const native = member.languages.filter((l) => l.kind === "native").map((l) => languageName(l.code, lang));
  const learning = member.languages
    .filter((l) => l.kind === "learning")
    .map((l) => {
      const level = `${lower(LEVEL_LABEL[l.level][lang])} ${LEVEL_CEFR[l.level]}`;
      const goals = l.goals.map((g) => lower(learningGoalName(g, lang)));
      const language = languageName(l.code, lang);
      return goals.length
        ? t("{language} ({level}) for {goals}", { language, level, goals: goals.join(comma) })
        : t("{language} ({level})", { language, level });
    });
  return (
    <li className="flex gap-3 py-3.5">
      <Avatar name={member.displayName} seed={member.userId} />
      <div className="min-w-0 flex-1">
        <p className="text-[17px] font-semibold">
          {member.displayName}
          {member.isMe && <span className="ml-2 rounded-full bg-peach px-2 py-0.5 text-xs font-semibold">{t("you")}</span>}
        </p>
        <p className="text-sm text-ink-soft">
          {[STUDENT_TYPE_LABEL[member.studentType][lang], member.homeCountry, member.realName].filter(Boolean).join(comma)}
        </p>
        <p className="mt-1 text-sm">
          {t("Speaks {languages}", { languages: native.join(comma) })}
          {learning.length > 0 && t("; learning {languages}", { languages: learning.join(comma) })}
        </p>
        {member.interests.length > 0 && (
          <p className="mt-0.5 text-sm text-ink-soft">
            {t("Likes {interests}", { interests: member.interests.map((i) => (lang === "zh" ? i.nameZh : i.nameEn.toLowerCase())).join(comma) })}
          </p>
        )}
      </div>
    </li>
  );
}
