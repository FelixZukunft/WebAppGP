// The frame around every signed-in screen: a phone-width column, BUJU's name at the top and the bottom
// navigation with the three entries of the wireframes (groups, filter, profile).
import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { LanguageSwitch, useT } from "../i18n";
import { NameZh } from "./Logo";
import { IconFilter, IconGroups, IconProfile } from "./ui";

/** Space above the name bar; on a phone that runs BUJU from the home screen, at least the height of the status bar. */
export const TOP_SPACE = "pt-[max(6px,env(safe-area-inset-top))]";

export function Shell({
  children,
  showNav: wantsNav = true,
  languageSwitch = false,
}: {
  children: ReactNode;
  showNav?: boolean;
  /** The switch sits in the name bar, so it never pushes the title down. The profile page always has it. */
  languageSwitch?: boolean;
}) {
  const { pathname } = useLocation();
  // inside a chat the chat's own header takes the top and the writing box takes the bottom of the screen
  const inChat = /^\/groups\/\d+/.test(pathname);
  const showNav = wantsNav && !inChat;
  const withSwitch = languageSwitch || pathname.startsWith("/profile");
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-paper shadow-[0_0_60px_oklch(0.33_0.035_55/0.12)]">
      <main className={`flex-1 px-5 ${inChat ? "pt-7" : TOP_SPACE} ${showNav ? "pb-32" : inChat ? "pb-0" : "pb-10"}`}>
        {!inChat && <NameBar link={showNav} right={withSwitch ? <LanguageSwitch className="-mr-2" /> : undefined} />}
        {children}
      </main>
      {showNav && <BottomNav />}
    </div>
  );
}

/** BUJU's name as on the sign-in screen, small: 不揪 with the lantern question mark, then BUJU. */
export function Brand() {
  return (
    <span className="flex items-baseline gap-1.5">
      <NameZh className="text-[22px] leading-none font-black" />
      <span className="text-[13px] leading-none font-semibold text-ink-soft">BUJU</span>
    </span>
  );
}

/** The bar on top of every page: the name on the left (a way back to the start page), room for the language switch on the right. */
export function NameBar({ link = false, right }: { link?: boolean; right?: ReactNode }) {
  const name = "flex min-h-11 items-center";
  return (
    <div className="mb-3 flex items-center justify-between">
      {link ? (
        <Link to="/" data-brand className={name}>
          <Brand />
        </Link>
      ) : (
        <p data-brand className={name}>
          <Brand />
        </p>
      )}
      {right}
    </div>
  );
}

function BottomNav() {
  const { pathname } = useLocation();
  const t = useT();
  const entries = [
    { to: "/groups", label: t("Groups"), icon: <IconGroups />, active: pathname.startsWith("/groups") },
    {
      to: "/",
      label: t("Match"),
      icon: <IconFilter />,
      active: pathname === "/" || pathname.startsWith("/match") || pathname.startsWith("/waiting"),
    },
    { to: "/profile", label: t("Profile"), icon: <IconProfile />, active: pathname.startsWith("/profile") },
  ];
  return (
    <nav
      aria-label={t("Main")}
      className="fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-[430px] px-4 pb-[max(14px,env(safe-area-inset-bottom))]"
    >
      {/* outer radius 26px, padding 6px, so the entries inside get 20px */}
      <ul className="grid grid-cols-3 gap-1 rounded-[26px] border border-line bg-card/90 p-1.5 shadow-[var(--shadow-lift)] backdrop-blur">
        {entries.map((entry) => (
          <li key={entry.to}>
            <NavLink
              to={entry.to}
              aria-current={entry.active ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[20px] text-xs font-semibold transition-colors ${
                entry.active ? "bg-peach text-ink" : "text-ink-soft"
              }`}
            >
              {entry.icon}
              {entry.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The title block at the top of a screen. */
export function ScreenTitle(props: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-[28px] leading-tight font-bold">{props.title}</h1>
      {props.children && <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{props.children}</p>}
    </header>
  );
}
