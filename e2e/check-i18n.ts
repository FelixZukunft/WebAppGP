// npm run check:i18n  ->  lists every sentence in the website's code that has no Chinese text in client/src/zh.ts.
// It reads the t("…") calls of the student-facing screens (the admin page is for the team and stays English).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ZH } from "../client/src/zh";

const ROOT = new URL("../client/src/", import.meta.url).pathname;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && name !== "zh.ts" && name !== "i18n.tsx" ? [path] : [];
  });
}

const missing: string[] = [];
const used = new Set<string>();
let calls = 0;
for (const file of sourceFiles(ROOT)) {
  const code = readFileSync(file, "utf8");
  // t("…"), t('…') or t(`…`) with a plain sentence as the first argument
  for (const match of code.matchAll(/\bt\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
    if (match[1] === "`" && match[2]!.includes("${")) continue;
    const sentence = match[2]!.replace(/\\(["'`])/g, "$1");
    calls++;
    used.add(sentence);
    if (!(sentence in ZH)) missing.push(`${file.slice(ROOT.length)}: ${sentence}`);
  }
}

console.log(`${calls} t("…") calls, ${used.size} different sentences, ${Object.keys(ZH).length} entries in zh.ts`);
if (missing.length > 0) {
  console.error(`\n${missing.length} without a Chinese text:\n` + missing.map((line) => `  ${line}`).join("\n"));
  process.exit(1);
}
console.log("Every sentence has a Chinese text.");
