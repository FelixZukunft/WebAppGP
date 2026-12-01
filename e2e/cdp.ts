// A small client for Chrome's DevTools protocol. It starts a headless Chrome and drives it
// like a user: real typing, clicks on visible text, screenshots. No extra packages needed.
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

// macOS default; on Linux usually "google-chrome" or "chromium". Set CHROME_BIN to override.
const CHROME = process.env.CHROME_BIN ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export class Browser {
  /** uncaught exceptions and console.error calls of the page */
  readonly errors: string[] = [];
  private ws!: WebSocket;
  private chrome!: ChildProcess;
  private profile!: string;
  private next = 0;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private size = { width: 1280, height: 900, mobile: false };

  static async launch(): Promise<Browser> {
    const b = new Browser();
    b.profile = mkdtempSync(join(tmpdir(), "buju-chrome-"));
    b.chrome = spawn(
      CHROME,
      ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${b.profile}`, "--no-first-run",
        "--no-default-browser-check", "--window-size=1280,900", "about:blank"],
      { stdio: "ignore" },
    );
    const portFile = join(b.profile, "DevToolsActivePort");
    for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
    const port = readFileSync(portFile, "utf8").split("\n")[0];
    const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
      type: string;
      webSocketDebuggerUrl: string;
    }[];
    b.ws = new WebSocket(targets.find((t) => t.type === "page")!.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      b.ws.onopen = resolve;
      b.ws.onerror = reject;
    });
    b.ws.onmessage = (e) => b.receive(JSON.parse(String(e.data)));
    await b.send("Page.enable");
    await b.send("Runtime.enable");
    await b.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
    return b;
  }

  async close(): Promise<void> {
    this.ws?.close();
    this.chrome.kill("SIGTERM");
    if (this.chrome.exitCode === null && this.chrome.signalCode === null) await once(this.chrome, "exit");
    rmSync(this.profile, { recursive: true, force: true, maxRetries: 5 }); // only after Chrome has exited
  }

  send(method: string, params: object = {}): Promise<any> {
    const id = ++this.next;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  private receive(msg: any): void {
    if (msg.id) {
      const p = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      msg.error ? p?.reject(new Error(msg.error.message)) : p?.resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      this.errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      this.errors.push(msg.params.args.map((a: any) => a.value ?? a.description).join(" "));
    }
  }

  async eval<T>(expression: string): Promise<T> {
    const r = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value as T;
  }

  /** Full page load; waits until the old document is gone. */
  async goto(url: string): Promise<void> {
    await this.eval("window.__old = true");
    await this.send("Page.navigate", { url });
    for (let i = 0; i < 100; i++) {
      if (await this.eval<boolean>("window.__old !== true && document.readyState === 'complete'").catch(() => false)) return;
      await sleep(100);
    }
    throw new Error("the page did not load");
  }

  async waitForText(text: string, timeoutMs = 10_000): Promise<void> {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const body = await this.eval<string>("document.body ? document.body.textContent : ''").catch(() => "");
      if (body.includes(text)) return;
      await sleep(120);
    }
    throw new Error(`timed out waiting for the text "${text}"`);
  }

  async hasText(text: string): Promise<boolean> {
    return (await this.eval<string>("document.body.textContent")).includes(text);
  }

  /**
   * Clicks the button or link that shows `text`. With `within`, only inside the group
   * (fieldset) whose legend shows that text, for example the chips under "I am learning".
   */
  async click(text: string, within?: string): Promise<void> {
    const js = `(() => {
      let root = document;
      if (${JSON.stringify(within ?? "")}) {
        root = [...document.querySelectorAll("fieldset")].find((f) => f.querySelector("legend")?.textContent.trim() === ${JSON.stringify(within ?? "")});
        if (!root) return false;
      }
      const all = [...root.querySelectorAll("button, a")].filter((e) => !e.disabled);
      const el = all.find((e) => e.textContent.trim() === ${JSON.stringify(text)}) ?? all.find((e) => e.textContent.includes(${JSON.stringify(text)}));
      if (!el) return false;
      el.scrollIntoView({ block: "center" });
      el.click();
      return true;
    })()`;
    const end = Date.now() + 8_000;
    while (Date.now() < end) {
      if (await this.eval<boolean>(js)) return;
      await sleep(120);
    }
    throw new Error(`nothing to click with the text "${text}"${within ? ` in "${within}"` : ""}`);
  }

  /** Types like a user: focus, select what is there, insert the text (fires real input events). */
  async type(selector: string, text: string): Promise<void> {
    const ok = await this.eval<boolean>(`(() => { const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false; el.scrollIntoView({ block: "center" }); el.focus(); el.select && el.select(); return true; })()`);
    if (!ok) throw new Error(`no field ${selector}`);
    await this.send("Input.insertText", { text });
  }

  /** Picks the entry with this text in a <select>, as a tap in the phone's list does (fires the change event). */
  async choose(selector: string, label: string): Promise<void> {
    const ok = await this.eval<boolean>(`(() => { const el = document.querySelector(${JSON.stringify(selector)});
      const option = el && [...el.options].find((o) => o.textContent === ${JSON.stringify(label)});
      if (!option) return false; el.value = option.value; el.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    if (!ok) throw new Error(`no entry "${label}" in ${selector}`);
  }

  /** Sets the size of the screen. mobile=true behaves like a phone (the viewport meta decides the layout width). */
  async viewport(width: number, height: number, mobile: boolean): Promise<void> {
    this.size = { width, height, mobile };
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile });
  }

  /** Sets the language the browser reports (navigator.language), as the system setting of a phone does. */
  async language(tag: string): Promise<void> {
    const userAgent = await this.eval<string>("navigator.userAgent");
    await this.send("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: tag });
  }

  /** Saves what is on the screen. With fullPage the screen is made as tall as the page first. */
  async screenshot(file: string, fullPage = false): Promise<void> {
    await this.eval("document.fonts.ready.then(() => true)");
    if (fullPage) {
      const height = await this.eval<number>("document.documentElement.scrollHeight");
      await this.send("Emulation.setDeviceMetricsOverride", { ...this.size, height: Math.max(height, this.size.height), deviceScaleFactor: 2 });
      await this.eval("window.scrollTo(0, 0)");
      await sleep(150);
    }
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(file, Buffer.from(data, "base64"));
    if (fullPage) await this.send("Emulation.setDeviceMetricsOverride", { ...this.size, deviceScaleFactor: 2 });
  }
}
