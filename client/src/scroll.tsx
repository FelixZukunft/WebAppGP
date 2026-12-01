// A page reached by a link opens at its top, and a page comes back where the student left it.
// Measured on 1 Dec 2026: the groups page, opened from a profile that was scrolled to 600px, stood at 380px. The app
// is one document, so a link changes the screen and leaves the scroll where the screen before it was.
//
// Every entry in the browser's history has a key (React Router keeps it in the entry's state, so it survives a
// reload). The place of the entry shown is kept as the student scrolls. On a change of the address:
//   a new entry (a link, the navigation)   the page opens at its top
//   an entry from before (back, forward)   its place is put back, once the page is tall enough to hold it
import { useEffect, useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router";

const STORE = "buju_scroll";
/** How many entries' places are kept. */
const MOST = 60;
/** How long a page may take to grow tall enough, in ms; after that it stands as near as it gets. */
const PATIENCE = 3000;

/** While a place is being put back, a scroll is no news about where the student is. */
let quiet = false;

function read(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) ?? "{}") as Record<string, number>;
  } catch {
    return {}; // a private window may refuse storage; then every page opens at its top
  }
}

function keep(key: string, place: number): void {
  try {
    const places = read();
    delete places[key];
    places[key] = place; // the newest last, so the oldest go first
    const keys = Object.keys(places);
    for (const old of keys.slice(0, Math.max(0, keys.length - MOST))) delete places[old];
    sessionStorage.setItem(STORE, JSON.stringify(places));
  } catch {
    // see read()
  }
}

/** The key of the history entry shown; a scroll is written down under it. */
let shown = "";

/**
 * After the page has moved by the app's doing: let that scroll's event pass, then scrolls are the student's again.
 * Where the page stands at that moment is written down, so a scroll made in between is not lost.
 */
function listenAgain(): number {
  return requestAnimationFrame(() => requestAnimationFrame(() => {
    quiet = false;
    if (shown) keep(shown, Math.round(window.scrollY));
  }));
}

/** Mounted once inside the router; draws nothing. */
export function ScrollKeeper() {
  const { key } = useLocation();
  const type = useNavigationType();

  // One listener for as long as the app is open. It writes under `shown`, which changes in the same moment the
  // page does (below). A listener tied to the address by an effect of its own would still hold the old page's key
  // when the new page jumps to its top, and would write that 0 down as the old page's place.
  useEffect(() => {
    // the browser's own putting-back comes too early here: the screen's data is still on its way
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    const onScroll = () => {
      if (!quiet && shown) keep(shown, Math.round(window.scrollY));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // on a change of the address, before the browser paints the new page
  useLayoutEffect(() => {
    quiet = true;
    shown = key;
    if (type !== "POP") {
      window.scrollTo(0, 0);
      const frame = listenAgain();
      return () => cancelAnimationFrame(frame);
    }
    const target = read()[key] ?? 0;
    const since = performance.now();
    let frame = 0;
    let over = false;
    const end = () => {
      over = true;
      quiet = false;
      cancelAnimationFrame(frame);
    };
    const step = () => {
      if (over) return;
      const most = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo(0, Math.min(target, Math.max(0, most)));
      if (most >= target || performance.now() - since > PATIENCE) {
        over = true;
        frame = listenAgain();
        return;
      }
      frame = requestAnimationFrame(step);
    };
    step();
    // the student's own hand ends a putting-back
    window.addEventListener("wheel", end, { passive: true, once: true });
    window.addEventListener("touchstart", end, { passive: true, once: true });
    return () => {
      over = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", end);
      window.removeEventListener("touchstart", end);
    };
  }, [key, type]);

  return null;
}
