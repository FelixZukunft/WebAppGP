// Decides which screen to show:
//   nobody signed in        -> sign-in
//   profile not finished    -> profile (nothing else, because the matching needs it)
//   otherwise               -> the app with its bottom navigation
import { Navigate, Route, Routes } from "react-router";
import { useMe } from "./api";
import { Shell } from "./components/Shell";
import { Groups } from "./pages/Groups";
import { MatchRooms, MatchStart } from "./pages/Match";
import { Profile } from "./pages/Profile";
import { SignIn } from "./pages/SignIn";
import { Waiting } from "./pages/Waiting";

export function App() {
  const me = useMe();

  if (me.isPending) return <Splash text="Loading…" />;
  if (me.isError) return <Splash text="BUJIU cannot reach its server right now. Try again in a moment." />;
  if (!me.data) return <SignIn />;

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
