// The first visit from a phone's browser: how to put BUJU on the home screen, so it opens like an app.
// Shown once (see homeScreen.ts); "Continue in the browser" leads on to the sign-in and the page does not come back.
// It comes before the sign-in on purpose: on an iPhone the home-screen BUJU keeps its own sign-in, so signing in
// in Safari first would mean signing in twice.
import type { ReactNode } from "react";
import { NameBar, TOP_SPACE } from "../components/Shell";
import { Button, IconDots, IconShare } from "../components/ui";
import { addToHomeScreen, phone, useInstallOffer, type Phone } from "../homeScreen";
import { LanguageSwitch, useT } from "../i18n";

export function HomeScreen({ onContinue }: { onContinue: () => void }) {
  const t = useT();
  const kind = phone() ?? "iphone";
  const { canAdd, added } = useInstallOffer();

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-paper shadow-[0_0_60px_oklch(0.33_0.035_55/0.12)]">
      <main className={`flex flex-1 flex-col px-5 pb-10 ${TOP_SPACE}`}>
        <NameBar right={<LanguageSwitch className="-mr-2" />} />

        {/* what the student will find on the home screen: the icon with its name under it */}
        <figure className="mt-3 flex w-fit flex-col items-center gap-1.5" aria-hidden>
          <img src="/icon-192.png" alt="" width={72} height={72} className="rounded-[16px] shadow-[var(--shadow-soft)]" />
          <figcaption className="text-xs font-semibold text-ink-soft">BUJU</figcaption>
        </figure>

        <h1 className="mt-6 text-[28px] leading-tight font-bold">{t("Put BUJU on your home screen")}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
          {t("Then BUJU opens like an app: full screen, one tap from your home screen.")}
        </p>

        {added ? (
          <p className="mt-8 text-[17px] leading-snug font-semibold">{t("BUJU is on your home screen now. Open it from there.")}</p>
        ) : kind === "android" && canAdd ? (
          <Button className="mt-8" onClick={() => void addToHomeScreen()}>
            {t("Add BUJU to your home screen")}
          </Button>
        ) : (
          <Steps kind={kind} />
        )}

        <div className="mt-auto pt-10">
          <Button variant="quiet" onClick={onContinue}>
            {t("Continue in the browser")}
          </Button>
        </div>
      </main>
    </div>
  );
}

function Steps({ kind }: { kind: Phone }) {
  const t = useT();
  const icons: Record<string, ReactNode> = {
    share: <IconShare size={19} />,
    more: (
      <span role="img" aria-label={t("More")} className="inline-flex">
        <IconDots size={19} />
      </span>
    ),
    menu: (
      <span role="img" aria-label={t("Menu")} className="inline-flex">
        <IconDots size={19} upright />
      </span>
    ),
  };
  const steps =
    kind === "iphone"
      ? [
          t("Tap {share} Share in Safari. If you don't see it, tap {more} first."),
          t("Tap “Add to Home Screen” (under “View More” if it is not in the list), then “Add”."),
          t("Open BUJU from your home screen and sign in there."),
        ]
      : [
          t("Tap {menu} at the top right of Chrome."),
          t("Tap “Add to home screen”, then “Install”."),
          t("Open BUJU from your home screen and sign in there."),
        ];
  return (
    <ol className="mt-8 space-y-5">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-peach text-[15px] font-bold">{i + 1}</span>
          <span className="pt-1 text-[17px] leading-snug">{withIcons(step, icons)}</span>
        </li>
      ))}
    </ol>
  );
}

/** Puts the drawn icon where a sentence says {share}, {more} or {menu}. */
function withIcons(text: string, icons: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    if (!name || !icons[name]) return part;
    return (
      <span key={i} className="mx-0.5 inline-flex translate-y-[3px] text-ink">
        {icons[name]}
      </span>
    );
  });
}
