// Decides which screen to show:
//   first visit from a phone's browser -> how to put BUJU on the home screen (once)
//   nobody signed in        -> sign-in
//   profile not finished    -> profile (nothing else, because the matching needs it)
//   otherwise               -> the app with its bottom navigation
import { Navigate, Route, Routes, useLocation } from "react-router";
import { ApiError, useMe } from "./api";
import { useEffect, useState } from "react";
import { useT } from "./i18n";
import { Loading } from "./components/ui";
import { markSeen, wantsHomeScreenPage } from "./homeScreen";
import { Admin } from "./pages/Admin";
import { NameBar, Shell, TOP_SPACE } from "./components/Shell";
import { GroupChat } from "./pages/GroupChat";
import { Groups } from "./pages/Groups";
import { HomeScreen } from "./pages/HomeScreen";
import { MatchRooms, MatchStart } from "./pages/Match";
import { Profile } from "./pages/Profile";
import { SignIn } from "./pages/SignIn";
import { Waiting } from "./pages/Waiting";

export function App() {
  const me = useMe(); // asked for right away, so a sleeping server wakes while the student reads the home-screen page
  const { pathname } = useLocation();
  const t = useT();
  const [homeScreenPage, setHomeScreenPage] = useState(wantsHomeScreenPage);

  if (homeScreenPage) {
    return (
      <HomeScreen
        onContinue={() => {
          markSeen();
          setHomeScreenPage(false);
        }}
      />
    );
  }
  if (me.isPending) return <Opening />;
  if (me.isError) {
    const suspended = me.error instanceof ApiError && me.error.code === "account_suspended";
    return <Splash text={suspended ? t(me.error.message) : t("BUJU cannot reach its server right now. Try again in a moment.")} />;
  }
  if (!me.data) return <SignIn />;

  // the admin page is wider than the phone column and has no bottom navigation
  if (pathname.startsWith("/admin") && me.data.isAdmin) return <Admin me={me.data} />;

  if (!me.data.profileComplete) {
    return (
      <Shell showNav={false} languageSwitch>
        <Profile me={me.data} firstTime />
      </Shell>
    );
  }

  return (
    <Shell>
      <Routes>
        <Route path="/" element={<MatchStart me={me.data} />} />
        <Route path="/match/:type" element={<MatchRooms />} />
        <Route path="/waiting" element={<Waiting />} />
        <Route path="/groups" element={<Groups />} />
        <Route path="/groups/:id" element={<GroupChat me={me.data} />} />
        <Route path="/profile" element={<Profile me={me.data} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

/**
 * The first moment, before BUJU knows who is there. The free server sleeps when nobody uses it, so a first visit
 * can take most of a minute: after a few seconds the screen says so.
 */
function Opening() {
  const t = useT();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className={`mx-auto min-h-dvh max-w-[430px] bg-paper px-5 ${TOP_SPACE}`}>
      <NameBar />
      <Loading shape="start" />
      {slow && <p className="mt-6 text-[15px] leading-relaxed text-ink-soft">{t("BUJU is waking up. The first visit can take up to a minute.")}</p>}
    </div>
  );
}

function Splash({ text }: { text: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[430px] items-center justify-center bg-paper px-8 text-center text-ink-soft">
      {text}
    </div>
  );
}
