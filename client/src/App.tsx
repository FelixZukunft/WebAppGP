// Decides which screen to show:
//   nobody signed in        -> sign-in
//   profile not finished    -> profile (nothing else, because the matching needs it)
//   otherwise               -> the app with its bottom navigation
import { Navigate, Route, Routes, useLocation } from "react-router";
import { ApiError, useMe } from "./api";
import { useT } from "./i18n";
import { Admin } from "./pages/Admin";
import { Shell } from "./components/Shell";
import { GroupChat } from "./pages/GroupChat";
import { Groups } from "./pages/Groups";
import { MatchRooms, MatchStart } from "./pages/Match";
import { Profile } from "./pages/Profile";
import { SignIn } from "./pages/SignIn";
import { Waiting } from "./pages/Waiting";

export function App() {
  const me = useMe();
  const { pathname } = useLocation();
  const t = useT();

  if (me.isPending) return <Splash text={t("Loading…")} />;
  if (me.isError) {
    const suspended = me.error instanceof ApiError && me.error.code === "account_suspended";
    return <Splash text={suspended ? t(me.error.message) : t("BUJIU cannot reach its server right now. Try again in a moment.")} />;
  }
  if (!me.data) return <SignIn />;

  // the admin page is wider than the phone column and has no bottom navigation
  if (pathname.startsWith("/admin") && me.data.isAdmin) return <Admin me={me.data} />;

  if (!me.data.profileComplete) {
    return (
      <Shell showNav={false}>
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

function Splash({ text }: { text: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[430px] items-center justify-center bg-paper px-8 text-center text-ink-soft">
      {text}
    </div>
  );
}
