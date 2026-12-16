// Browser check of the main flow, the way a student uses BUJU on a phone:
// sign in with a code -> fill in the profile -> pick a room -> wait -> (matching runs) -> see the group.
//
//   npm run check:browser
//
// It builds nothing fake: a real server on its own port, a real (throwaway) PostgreSQL database,
// a real headless Chrome. The screenshots land in docs/screenshots/.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { config } from "dotenv";
import pg from "pg";
import { nextMatching } from "@buju/shared";
import { Browser } from "./cdp";
import { HELD, MEASURE, table, type Row, type Seen } from "./design";

const ROOT = new URL("..", import.meta.url).pathname;

// The screens say "tonight" before 20:00 (Taipei), "tomorrow" after it, and the name of the day between
// midnight and 05:00; the run follows the clock.
const NEXT = nextMatching();
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WHEN = NEXT.when === "weekday" ? `on ${DAYS[NEXT.weekday]}` : NEXT.when;
const JOIN = `Join the matching ${WHEN}`;
const FINDING = `We'll find your group ${WHEN}`;
const ALREADY_IN = `You are already in the matching ${WHEN} for this room`;
const SERVER_DIR = `${ROOT}server`;
const SHOTS = `${ROOT}docs/screenshots`;
const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_NAME = "buju_browser_check";

config({ path: `${ROOT}.env`, quiet: true });
const mainDatabase = new URL(process.env.DATABASE_URL!);
const checkDatabase = new URL(mainDatabase);
checkDatabase.pathname = `/${DB_NAME}`;
const serverEnv = {
  ...process.env,
  PORT: String(PORT),
  DATABASE_URL: checkDatabase.href,
  SIGN_IN_LIMIT: "1000",
  NODE_ENV: "development",
  // never send real mail to the test accounts, even when .env has SMTP settings: the codes are read from the log
  SMTP_HOST: "",
  MAIL_WEBHOOK_URL: "",
  LOGIN_CODE_COOLDOWN_SECONDS: "0",
  ADMIN_STUDENT_IDS: "t00000001", // the student the browser plays is also on the team, to check the admin page
};

// ---------- the throwaway database and server ----------

async function sql(statement: string): Promise<void> {
  const admin = new URL(mainDatabase);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.href });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

/** Runs one statement inside the throwaway database. Only the three-evenings step uses it: time cannot be waited for. */
async function sqlInCheckDatabase(statement: string): Promise<void> {
  const client = new pg.Client({ connectionString: checkDatabase.href });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

let serverLog = "";
let server: ChildProcess | undefined;

async function startServer(): Promise<void> {
  await sql(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`);
  await sql(`CREATE DATABASE ${DB_NAME}`);
  execFileSync("npx", ["prisma", "migrate", "deploy"], { cwd: SERVER_DIR, env: serverEnv, stdio: "pipe" });
  execFileSync("npx", ["tsx", "prisma/seed.ts"], { cwd: SERVER_DIR, env: serverEnv, stdio: "pipe" });

  server = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: SERVER_DIR, env: serverEnv });
  server.stdout!.on("data", (chunk) => (serverLog += chunk));
  server.stderr!.on("data", (chunk) => (serverLog += chunk));
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(`the server stopped early (is port ${PORT} taken?)\n${serverLog}`);
    const up = await fetch(`${BASE}/api/me`).then((r) => r.status === 401, () => false);
    if (up) return;
    await sleep(100);
  }
  throw new Error(`the server did not start\n${serverLog}`);
}

/** Without SMTP settings the server prints each login code in its log. This reads the newest one for an address. */
async function loginCodeFor(studentId: string): Promise<string> {
  const pattern = new RegExp(`login code for ${studentId}@ntu\\.edu\\.tw: (\\d{6})`, "g");
  for (let i = 0; i < 50; i++) {
    const found = [...serverLog.matchAll(pattern)].at(-1);
    if (found) return found[1]!;
    await sleep(100);
  }
  throw new Error(`no login code for ${studentId} in the server log`);
}

// ---------- other students, so there is someone to be matched with ----------
// They sign up through the same API as everyone else; nothing is written into the database directly.

type TestStudent = {
  studentId: string;
  displayName: string;
  studentType: "local" | "international";
  native: string[];
  learning: [code: string, level: "beginner" | "intermediate" | "advanced"][];
  interests: string[];
  homeCountry?: string;
};

const OTHER_STUDENTS: TestStudent[] = [
  { studentId: "b00000001", displayName: "Mei", studentType: "local", native: ["zh"], learning: [["en", "intermediate"], ["de", "beginner"]], interests: ["Food & night markets", "Music"] },
  { studentId: "b00000002", displayName: "Yu-Ting", studentType: "local", native: ["zh", "nan"], learning: [["en", "advanced"]], interests: ["Hiking", "Photography"] },
  { studentId: "r00000003", displayName: "Wei", studentType: "local", native: ["zh"], learning: [["ja", "beginner"]], interests: ["Games", "Movies & series"] },
  { studentId: "b00000004", displayName: "Hsin-Yi", studentType: "local", native: ["zh"], learning: [["en", "beginner"], ["ko", "beginner"]], interests: ["Coffee & tea", "Art & museums"] },
  { studentId: "t00000002", displayName: "Tom", studentType: "international", native: ["en"], learning: [["zh", "beginner"]], interests: ["Hiking", "Food & night markets"], homeCountry: "Canada" },
  { studentId: "t00000003", displayName: "Sakura", studentType: "international", native: ["ja"], learning: [["zh", "intermediate"]], interests: ["Photography", "Coffee & tea"], homeCountry: "Japan" },
  { studentId: "t00000004", displayName: "Min-jun", studentType: "international", native: ["ko"], learning: [["zh", "beginner"], ["en", "intermediate"]], interests: ["Games", "Music"], homeCountry: "South Korea" },
  { studentId: "t00000005", displayName: "Léa", studentType: "international", native: ["fr"], learning: [["zh", "beginner"]], interests: ["Art & museums", "Travel"], homeCountry: "France" },
];

type Api = (method: string, path: string, body?: unknown) => Promise<any>;
/** The API clients of the other students, kept so they can write in the chat later. */
const otherApis = new Map<string, Api>();

/** Signs a student up over the API, saves the profile and puts them into the queue of a room. */
async function signUpOverApi(student: TestStudent, roomName: string | null): Promise<void> {
  let cookie = "";
  async function api(method: string, path: string, body?: unknown): Promise<any> {
    const response = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0]!;
    const json = response.status === 204 ? null : await response.json();
    if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${JSON.stringify(json)}`);
    return json?.data;
  }

  await api("POST", "/login-codes", { studentId: student.studentId });
  await api("POST", "/session", { studentId: student.studentId, code: await loginCodeFor(student.studentId) });
  const options = await api("GET", "/options");
  await api("PUT", "/me/profile", {
    displayName: student.displayName,
    studentType: student.studentType,
    goal: "both",
    languages: [
      ...student.native.map((code) => ({ code, kind: "native", level: "native" })),
      ...student.learning.map(([code, level]) => ({ code, kind: "learning", level })),
    ],
    interestIds: options.interests.filter((i: any) => student.interests.includes(i.nameEn)).map((i: any) => i.id),
    homeCountry: student.homeCountry ?? "",
    showHomeCountry: Boolean(student.homeCountry),
  });
  if (roomName) {
    const room = options.rooms.find((r: any) => r.nameEn === roomName);
    await api("POST", `/rooms/${room.id}/requests`, {});
  }
  otherApis.set(student.studentId, api);
}

