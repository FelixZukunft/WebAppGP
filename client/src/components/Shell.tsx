// The frame around every signed-in screen: a phone-width column and the bottom navigation
// with the three entries of the wireframes (groups, filter, profile).
import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { IconFilter, IconGroups, IconProfile } from "./ui";

export function Shell({ children, showNav: wantsNav = true }: { children: ReactNode; showNav?: boolean }) {
  // inside a chat the writing box takes the bottom of the screen
  const inChat = /^\/groups\/\d+/.test(useLocation().pathname);
  const showNav = wantsNav && !inChat;
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-paper shadow-[0_0_60px_oklch(0.33_0.035_55/0.12)]">
      <main className={`flex-1 px-5 pt-7 ${showNav ? "pb-32" : inChat ? "pb-0" : "pb-10"}`}>{children}</main>
      {showNav && <BottomNav />}
    </div>
  );
}

function BottomNav() {
  const { pathname } = useLocation();
  const entries = [
    { to: "/groups", label: "Groups", icon: <IconGroups />, active: pathname.startsWith("/groups") },
    {
      to: "/",
      label: "Match",
      icon: <IconFilter />,
      active: pathname === "/" || pathname.startsWith("/match") || pathname.startsWith("/waiting"),
    },
    { to: "/profile", label: "Profile", icon: <IconProfile />, active: pathname.startsWith("/profile") },
  ];
  return (
    <nav
      aria-label="Main"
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
export function ScreenTitle(props: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <header className="mb-6">
      {props.eyebrow && (
        <p className="mb-1 text-[13px] font-semibold tracking-wide text-lantern uppercase">{props.eyebrow}</p>
      )}
      <h1 className="text-[28px] leading-tight font-bold">{props.title}</h1>
      {props.children && <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{props.children}</p>}
    </header>
  );
}
