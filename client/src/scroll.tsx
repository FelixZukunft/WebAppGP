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

/** Mounted once inside the router; draws nothing. */
export function ScrollKeeper() {
  const { key } = useLocation();
  const type = useNavigationType();

  // the browser's own putting-back comes too early here: the screen's data is still on its way
  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  }, []);

  // keep the place of the entry shown
  useEffect(() => {
    const onScroll = () => {
      if (!quiet) keep(key, Math.round(window.scrollY));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [key]);

  // on a change of the address
  useLayoutEffect(() => {
    if (type !== "POP") {
      window.scrollTo(0, 0);
      return;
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
        // let the scroll event of this last step pass before scrolls count as the student's again
        frame = requestAnimationFrame(() => {
          quiet = false;
        });
        over = true;
        return;
      }
      frame = requestAnimationFrame(step);
    };
    quiet = true;
    step();
    // the student's own hand ends a putting-back
    window.addEventListener("wheel", end, { passive: true, once: true });
    window.addEventListener("touchstart", end, { passive: true, once: true });
    return () => {
      end();
      window.removeEventListener("wheel", end);
      window.removeEventListener("touchstart", end);
    };
  }, [key, type]);

  return null;
}
