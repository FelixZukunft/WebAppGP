// Sensitive-word moderation (敏感字眼審查). Runs on every chat message before it is saved,
// and on the fields of a profile that other students see.
//
// Words found are replaced with ＊, so the rest of the message still gets through.
// To add a word, add it to one of the two lists below. Keep entries specific:
// "幹" alone would also hit 幹嘛 ("what are you doing"), "媽的" would hit 我媽的 ("my mum's").

/** English: matched as whole words, any case, letters may repeat ("fuuuck") or be swapped for look-alikes ("sh1t"). */
const ENGLISH = [
  "fuck", "fucker", "fucking", "motherfucker", "fck",
  "shit", "bullshit", "bitch", "bastard", "asshole", "dick", "dickhead", "cock", "cunt", "pussy",
  "twat", "wanker", "whore", "slut", "retard", "retarded",
  "nigger", "nigga", "faggot", "fag", "chink", "gook", "spic", "kike",
  "rape", "rapist", "kys", "kill yourself", "go die",
];

/** Chinese (Traditional and Simplified): matched anywhere in the text. */
const CHINESE = [
  "幹你娘", "幹恁娘", "幹您娘", "幹你老師", "操你媽", "操你妈", "肏", "他媽的", "他妈的", "你媽的", "你妈的",
  "靠北", "靠杯", "機掰", "雞掰", "机掰", "雞巴", "鸡巴", "機巴", "屌", "婊", "賤人", "贱人", "王八蛋",
  "白癡", "白痴", "北七", "智障", "腦殘", "脑残", "傻逼", "傻B", "去死", "支那", "黑鬼",
];

const LOOK_ALIKES: Record<string, string> = { a: "a@4", e: "e3", i: "i1!", o: "o0", s: "s$5", t: "t7" };

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function englishPattern(word: string): string {
  const letters = [...word].map((char) => {
    if (char === " ") return "\\s+";
    const options = LOOK_ALIKES[char] ?? char;
    return `[${escape(options)}]+`;
  });
  // (?<![a-z0-9]) and (?![a-z]) work like \b but also when the word ends in a look-alike such as "$"
  return `(?<![a-z0-9])${letters.join("")}(?:s|es|ed|ing)?(?![a-z])`;
}

const PATTERN = new RegExp(
  [...ENGLISH.map(englishPattern), ...CHINESE.map((word) => escape(word))].join("|"),
  "giu",
);

export type FilterResult = { text: string; filtered: boolean };

/** Replaces every sensitive word with ＊ (one per character). */
export function filterText(text: string): FilterResult {
  let filtered = false;
  const cleaned = text.replace(PATTERN, (match) => {
    filtered = true;
    return "＊".repeat([...match].length);
  });
  return { text: cleaned, filtered };
}

export function containsSensitiveWord(text: string): boolean {
  PATTERN.lastIndex = 0;
  const found = PATTERN.test(text);
  PATTERN.lastIndex = 0;
  return found;
}
