// BUJU on the home screen of a phone, so it opens like an app (full screen, its own icon).
//
// On the first visit from a phone's browser BUJU shows how to put it there (pages/HomeScreen.tsx):
//   iPhone   Safari has no button a page can press, so the page shows the steps (Share, Add to Home Screen)
//   Android  Chrome hands the page a "beforeinstallprompt" event once BUJU can be installed (manifest, icons);
//            a button then opens Chrome's own dialog. Without the event the page shows the steps of Chrome's menu.
// A computer, or BUJU already opened from the home screen, never sees the page.
import { useSyncExternalStore } from "react";

const SEEN_KEY = "buju_home_screen";

export type Phone = "iphone" | "android";

export function phone(): Phone | null {
  const agent = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(agent)) return "iphone";
  if (/Android/.test(agent)) return "android";
  return null;
}

/** True when BUJU runs from the home screen (its own window) and not inside the browser. */
export function fromHomeScreen(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function seen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "seen";
  } catch {
    return false; // storage refused: the page shows once per visit, which is still fine
  }
}

export function markSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, "seen");
  } catch {
    // nothing to keep; "Continue in the browser" still leads on for this visit
  }
}

export function wantsHomeScreenPage(): boolean {
  return phone() !== null && !fromHomeScreen() && !seen();
}

// ---------- Chrome's own "add" (Android) ----------

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let offer: InstallEvent | null = null;
let added = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

// Listened for from the start: Chrome may send the event before React has drawn the page.
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault(); // Chrome's own small banner stays away; the page's button opens the dialog
  offer = event as InstallEvent;
  tell();
});
window.addEventListener("appinstalled", () => {
  added = true;
  offer = null;
  tell();
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether Chrome offers its own dialog right now, and whether BUJU was just added. */
export function useInstallOffer(): { canAdd: boolean; added: boolean } {
  const canAdd = useSyncExternalStore(subscribe, () => offer !== null);
  const done = useSyncExternalStore(subscribe, () => added);
  return { canAdd, added: done };
}

/** Opens Chrome's dialog; true when the student said yes. */
export async function addToHomeScreen(): Promise<boolean> {
  const event = offer;
  if (!event) return false;
  offer = null; // Chrome allows one prompt() per event
  await event.prompt();
  const { outcome } = await event.userChoice;
  added = outcome === "accepted";
  tell();
  return added;
}
