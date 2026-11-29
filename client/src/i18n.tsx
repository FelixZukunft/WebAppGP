// The English/Chinese switch. The texts stay in the code in English; t("…") looks the sentence up in zh.ts
// when the student chose Chinese. A sentence without a Chinese entry is shown in English, and
// `npm run check:i18n` lists every sentence that has none.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ZH, ZH_PATTERNS } from "./zh";

export type Lang = "en" | "zh";
type Values = Record<string, string | number>;
/** t("Hi {name}", { name }) gives the sentence in the chosen language with the values put in. */
export type Translate = (text: string, values?: Values) => string;

const STORAGE_KEY = "bujiu_lang";
/**
 * A phone that is set to Chinese starts in Chinese; every other phone starts in English. On since
 * Chiang read zh.ts as a native speaker (29 Nov 2026). The student's own choice always wins.
 */
const FOLLOW_PHONE_LANGUAGE = true;

function fill(template: string, values?: Values): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

/** The Chinese for one English sentence: the entry, a pattern for messages with a value in them, or the English. */
function chinese(text: string): string {
  const entry = ZH[text];
  if (entry !== undefined) return entry;
  for (const [pattern, sentence] of ZH_PATTERNS) {
    const found = pattern.exec(text);
    if (found) return sentence.replace("$1", found[1] ?? "");
  }
  // the server names the field in front of an input error ("text: Write a message first")
  const afterField = /^[A-Za-z][\w.[\]]*: (.+)$/.exec(text);
  if (afterField && afterField[1] !== text) return chinese(afterField[1]!);
  return text;
}

export function translate(lang: Lang, text: string, values?: Values): string {
  return fill(lang === "zh" ? chinese(text) : text, values);
}

function firstLanguage(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {
    // private windows may refuse storage; the default below still works
  }
  return FOLLOW_PHONE_LANGUAGE && navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
}

type Language = { lang: Lang; setLang: (lang: Lang) => void; t: Translate };
const LanguageContext = createContext<Language>({ lang: "en", setLang: () => {}, t: fill });

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(firstLanguage);
  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hant-TW" : "en";
  }, [lang]);
  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // the choice then lasts until the page is closed
    }
  }, []);
  const value = useMemo<Language>(() => ({ lang, setLang, t: (text, values) => translate(lang, text, values) }), [lang, setLang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useT(): Translate {
  return useContext(LanguageContext).t;
}

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

/** Of a pair of names from the server (rooms, interests, languages): the one for the chosen language first. */
export function useNames(): (item: { nameEn: string; nameZh: string }) => { main: string; other: string } {
  const { lang } = useLanguage();
  return (item) => (lang === "zh" ? { main: item.nameZh, other: item.nameEn } : { main: item.nameEn, other: item.nameZh });
}

/** The switch itself: it names the language it switches to, in that language. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLanguage();
  return (
    <button
      type="button"
      lang={lang === "zh" ? "en" : "zh-Hant-TW"}
      onClick={() => setLang(lang === "zh" ? "en" : "zh")}
      className={`min-h-11 px-2 text-[15px] font-semibold text-ink-soft underline underline-offset-4 ${className}`}
    >
      {lang === "zh" ? "English" : "中文"}
    </button>
  );
}
