// After the matching: tell every member of a new group by email that the group is ready.
// Until Milestone 3 a matched student only found out by opening the app.
import { isPlaceholderEmail } from "@buju/shared";
import { env } from "../env";
import type { Mailer } from "../mail";

export type FormedGroup = { groupId: number; roomNameEn: string; roomNameZh: string; memberEmails: string[] };
export type GroupNotifier = (groups: FormedGroup[]) => Promise<void>;

/**
 * One email per member, the members of a group at the same time. A mail that fails is written to the log
 * and skipped: the group exists either way, and the student still sees it in the app.
 */
export function groupReadyNotifier(mailer: Mailer, siteUrl = env.publicUrl): GroupNotifier {
  return async (groups) => {
    for (const group of groups) {
      const info = { roomNameEn: group.roomNameEn, roomNameZh: group.roomNameZh, size: group.memberEmails.length, link: `${siteUrl}/groups` };
      // the placeholders of the pilot have no mailbox; the size above still counts them, they are in the group
      const realEmails = group.memberEmails.filter((email) => !isPlaceholderEmail(email));
      await Promise.all(
        realEmails.map(async (email) => {
          try {
            await mailer.sendGroupReady(email, info);
          } catch (error) {
            console.error(`[mail] group-ready mail for group ${group.groupId} could not be sent to ${email}:`, error instanceof Error ? error.message : error);
          }
        }),
      );
    }
  };
}