// ---------- the checks ----------

const results: string[] = [];
async function check(name: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
    results.push(`ok    ${name}`);
    console.log(`ok    ${name}`);
  } catch (error) {
    console.log(`FAIL  ${name}`);
    throw new Error(`check failed: ${name}\n${error instanceof Error ? error.message : error}`);
  }
}

const ME = "t00000001"; // the student the browser plays: an exchange student from Germany.
// All student IDs in this file are made up (zeros), so that none of them can belong to a real student.
let browser: Browser | undefined;

async function main(): Promise<void> {
  mkdirSync(SHOTS, { recursive: true });
  await startServer();
  for (const student of OTHER_STUDENTS) await signUpOverApi(student, "Night market");

  browser = await Browser.launch();
  const b = browser;
  // every screenshot is also measured against the countable design rules (e2e/design.ts)
  const measured: Row[] = [];
  const shot = async (name: string, fullPage = false) => {
    await b.screenshot(`${SHOTS}/${name}.png`, fullPage);
    measured.push({ screen: name, ...(await b.eval<Seen>(MEASURE)) });
  };
  await b.viewport(390, 844, true); // a phone
  await b.language("en-US"); // so the run does not depend on the language of this machine

  /** The app's own parts that show an emoji, an arrow or a tick as a character (what a student wrote does not count). */
  const glyphs = () =>
    b.eval<string[]>(`[...document.querySelectorAll("main *")].filter((e) => !e.closest(".whitespace-pre-wrap, blockquote, svg") && [...e.childNodes].some((n) => n.nodeType === 3 && /[\u{1F300}-\u{1FAFF}\u{2190}-\u{21FF}\u{2700}-\u{27BF}›‹]/u.test(n.textContent))).map((e) => e.textContent.trim().slice(0, 40))`);
  const noGlyphs = async (where: string) => {
    const found = await glyphs();
    if (found.length > 0) throw new Error(`${where}: a character stands where an icon is drawn elsewhere: ${found.join(" | ")}`);
  };
  /** A button that is off says why (DESIGN.md rule 3); the line goes once the button is on again. */
  const textGone = async (text: string) => {
    for (let i = 0; i < 40; i++) {
      if (!(await b.hasText(text))) return;
      await sleep(100);
    }
    throw new Error(`"${text}" is still on the screen`);
  };

  // The run reports the Mac's browser; these are what the phones of the pilot report.
  const RUN_AGENT = await b.eval<string>("navigator.userAgent");
  const IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1";
  const ANDROID =
    "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36";
  const actAs = (userAgent: string) => b.send("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: "en-US" });
  const forgetHomeScreenPage = () => b.eval(`localStorage.removeItem("buju_home_screen")`);

  await check("on an iPhone the first visit shows how to put BUJU on the home screen; 'Continue in the browser' leads to the sign-in, for good", async () => {
    await actAs(IPHONE);
    await b.goto(`${BASE}/`);
    await forgetHomeScreenPage();
    await b.goto(`${BASE}/`);
    await b.waitForText("Put BUJU on your home screen");
    await b.waitForText("Add to Home Screen");
    if (await b.hasText("top right of Chrome")) throw new Error("an iPhone was shown the steps for Android");
    await noGlyphs("home-screen page");
    await shot("00a-home-screen-iphone");
    await b.click("中文");
    await b.waitForText("把 BUJU 加到主畫面");
    await shot("00b-home-screen-iphone-zh");
    await b.click("English");
    await b.click("Continue in the browser");
    await b.waitForText("Sign in with your NTU student ID");
    await b.goto(`${BASE}/`);
    await b.waitForText("Sign in with your NTU student ID");
    if (await b.hasText("Put BUJU on your home screen")) throw new Error("the page came back after 'Continue in the browser'");
  });

  await check("on Android the page offers Chrome's own 'add' when Chrome has one, and the steps of Chrome's menu otherwise", async () => {
    await forgetHomeScreenPage();
    await actAs(ANDROID);
    await b.goto(`${BASE}/`);
    await b.waitForText("Put BUJU on your home screen");
    await b.waitForText("top right of Chrome");
    if (await b.hasText("in Safari")) throw new Error("an Android phone was shown the steps for an iPhone");
    await noGlyphs("home-screen page on Android");
    await shot("00c-home-screen-android");
    // Chrome hands the page this event once BUJU can be installed; prompt() opens Chrome's own dialog
    await b.eval(`(() => { const e = new Event("beforeinstallprompt"); e.prompt = () => { window.__asked = true; return Promise.resolve(); };
      e.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" }); window.dispatchEvent(e); return true; })()`);
    await b.click("Add BUJU to your home screen");
    await b.waitForText("BUJU is on your home screen now");
    if (!(await b.eval<boolean>("window.__asked === true"))) throw new Error("the button did not open Chrome's own dialog");
    await shot("00d-home-screen-android-added");
  });

  await check("a computer, and BUJU opened from the home screen, go straight to the sign-in", async () => {
    await forgetHomeScreenPage();
    await actAs(RUN_AGENT);
    await b.goto(`${BASE}/`);
    await b.waitForText("Sign in with your NTU student ID");
    if (await b.hasText("Put BUJU on your home screen")) throw new Error("a computer was asked to add BUJU to a home screen");
    // an iPhone tells a page that runs from the home screen with navigator.standalone
    await actAs(IPHONE);
    const { identifier } = await b.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `Object.defineProperty(navigator, "standalone", { get: () => true })`,
    });
    await b.goto(`${BASE}/`);
    await b.waitForText("Sign in with your NTU student ID");
    const shown = await b.hasText("Put BUJU on your home screen");
    await b.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    await actAs(RUN_AGENT);
    await forgetHomeScreenPage();
    if (shown) throw new Error("BUJU opened from the home screen asked to be put on the home screen");
  });

  await check("BUJU can sit on a home screen: a manifest with its name, its own window and icons of 192 and 512 pixels, and an icon for the iPhone", async () => {
    await b.goto(`${BASE}/`);
    const found = await b.eval<string>(`(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      if (!link) return "no manifest named in the page";
      const m = await (await fetch(link.href)).json();
      if (m.display !== "standalone") return "display is " + m.display;
      if (m.short_name !== "BUJU") return "short_name is " + m.short_name;
      const size = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth + "x" + i.naturalHeight); i.onerror = () => ok("missing"); i.src = src; });
      for (const want of ["192x192", "512x512"]) {
        const icon = m.icons.find((i) => i.sizes === want);
        if (!icon) return "no icon of " + want;
        const got = await size(new URL(icon.src, link.href).href);
        if (got !== want) return icon.src + " is " + got;
      }
      const apple = document.querySelector('link[rel="apple-touch-icon"]');
      if (!apple) return "no icon for the iPhone";
      const got = await size(apple.href);
      return got === "180x180" ? "ok" : "the iPhone's icon is " + got;
    })()`);
    if (found !== "ok") throw new Error(found);
  });

  await check("the sign-in screen loads", async () => {
    await b.goto(`${BASE}/`);
    await b.waitForText("Sign in with your NTU student ID");
    await shot("01-sign-in");
  });

  await check("something that is not a student ID is refused before anything is sent", async () => {
    await b.type('input[name="studentId"]', "hello@gmail.com");
    await b.click("Send my code");
    await b.waitForText("A student ID looks like b12345678");
    if (/login code for hello/.test(serverLog)) throw new Error("a code was sent anyway");
  });

  await check("a student ID gets a code, sent to the NTU address", async () => {
    await b.type('input[name="studentId"]', ME.toUpperCase()); // capitals are accepted
    await b.click("Send my code");
    await b.waitForText(`We sent it to ${ME}@ntu.edu.tw`);
  });

  const code = await loginCodeFor(ME);

  await check("Sign in is off until all 6 digits are typed, and says so", async () => {
    await b.waitForText("Type all 6 digits of the code first");
    await shot("01b-code-not-typed");
    await b.click("中文");
    await b.waitForText("請先輸入完整的 6 位數驗證碼");
    await shot("01c-code-not-typed-zh");
    await b.click("English");
    await b.waitForText("Type all 6 digits of the code first");
    await b.type('input[name="code"]', "123");
    await b.waitForText("Type all 6 digits of the code first");
    await b.type('input[name="code"]', "123456");
    await textGone("Type all 6 digits of the code first");
  });

  await check("a wrong code is refused and says how many tries are left", async () => {
    await b.type('input[name="code"]', code === "000000" ? "111111" : "000000");
    await b.click("Sign in");
    await b.waitForText("That code is not right. 4 tries left.");
    await shot("02-wrong-code");
  });

  await check("the right code signs in and leads to the empty profile", async () => {
    await b.type('input[name="code"]', code);
    await b.click("Sign in");
    await b.waitForText("Tell us a bit about you");
  });

  await check("an empty profile is not saved, and every missing field is named", async () => {
    await b.click("Save and find a group");
    await b.waitForText("Choose a display name with at least 2 characters");
    await b.waitForText("Say whether you are a local or an international student");
    await b.waitForText("Add at least one native language");
    await b.waitForText("Pick at least one interest");
    await shot("03-profile-errors", true);
  });

  await check("the profile can be filled in by tapping", async () => {
    await b.type('input[name="displayName"]', "Jonas");
    await b.click("International student", "I am a");
    await b.click("Both", "I am here for");
    await b.click("German", "I speak (native)");
    await b.click("Mandarin", "I am learning");
    await b.click("Everyday conversation", "What I want from Mandarin");
    await b.click("Travel", "What I want from Mandarin");
    await b.click("More languages", "I am learning");
    await b.click("Cantonese", "I am learning");
    await b.click("Other…", "I am learning");
    await b.waitForText("Type a language first");
    await shot("03b-other-language", true);
    await b.click("中文");
    await b.waitForText("請先輸入語言");
    await shot("03c-other-language-zh", true);
    await b.click("English");
    await b.waitForText("Type a language first");
    await b.type('input[name="otherLanguage-learning"]', "Amis");
    await textGone("Type a language first");
    await b.click("Add", "I am learning");
    await b.waitForText("What I want from Amis");
    await b.eval(`(() => { const el = document.querySelector('select[name="level-zh"]');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(el, "elementary");
      el.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await b.click("Hiking", "I like");
    await b.click("Food & night markets", "I like");
    await b.type('input[name="realName"]', "Jonas Weber");
    await b.type('input[name="homeCountry"]', "Germany");
    await b.eval(`document.querySelector('[aria-label="Show my home country to my group"]').click()`);
    await b.waitForText("Shown to my group");
    await shot("04-profile", true);
  });

  await check("saving the profile opens the first filter screen", async () => {
    await b.click("Save and find a group");
    await b.waitForText("what are you looking for?");
    await b.waitForText("Hi Jonas");
    await shot("05-filter-kind");
  });

  await check("the second filter screen shows the rooms from the database", async () => {
    await b.click("Meet friends");
    await b.waitForText("What are you up for?");
    for (const room of ["Night market", "Beach", "Campus", "Café"]) await b.waitForText(room);
    await shot("06-filter-rooms");
  });

  await check("a tap on a room opens the sheet to join the next matching", async () => {
    await b.click("Night market");
    await b.waitForText(JOIN);
    await shot("07-join-sheet");
  });

  await check("a friend who has no account is refused", async () => {
    await b.type('input[name="friendStudentId"]', "b99999999");
    await b.click(JOIN);
    await b.waitForText("Your friend has to sign in to BUJU once");
  });

  await check("joining leads to 'matching in progress'", async () => {
    await b.type('input[name="friendStudentId"]', "");
    await b.eval(`(() => { const el = document.querySelector('input[name="friendStudentId"]'); el.focus(); el.select(); document.execCommand("delete"); })()`);
    await b.click(JOIN);
    await b.waitForText(FINDING);
    await b.waitForText("On your own");
  });

  await check("a second room can be joined with a friend's student ID, which does not count before the friend agrees", async () => {
    await b.click("Join another room");
    await b.click("Meet friends");
    await b.click("Café");
    await b.waitForText("Your friend sees an invitation with your name and student ID");
    await b.type('input[name="friendStudentId"]', "b00000001");
    await b.click(JOIN);
    await b.waitForText("Waiting for b00000001 to answer your invitation");
    await shot("08-waiting");
  });

  await check("the friend finds the invitation and accepts it; this student's screen says so without a reload", async () => {
    const mei = otherApis.get("b00000001")!;
    const invitations = await mei("GET", "/invitations");
    const [invitation] = invitations;
    if (invitations.length !== 1 || invitation.from.displayName !== "Jonas" || invitation.from.studentId !== ME || invitation.room.nameEn !== "Café") {
      throw new Error(`Mei's invitations: ${JSON.stringify(invitations)}`);
    }
    await mei("POST", `/invitations/${invitation.id}/accept`);
    await b.waitForText("Together with b00000001"); // no b.goto: the news arrives live
    if (await b.hasText("Waiting for b00000001")) throw new Error("still shown as not answered");
  });

  const roomNamed = async (api: Api, nameEn: string) => (await api("GET", "/rooms")).find((room: any) => room.nameEn === nameEn);
  /**
   * Waits until the live connection of the page stands: the handshake of Socket.IO is two finished calls that
   * carry the connection's id. When the connection opens, the page loads the invitations once more by itself;
   * the short wait lets that pass, so what shows up afterwards can only have come over the live connection.
   */
  const liveConnectionOpen = async () => {
    for (let i = 0; i < 100; i++) {
      const calls = await b.eval<number>(`performance.getEntriesByType("resource").filter((entry) => entry.name.includes("/socket.io/") && entry.name.includes("sid=")).length`);
      if (calls >= 2) return sleep(300);
      await sleep(50);
    }
    const loaded = await b.eval<string[]>(`performance.getEntriesByType("resource").map((entry) => entry.name.replace(location.origin, "")).filter((name) => !name.startsWith("/assets"))`);
    throw new Error(`the live connection of the page did not open. It loaded: ${loaded.join(" ")}`);
  };

  await check("an invitation from another student shows up on the start page without a reload, in English and in Chinese; 'No thanks' takes it away and the other student is told", async () => {
    const tom = otherApis.get("t00000002")!;
    await b.goto(`${BASE}/`);
    await b.waitForText("what are you looking for?");
    await liveConnectionOpen();
    if (await b.hasText("invites you")) throw new Error("an invitation is shown before anyone invited");
    const request = await tom("POST", `/rooms/${(await roomNamed(tom, "Beach")).id}/requests`, { friendStudentId: ME });
    await b.waitForText("Tom invites you to Beach"); // live
    await b.waitForText("Student ID t00000002");
    await noGlyphs("the start page with the line about the matching");
    await shot("08a-invitation");

    await b.eval(`localStorage.setItem("bujiu_lang", "zh")`);
    await b.goto(`${BASE}/`);
    await b.waitForText("Tom 邀請你加入「海邊」");
    await shot("08b-invitation-zh");
    await b.eval(`localStorage.removeItem("bujiu_lang")`);
    await b.goto(`${BASE}/`);
    await b.waitForText("Tom invites you to Beach");

    await b.click("No thanks");
    await b.waitForText("You said no to Tom");
    if (await b.hasText("Tom invites you to Beach")) throw new Error("the invitation is still shown after the no");
    await b.waitForText("Block Tom"); // offered, not tapped: a block would keep Tom out of Jonas's group later in this run
    await shot("08c-invitation-declined");
    const tomsRequest = (await roomNamed(tom, "Beach")).myRequest;
    if (!tomsRequest.friendDeclined || tomsRequest.friendConfirmed) throw new Error(`Tom's request after the no: ${JSON.stringify(tomsRequest)}`);
    await b.click("Done");
    if (await b.hasText("You said no to Tom")) throw new Error("the note about the no stays after Done");

    await tom("DELETE", `/requests/${request.id}`); // Tom steps out again, so the rooms are as before this step
  });

  await check("on the groups page a tap on 'Join with …' puts this student into the room together with the friend", async () => {
    const yuTing = otherApis.get("b00000002")!;
    await b.goto(`${BASE}/groups`);
    await b.waitForText("No group yet");
    await liveConnectionOpen();
    const request = await yuTing("POST", `/rooms/${(await roomNamed(yuTing, "Campus")).id}/requests`, { friendStudentId: ME });
    await b.waitForText("Yu-Ting invites you to Campus"); // live
    await shot("08d-invitation-on-the-groups-page");
    await b.click("Join with Yu-Ting");
    await b.waitForText(FINDING);
    await b.waitForText("Together with b00000002");
    await shot("08e-invitation-accepted");
    const hers = (await roomNamed(yuTing, "Campus")).myRequest;
    if (!hers.friendConfirmed) throw new Error(`Yu-Ting's request after the yes: ${JSON.stringify(hers)}`);

    // both step out again, so the rooms are as before this step
    const status = await b.eval<number>(`fetch("/api/rooms").then((r) => r.json()).then(({ data }) =>
      fetch("/api/requests/" + data.find((room) => room.nameEn === "Campus").myRequest.id, { method: "DELETE" })).then((r) => r.status)`);
    if (status !== 204) throw new Error(`stepping out of Campus answered ${status}`);
    await yuTing("DELETE", `/requests/${request.id}`);
    await b.goto(`${BASE}/waiting`);
    await b.waitForText("Together with b00000001");
    if (await b.hasText("Campus")) throw new Error("Campus is still listed after stepping out");
  });

  await check("a room the student already waits in is marked, and joining twice is not offered", async () => {
    await b.goto(`${BASE}/match/interest`);
    await b.waitForText("waiting");
    await shot("09-rooms-waiting");
    await b.click("Night market");
    await b.waitForText(ALREADY_IN);
    if (await b.hasText(JOIN)) throw new Error("the join button is still offered");
  });

  await check("the language rooms are listed on their own screen", async () => {
    await b.goto(`${BASE}/match/language`);
    await b.waitForText("Which languages?");
    const rooms = ["English", "Japanese", "Korean", "Spanish", "French", "Italian", "German"].map((l) => `Mandarin–${l}`);
    for (const room of rooms) await b.waitForText(room);
    await shot("13-language-rooms", true);
  });

  await check("before the matching ran, there is no group", async () => {
    await b.goto(`${BASE}/groups`);
    await b.waitForText("No group yet");
  });

  let matchingOutput = "";
  await check("the matching forms mixed groups from the nine students waiting for the night market", async () => {
    matchingOutput = execFileSync("npx", ["tsx", "src/matching/cli.ts"], { cwd: SERVER_DIR, env: serverEnv, encoding: "utf8" });
    writeFileSync(`${SHOTS}/matching-run.txt`, matchingOutput);
    if (!/Night market.*\b9\b.*\b2\b.*\b9\b.*\b0\b/.test(matchingOutput)) throw new Error(`unexpected result:\n${matchingOutput}`);
  });

  await check("every student in a new group is told by email, with a link to the groups page", async () => {
    // no mail server in this run: the mails are printed, like the login codes
    const mails = matchingOutput.match(/group-ready mail for [a-z]\d{8}@ntu\.edu\.tw: Night market, \d students, http\S+\/groups/g) ?? [];
    if (mails.length !== 9) throw new Error(`${mails.length} group-ready mails instead of 9:\n${matchingOutput}`);
    if (!mails.some((mail) => mail.includes(`${ME}@ntu.edu.tw`))) throw new Error("no mail for the student in the browser");
  });

  await check("the group page shows the group, with public profile fields only", async () => {
    await b.goto(`${BASE}/groups`);
    await b.waitForText("Your groups");
    await b.waitForText("Night market");
    await b.waitForText("you");
    if (await b.hasText("@ntu.edu.tw")) throw new Error("an email address is visible");
    if (await b.hasText("Jonas Weber")) throw new Error("the real name is visible although it is switched off");
    await b.waitForText("Germany"); // the home country was switched on
    await b.waitForText("Mandarin (elementary A2) for everyday conversation, travel");
    await b.waitForText("Amis (beginner A1)");
    const way = await b.eval<{ chat: number; firstMember: number; screen: number }>(`(() => { const link = [...document.querySelectorAll("a")].find((a) => a.textContent.includes("Open group chat")); return { chat: link.getBoundingClientRect().bottom + scrollY, firstMember: link.closest("article").querySelector("li").getBoundingClientRect().top + scrollY, screen: innerHeight }; })()`);
    if (way.chat > way.firstMember || way.chat > way.screen) throw new Error(`"Open group chat" ends at ${Math.round(way.chat)} px, the first member starts at ${Math.round(way.firstMember)} px, the screen is ${way.screen} px high`);
    await shot("10-groups", true);
  });

  /** Waits until a chat bubble shows the text (the box being typed in also holds it, so the page text is not enough). */
  async function waitForBubble(text: string): Promise<void> {
    for (let i = 0; i < 80; i++) {
      const found = await b.eval<boolean>(
        `[...document.querySelectorAll("ol li")].some((li) => li.textContent.includes(${JSON.stringify(text)}))`,
      );
      if (found) return;
      await sleep(120);
    }
    throw new Error(`no chat bubble with "${text}"`);
  }

  await check("the group chat opens empty, with a hello note", async () => {
    await b.click("Open group chat");
    await b.waitForText("Say hi to your group");
    if (!(await b.eval<boolean>(`!!document.querySelector("#chat-text")`))) throw new Error("no box to write in");
    if (await b.hasText("Profile")) throw new Error("the bottom navigation covers the chat");
    // the button to send is off while the box is empty, and says why
    const send = await b.eval<{ off: boolean; why: string }>(`(() => { const button = document.querySelector('form button[type="submit"]'); return { off: button.disabled, why: button.title }; })()`);
    if (!send.off || send.why !== "Write a message first") throw new Error(`Send with an empty box: off ${send.off}, reason "${send.why}"`);
    // the calendar on "Plan a meetup" is drawn like the other icons, not an emoji
    const plan = await b.eval<{ emoji: boolean; drawn: boolean }>(`(() => { const button = [...document.querySelectorAll("button")].find((el) => el.textContent.includes("Plan a meetup")); return { emoji: /\u{1F4C5}/u.test(button.textContent), drawn: !!button.querySelector("svg") }; })()`);
    if (plan.emoji || !plan.drawn) throw new Error(`the calendar of "Plan a meetup": emoji ${plan.emoji}, drawn ${plan.drawn}`);
  });

  await check("a message is sent and shown", async () => {
    await b.type("#chat-text", "Hi! I'm Jonas from Germany. Shilin on Friday?");
    await b.click("Send");
    await waitForBubble("Hi! I'm Jonas from Germany. Shilin on Friday?");
    if (await b.hasText("Say hi to your group")) throw new Error("the hello note is still there");
  });

  await check("the word filter hides an offensive word and says so", async () => {
    await b.type("#chat-text", "this shit is great");
    await b.click("Send");
    await waitForBubble("this ＊＊＊＊ is great");
    await b.waitForText("some words were hidden");
  });

  await check("a message from another member arrives live, without reloading", async () => {
    let sender: Api | undefined;
    let groupId = 0;
    for (const api of otherApis.values()) {
      const groups = await api("GET", "/groups");
      const mine = groups.find((g: any) => g.members.some((m: any) => m.displayName === "Jonas"));
      if (mine) {
        sender = api;
        groupId = mine.id;
        break;
      }
    }
    if (!sender) throw new Error("nobody else is in Jonas's group");
    await sender("POST", `/groups/${groupId}/messages`, { text: "Friday works! 週五見 🙌" });
    await waitForBubble("Friday works! 週五見 🙌");
    await shot("14-group-chat");
  });

  /**
   * For a rounded part in the lower left corner of the rounded box around it: the gap at the side, the gap below,
   * and the gap round the corner (along the diagonal). The three are equal only when the part's radius is the box's
   * radius minus the inset. `part` and `box` are expressions that give the two elements.
   */
  const cornerGaps = (part: string, box: string) =>
    b.eval<{ side: number; below: number; corner: number }>(`(() => {
      const inner = ${part}, outer = ${box};
      const a = inner.getBoundingClientRect(), o = outer.getBoundingClientRect();
      const r = parseFloat(getComputedStyle(inner).borderBottomLeftRadius), R = parseFloat(getComputedStyle(outer).borderBottomLeftRadius);
      const side = a.left - o.left, below = o.bottom - a.bottom, p = (side + below) / 2;
      return { side, below, corner: (p + r) * Math.SQRT2 - r - R * (Math.SQRT2 - 1) };
    })()`);
  const evenGaps = (what: string, gaps: { side: number; below: number; corner: number }) => {
    if (Math.abs(gaps.side - gaps.below) > 1.5 || Math.abs(gaps.corner - gaps.side) >= 1) {
      throw new Error(`${what}: ${gaps.side.toFixed(1)} px at the side, ${gaps.below.toFixed(1)} px below, ${gaps.corner.toFixed(1)} px round the corner`);
    }
  };
  /** How many pixels the example in a field is wider than the room inside the field (0 or less: it fits). */
  const hintOverflow = (field: string) =>
    b.eval<number>(`(() => {
      const input = ${field};
      const style = getComputedStyle(input);
      const pen = document.createElement("canvas").getContext("2d");
      pen.font = style.font;
      return pen.measureText(input.placeholder).width - (input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
    })()`);
  /** The words of the label that stands above a field and stays when the student types. */
  const labelOf = (field: string) =>
    b.eval<string>(`(() => { const label = ${field}.closest("label"); const words = label && [...label.children].find((el) => el.tagName === "SPAN"); return words && words.getBoundingClientRect().height > 4 ? words.textContent.trim() : ""; })()`);

  await check("in the meetup form every field has a label that stays, the example for the place fits, and the fields of an option are of one kind and sit evenly in its box", async () => {
    const chat = await b.eval<string>("location.href");
    await b.click("Plan a meetup");
    await b.waitForText("Suggest one or more times and places");
    const labels = [await labelOf(`document.querySelector('[name="day0"]')`), await labelOf(`document.querySelector('[name="time0"]')`), await labelOf(`document.querySelector('[name="place0"]')`)];
    if (labels.join(" | ") !== "Day | Time | Where?") throw new Error(`the labels above day, time and place read: ${labels.join(" | ")}`);
    const missing = await hintOverflow(`document.querySelector('[name="place0"]')`);
    if (missing > 0) throw new Error(`the example in the place field is cut off, ${Math.round(missing)} px do not fit`);
    // an option has a box of its own, which tells the options apart; its day, time and place share one corner, one
    // fill and one size of letters, and the gap to the box is the same at the sides and round the corner
    const looks = await b.eval<string[]>(`["day0", "time0", "place0"].map((name) => { const style = getComputedStyle(document.querySelector('[name="' + name + '"]')); return [style.borderTopLeftRadius, style.backgroundColor, style.fontSize, style.height].join(" "); })`);
    if (new Set(looks).size !== 1) throw new Error(`day, time and place do not share one corner, fill, letter size and height: ${looks.join(" | ")}`);
    const box = await b.eval<number>(`parseFloat(getComputedStyle(document.querySelector('[name="place0"]').closest("fieldset")).borderTopWidth)`);
    if (box < 1) throw new Error("an option has no box of its own");
    evenGaps("the place field in its option box", await cornerGaps(`document.querySelector('[name="place0"]')`, `document.querySelector('[name="place0"]').closest("fieldset")`));
    // the arrow of a list is drawn by BUJU and has room to the right (the browser's own sits about 4 px from the border)
    for (const name of ["day0", "time0"]) {
      const arrow = await b.eval<{ own: string; room: number | null }>(`(() => { const list = document.querySelector('[name="${name}"]'); const drawn = list.parentElement.querySelector("svg"); return { own: getComputedStyle(list).appearance, room: drawn ? list.getBoundingClientRect().right - drawn.getBoundingClientRect().right : null }; })()`);
      if (arrow.own !== "none" || arrow.room === null || arrow.room < 10) throw new Error(`the arrow of ${name}: the browser's own is ${arrow.own === "none" ? "off" : "still on"}, the drawn one has ${arrow.room === null ? "not been found" : Math.round(arrow.room) + " px to the border"}`);
    }
    // the heading of the box stands clear of the box's rounded corner
    const legend = await b.eval<{ from: number; curve: number }>(`(() => { const set = document.querySelector('[name="place0"]').closest("fieldset"); return { from: set.querySelector("legend").getBoundingClientRect().left - set.getBoundingClientRect().left, curve: parseFloat(getComputedStyle(set).borderTopLeftRadius) }; })()`);
    if (legend.from < legend.curve) throw new Error(`"Option 1" starts ${Math.round(legend.from)} px in, inside the box's ${legend.curve} px corner`);
    await b.goto(chat);
    await b.waitForText("Plan a meetup");
  });

  // what the lists for the day and the time of option 1 offer, and what is picked in them
  const meetupLists = () =>
    b.eval<{ phoneFields: number; days: string[]; times: string[]; day: string; time: string }>(`(() => {
      const day = document.querySelector('select[name="day0"]');
      const time = document.querySelector('select[name="time0"]');
      return {
        phoneFields: document.querySelectorAll('input[type="datetime-local"], input[type="date"], input[type="time"]').length,
        days: day ? [...day.options].map((o) => o.textContent) : [],
        times: time ? [...time.options].map((o) => o.textContent) : [],
        day: day ? day.selectedOptions[0].textContent : "",
        time: time ? time.selectedOptions[0].textContent : "",
      };
    })()`);
  let pickedWhen = ""; // the day and time Jonas picks for option 1, as the group has to see it afterwards

  await check("the day and the time of a meetup are picked from BUJU's own lists, written the same way whatever language the phone is set to", async () => {
    const chat = await b.eval<string>("location.href");
    const openForm = async (button: string, intro: string) => {
      await b.goto(chat);
      await b.click(button);
      await b.waitForText(intro);
    };
    // the day as BUJU writes it in English, worked out here from the parts the en-GB calendar names
    const english = (daysAhead: number) => {
      const now = new Date();
      const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).formatToParts(
        new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead),
      );
      const part = (type: string) => parts.find((p) => p.type === type)!.value;
      return `${part("weekday")} ${part("day")} ${part("month")}`;
    };

    await openForm("Plan a meetup", "Suggest one or more times and places");
    const lists = await meetupLists();
    if (lists.phoneFields > 0) throw new Error("the form still has a date field that the phone draws in its own way");
    if (lists.days.length !== 60) throw new Error(`the list has ${lists.days.length} days, not the 60 the server accepts`);
    for (const [i, day] of lists.days.entries()) {
      if (day !== english(i)) throw new Error(`day ${i} of the list reads "${day}", not "${english(i)}"`);
    }
    if (lists.times.length !== 96 || lists.times[0] !== "00:00" || lists.times[77] !== "19:15" || lists.times[95] !== "23:45") {
      throw new Error(`the times are not every quarter of an hour from 00:00 to 23:45: ${lists.times.length} entries, ${lists.times[0]} to ${lists.times.at(-1)}`);
    }
    if (lists.day !== english(2) || lists.time !== "19:00") throw new Error(`the form suggests "${lists.day}" at "${lists.time}", not "${english(2)}" at "19:00"`);

    // a phone set to German: the browser now writes dates the German way, the form must not
    await b.send("Emulation.setLocaleOverride", { locale: "de-DE" });
    await b.language("de-DE");
    await openForm("Plan a meetup", "Suggest one or more times and places");
    const german = await b.eval<string>("new Date(2026, 11, 3, 19, 0).toLocaleString()");
    if (!german.startsWith("3.12.2026")) throw new Error(`the browser was not switched to German: it writes "${german}"`);
    const onGermanPhone = await meetupLists();
    if (JSON.stringify(onGermanPhone) !== JSON.stringify(lists)) throw new Error(`on a German phone the lists read differently: ${onGermanPhone.day}, ${onGermanPhone.time}`);
    await shot("18a-meetup-day-and-time-on-a-german-phone");

    // BUJU in Chinese: the days the Chinese way, the times as before
    await b.eval(`localStorage.setItem("bujiu_lang", "zh")`);
    await openForm("規劃聚會", "提出一個或多個時間和地點");
    const chinese = await meetupLists();
    const now = new Date();
    for (const [i, day] of chinese.days.entries()) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const expected = `${date.getMonth() + 1}月${date.getDate()}日 週${"日一二三四五六"[date.getDay()]}`;
      if (day !== expected) throw new Error(`in Chinese day ${i} reads "${day}", not "${expected}"`);
    }
    if (JSON.stringify(chinese.times) !== JSON.stringify(lists.times)) throw new Error("in Chinese the times read differently");
    await shot("18b-meetup-day-and-time-in-chinese");

    await b.eval(`localStorage.removeItem("bujiu_lang")`);
    await b.send("Emulation.setLocaleOverride", {});
    await b.language("en-US");
    await b.goto(chat);
    await b.waitForText("Plan a meetup");
  });

  await check("a member proposes a meetup with two options; the others vote live", async () => {
    await b.click("Plan a meetup");
    await b.waitForText("Suggest one or more times and places");
    await b.type('input[name="meetupTitle"]', "Night market on Friday");
    const day = (await meetupLists()).days[1]!; // tomorrow, where the form suggests the day after
    await b.choose('select[name="day0"]', day);
    await b.choose('select[name="time0"]', "18:30");
    pickedWhen = `${day}, 18:30`;
    await b.type('input[name="place0"]', "Shilin night market, MRT exit 1");
    await b.click("+ Add another option");
    await b.eval(`(() => { const el = document.querySelector('input[name="place1"]'); el.focus(); el.select(); })()`);
    await b.type('input[name="place1"]', "Raohe night market");
    await shot("18-meetup-propose");
    await b.click("Send to the group");
    await b.waitForText("Night market on Friday");
    await b.waitForText("Vote now");

    // two other members vote over the API; the card updates without a reload
    for (const id of ["b00000001", "t00000002", "b00000002", "t00000003", "r00000003", "t00000004", "b00000004", "t00000005"]) {
      const api = otherApis.get(id)!;
      const groups = await api("GET", "/groups");
      const group = groups.find((g: any) => g.members.some((m: any) => m.displayName === "Jonas"));
      if (!group) continue;
      const plan = (await api("GET", `/groups/${group.id}/meetups`)).meetups[0];
      await api("PUT", `/meetups/${plan.id}/votes`, { optionIds: [plan.options[0].id] });
    }
    await b.waitForText("voted, 2 options");
  });

  await check("the proposer ticks an option, fixes the one with most votes, and says I'm in", async () => {
    await b.click("Vote now");
    await b.waitForText("Tick every option that works for you");
    await b.waitForText(pickedWhen); // the group reads the day and time exactly as they were picked
    await b.eval(`[...document.querySelectorAll('[aria-pressed]')].find((el) => el.textContent.includes("Shilin")).click()`);
    await b.waitForText("Fix this one (most votes)");
    const fix = `[...document.querySelectorAll("button")].find((el) => el.textContent.startsWith("Fix this one"))`;
    evenGaps("'Fix this one' in its option box", await cornerGaps(fix, `${fix}.closest("li")`));
    await shot("19-meetup-vote");
    await b.click("Fix this one (most votes)");
    await b.waitForText("Will you come?");
    await b.click("I'm in");
    await b.waitForText("Jonas");
    await b.click("Close");
    await b.waitForText("You're in");
    await noGlyphs("the chat with a fixed plan");
    await shot("20-meetup-fixed");
  });

  await check("tapping another member's message lets you report it, and then block the sender", async () => {
    await b.eval(`[...document.querySelectorAll("ol li button")].find((el) => el.textContent.includes("Friday works!")).click()`);
    await b.waitForText("Report this message");
    await b.click("Report this message");
    await b.waitForText("What happened?");
    await b.waitForText("Choose what happened first");
    await shot("15a-report-no-reason");
    await b.click("Spam, ads or a scam");
    await textGone("Choose what happened first");
    await b.type('textarea[name="details"]', "Just testing the report");
    await shot("15-report");
    await b.click("Send report");
    await b.waitForText("The BUJU team will look at your report");
    await b.click("Also block");
    await b.waitForText("BUJU never puts the two of you into one group again");
    await b.click("Block Mei");
    await b.waitForText("is blocked");
    await b.click("Done");
    for (let i = 0; i < 50 && (await b.hasText("Friday works!")); i++) await sleep(100);
    if (await b.hasText("Friday works!")) throw new Error("the blocked member's message is still shown");
  });

  await check("the member list marks the blocked member and offers to leave the group", async () => {
    await b.eval(`document.querySelector('[aria-label="Members and safety"]').click()`);
    await b.waitForText("Your group");
    await b.waitForText("blocked");
    await b.waitForText("Leave this group");
    await shot("16-members");
    await b.eval(`document.querySelector('[role="dialog"]').parentElement.click()`);
  });

  await check("the admin page shows the report; the team hides the message and suspends the sender", async () => {
    await b.viewport(1280, 900, false);
    await b.goto(`${BASE}/admin`);
    await b.waitForText("Open reports");
    await b.click("Reports");
    await b.waitForText("Spam, ads or a scam");
    await b.waitForText("Just testing the report");
    await b.click("Hide message");
    await b.type('input[name="adminNote"]', "spam");
    await b.click("Confirm: hide message");
    await b.waitForText("(hidden)");
    await b.click("Suspend student");
    await b.click("Confirm: suspend student");
    await b.waitForText("Suspended.");
    await b.click("Mark reviewed");
    await b.click("Confirm: mark reviewed");
    await b.waitForText("No open reports");
    await b.click("Overview");
    await b.waitForText("suspended student");
    await shot("17-admin-overview", true);
    await b.click("Groups");
    await b.waitForText("Group 1");
    await b.click("Rooms");
    await b.waitForText("Add a room");
    await b.viewport(390, 844, true);
  });

  await check("on a phone the admin page can be read: the table headers stand apart, the note field has its label and shows its whole example", async () => {
    await b.goto(`${BASE}/admin`);
    await b.waitForText("Run the matching now");
    // the space between the words "Local" and "International" in the head of the waiting table
    const gap = await b.eval<number>(`(() => {
      const box = (text) => {
        const range = document.createRange();
        range.selectNodeContents([...document.querySelectorAll("th")].find((th) => th.textContent === text));
        return range.getBoundingClientRect();
      };
      return box("International").left - box("Local").right;
    })()`);
    if (gap < 8) throw new Error(`the table headers "Local" and "International" are ${Math.round(gap)} px apart`);
    await b.click("Run the matching now");
    await b.waitForText("Confirm: run the matching now");
    const note = `document.querySelector('input[name="adminNote"]')`;
    const label = await labelOf(note);
    if (label !== "Why? (optional, logged)") throw new Error(`the label above the note field reads "${label}"`);
    const missing = await hintOverflow(note);
    if (missing > 0) throw new Error(`the example in the note field is cut off, ${Math.round(missing)} px do not fit`);
    await shot("17b-admin-note-on-a-phone");
    await b.click("Cancel");
  });

  await check("the suspended student cannot use BUJU any more", async () => {
    const mei = otherApis.get("b00000001")!;
    const res = await mei("GET", "/me").then(() => "ok", (e: Error) => e.message);
    if (!/403.*account_suspended/.test(res)) throw new Error(`answer: ${res}`);
  });

  await check("the café request is still waiting, because two students are not enough for a group", async () => {
    await b.goto(`${BASE}/waiting`);
    await b.waitForText("Café");
    if (await b.hasText("Night market")) throw new Error("the matched request is still listed as waiting");
  });

  await check("after three evenings without a group, the waiting screen says so and names a room where students wait", async () => {
    // another student joins the Beach room, and the café request is made three days older
    const yuTing = otherApis.get("b00000002")!;
    const beach = (await yuTing("GET", "/options")).rooms.find((room: any) => room.nameEn === "Beach");
    await yuTing("POST", `/rooms/${beach.id}/requests`, {});
    await sqlInCheckDatabase(
      `UPDATE match_requests SET created_at = created_at - interval '3 days'
       WHERE status = 'waiting' AND user_id = (SELECT id FROM users WHERE email = '${ME}@ntu.edu.tw')`,
    );
    await b.goto(`${BASE}/waiting`);
    await b.waitForText("3 evenings without a group here.");
    await b.waitForText("has 1 student waiting right now");
    await shot("21-long-wait");
    await b.click("Join Beach too");
    await b.waitForText("What are you up for?");
  });

  await check("while a screen waits for its data it shows the shape of what is coming, never the bare word", async () => {
    await b.send("Network.enable");
    await b.send("Network.emulateNetworkConditions", { offline: false, latency: 500, downloadThroughput: -1, uploadThroughput: -1 });
    try {
      for (const [path, ready] of [["/groups", "Your groups"], ["/waiting", "You are waiting in"], ["/match/interest", "What are you up for?"]] as const) {
        void b.send("Page.navigate", { url: `${BASE}${path}` });
        const shapes = new Set<string>();
        let word = false;
        for (let i = 0; i < 200; i++) {
          const now = await b.eval<{ shape: string | null; text: string }>(`({ shape: document.querySelector("[data-loading]")?.getAttribute("data-loading") ?? null, text: document.body?.innerText ?? "" })`).catch(() => ({ shape: null, text: "" }));
          if (now.shape && shapes.size === 0 && path === "/groups") await shot("29-waiting-for-data");
          if (now.shape) shapes.add(now.shape);
          if (/Loading…/.test(now.text)) word = true;
          if (now.text.includes(ready) && !now.shape) break;
          await sleep(30);
        }
        if (word) throw new Error(`${path} shows the word "Loading…"`);
        if (shapes.size === 0) throw new Error(`${path} showed no shape while it waited`);
      }
    } finally {
      await b.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    }
  });

  await check("a page comes back where it was left, and a page reached by a link opens at its top", async () => {
    const place = () => b.eval<number>("Math.round(scrollY)");
    const settle = async (want: number) => {
      for (let i = 0; i < 60; i++) { if (Math.abs((await place()) - want) <= 20) return; await sleep(50); }
    };
    // All steps are taken inside the app, as a student takes them, so each page's data is already there when it
    // opens. A page that still waits for its data is one screen tall and stands at its top by itself.
    const nav = (label: string) => b.eval(`[...document.querySelectorAll("nav a")].find((a) => a.textContent.includes(${JSON.stringify(label)})).click()`);
    await b.goto(`${BASE}/groups`);
    await b.waitForText("Open group chat");
    await nav("Profile");
    await b.waitForText("Signed in as");
    await b.eval("scrollTo(0, 600)");
    await sleep(200);
    // a page reached by a link opens at its top
    await nav("Groups");
    await b.waitForText("Open group chat");
    await sleep(300);
    const opened = await place();
    if (opened > 20) throw new Error(`the groups page, opened from a profile scrolled to 600 px, stands at ${opened} px`);
    // going back puts a page where it was left
    await b.eval("scrollTo(0, 300)");
    await sleep(200);
    await b.eval(`[...document.querySelectorAll("a")].find((a) => a.textContent.includes("Open group chat")).click()`);
    await b.waitForText("Night market on Friday"); // the plan card of the chat
    await b.eval("history.back()");
    await b.waitForText("Your groups");
    await settle(300);
    const back = await place();
    if (Math.abs(back - 300) > 20) throw new Error(`the groups page was left at 300 px and came back at ${back} px`);
    await b.eval("history.back()");
    await b.waitForText("Signed in as");
    await settle(600);
    const profile = await place();
    if (Math.abs(profile - 600) > 20) throw new Error(`the profile was left at 600 px and came back at ${profile} px`);
  });

  await check("the saved profile is shown again after a reload", async () => {
    await b.goto(`${BASE}/profile`);
    await b.waitForText("Signed in as t00000001");
    const name = await b.eval<string>(`document.querySelector('input[name="displayName"]').value`);
    if (name !== "Jonas") throw new Error(`display name is "${name}"`);
    await shot("11-profile-saved", true);
  });

  await check("the layout also holds on a desktop screen", async () => {
    await b.viewport(1280, 800, false);
    await b.goto(`${BASE}/groups`);
    await b.waitForText("Your groups");
    await shot("12-desktop-groups");
    await b.viewport(390, 844, true);
  });

  await check("every page carries BUJU's name at the top, and the titles of the three tabs start at the same height, in English and in Chinese", async () => {
    const pages: Record<"en" | "zh", [string, string][]> = {
      en: [["/", "what are you looking for"], ["/groups", "Your groups"], ["/profile", "Your profile"]],
      zh: [["/", "你想找什麼"], ["/groups", "你的小組"], ["/profile", "你的個人檔案"]],
    };
    for (const lang of ["en", "zh"] as const) {
      await b.eval(`localStorage.setItem("bujiu_lang", "${lang}")`);
      const tops: string[] = [];
      for (const [path, title] of pages[lang]) {
        await b.goto(`${BASE}${path}`);
        await b.waitForText(title);
        tops.push(`${path} ${await b.eval<number>(`(window.scrollTo(0, 0), Math.round(document.querySelector("main h1").getBoundingClientRect().top))`)}`);
      }
      if (new Set(tops.map((t) => t.split(" ")[1])).size !== 1) throw new Error(`${lang}: the titles start at different heights: ${tops.join(", ")}`);
      for (const [path, title] of pages[lang]) {
        await b.goto(`${BASE}${path}`);
        await b.waitForText(title);
        const name = await b.eval<string>(`document.querySelector("main [data-brand]")?.textContent ?? ""`);
        if (!name.includes("不揪") || !name.includes("BUJU")) throw new Error(`${lang} ${path}: BUJU's name is not at the top`);
      }
      if (lang === "en") await shot("12b-name-on-profile");
      else await shot("12c-name-on-profile-zh");
    }
    await b.eval(`localStorage.setItem("bujiu_lang", "en")`);
  });

  await check("the switch on the profile page puts every screen into Chinese, and back into English", async () => {
    await b.goto(`${BASE}/profile`);
    await b.click("中文");
    await b.waitForText("你的個人檔案");
    await b.waitForText("我的母語");
    await shot("23-profile-zh", true);
    await b.goto(`${BASE}/`); // the choice is remembered across pages
    await b.waitForText("你想找什麼");
    await shot("24-match-zh");
    await b.goto(`${BASE}/match/language`);
    await b.waitForText("中文–義大利文");
    await shot("24b-language-rooms-zh", true);
    await b.goto(`${BASE}/waiting`);
    await b.waitForText("等待中…");
    await b.waitForText("個晚上，還沒有小組");
    await shot("25-waiting-zh");
    await b.goto(`${BASE}/groups`);
    await b.waitForText("你的小組");
    await shot("26-groups-zh", true);
    await b.click("打開小組聊天室");
    await b.waitForText("傳送");
    await b.waitForText("部分字眼已隱藏");
    await shot("27-chat-zh");
    await b.goto(`${BASE}/profile`);
    await b.click("English");
    await b.waitForText("Your profile");
  });

  await check("deleting the account asks first and says what goes and what stays", async () => {
    await b.goto(`${BASE}/profile`);
    await b.click("Delete my account");
    await b.waitForText("Delete your account?");
    await b.waitForText("Blocks and reports stay on record under your student ID");
    await shot("22-delete-account");
    await b.click("Keep my account");
    if (await b.hasText("Delete your account?")) throw new Error("the sheet did not close");
    const name = await b.eval<string>(`document.querySelector('input[name="displayName"]').value`);
    if (name !== "Jonas") throw new Error("the profile changed although the account was kept");
  });

  await check("after deleting, the student is signed out, has left the group, and starts again with an empty profile", async () => {
    await b.click("Delete my account");
    await b.click("Yes, delete my account");
    await b.waitForText("Sign in with your NTU student ID");
    // the others no longer see the deleted student in the group
    const group = (await otherApis.get("b00000002")!("GET", "/groups"))[0];
    if (group.members.some((member: any) => member.displayName === "Jonas")) throw new Error("the deleted student is still a member");
    // the same student ID signs in again: same account, nothing in it
    await b.type('input[name="studentId"]', ME);
    await b.click("Send my code");
    await b.waitForText("Enter the 6-digit code");
    await b.type('input[name="code"]', await loginCodeFor(ME));
    await b.click("Sign in");
    await b.waitForText("Tell us a bit about you");
    await b.goto(`${BASE}/groups`);
    await b.waitForText("Tell us a bit about you"); // without a profile every address leads to the profile
  });

  await check("signing out leads back to the sign-in screen", async () => {
    await b.goto(`${BASE}/profile`);
    await b.click("Sign out");
    await b.waitForText("Sign in with your NTU student ID");
  });

  await check("the sign-in screen has the language switch too", async () => {
    await b.click("中文");
    await b.waitForText("用台大學號登入");
    await shot("28-sign-in-zh");
    await b.click("English");
    await b.waitForText("Sign in with your NTU student ID");
  });

  await check("a phone set to Chinese opens in Chinese, and the student's own choice wins over the phone", async () => {
    await b.eval(`localStorage.removeItem("bujiu_lang")`); // a student who has not chosen a language yet
    await b.language("zh-TW");
    await b.goto(`${BASE}/`);
    await b.waitForText("用台大學號登入");
    await b.click("English"); // the choice is saved
    await b.waitForText("Sign in with your NTU student ID");
    await b.goto(`${BASE}/`);
    await b.waitForText("Send my code");
    if (await b.hasText("用台大學號登入")) throw new Error("the language of the phone won over the student's choice");
    await b.eval(`localStorage.removeItem("bujiu_lang")`);
    await b.language("en-US");
    await b.goto(`${BASE}/`);
    await b.waitForText("Sign in with your NTU student ID");
  });

  await check("a test account signs in with its one-digit code and no email", async () => {
    await b.type('input[name="studentId"]', "z00000001");
    await b.click("Send my code");
    await b.waitForText("z00000001 is a test account");
    await b.type('input[name="code"]', "1");
    await b.click("Sign in");
    await b.waitForText("Tell us a bit about you");
    if (/login code for z00000001/.test(serverLog)) throw new Error("a code was made for the test account");
  });

  await check("no errors in the browser console", async () => {
    if (b.errors.length > 0) throw new Error(b.errors.join("\n"));
  });

  writeFileSync(`${SHOTS}/browser-check.txt`, `${results.join("\n")}\n\n${results.length} checks passed\n`);
  writeFileSync(`${SHOTS}/design-check.txt`, table(measured));
  // the rules of DESIGN.md that are held at zero; the look counts in the table are reported, not judged
  const broken = measured.flatMap((row) => HELD.filter((rule) => row[rule].n > 0).map((rule) => `${row.screen}: ${rule}: ${row[rule].what}`));
  if (broken.length > 0) throw new Error(`a screen breaks a rule that DESIGN.md holds at zero (docs/screenshots/design-check.txt):\n${broken.join("\n")}`);
  console.log(`\n${results.length} checks passed. Screenshots: docs/screenshots/`);
}

async function cleanUp(): Promise<void> {
  await browser?.close().catch(() => {});
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await once(server, "exit");
  }
  await sql(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`).catch(() => {});
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => void cleanUp().then(() => process.exit(1)));
}

try {
  await main();
} catch (error) {
  console.error(`\n${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  await cleanUp();
}
