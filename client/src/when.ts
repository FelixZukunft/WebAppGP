// "tonight", "tomorrow" or "on Saturday": when the next matching is, in the student's language.
import { nextMatching } from "@buju/shared";
import { useT } from "./i18n";

export function useMatchingDay(): string {
  const t = useT();
  const next = nextMatching();
  if (next.when === "tonight") return t("tonight");
  if (next.when === "tomorrow") return t("tomorrow");
  const days = [t("on Sunday"), t("on Monday"), t("on Tuesday"), t("on Wednesday"), t("on Thursday"), t("on Friday"), t("on Saturday")];
  return days[next.weekday]!;
}
