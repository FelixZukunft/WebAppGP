// What a script can count of the design rules in DESIGN.md, on the screen that is open right now.
// The browser run (e2e/main-flow.ts) calls it at every screenshot, so each screen is measured in the state the
// picture shows, also after an action. The result is the table docs/screenshots/design-check.txt.
//
// Two kinds of count:
//   behaviour  bare   a field without a label that stays when the student types (a placeholder alone is not one)
//              mute   a button that is off and does not say why (a title, or words it points to)
//              long   running text with more than 75 characters a line
//              glyph  an emoji or an arrow character used where an icon is drawn elsewhere
//              main   buttons in the colour of the main action; a screen has one
//   look       nested (a rounded part in the corner of a rounded part, where the gap round the corner is not the
//              gap at the sides: that holds only when inner radius = outer radius - inset),
//              pills, rounded (a radius over 14px), boxed (a container with a border all round), ruled (a line
//              above or below a row), shadow, gradient, spaced (letter-spacing), caps, italic, mono, and the
//              colours whose hue is neither the paper's, the ink's nor the main action's
// The look counts describe BUJU's look as it is. They are reported and not judged here: which of them the team
// wants to change is written down in DESIGN.md.
//
// Browser code: MEASURE is an expression to evaluate on the page.

export type Count = { n: number; what: string };
export const BEHAVIOUR = ["bare", "mute", "long", "glyph"] as const;
/** The counts the browser run holds at zero: it fails when a screen breaks one of them (DESIGN.md, section 2). */
export const HELD = ["bare", "mute", "long", "glyph", "nested"] as const;
export const LOOK = ["nested", "pills", "rounded", "boxed", "ruled", "shadow", "gradient", "spaced", "caps", "italic", "mono", "colour"] as const;
export type Seen = Record<(typeof BEHAVIOUR)[number] | (typeof LOOK)[number], Count> & { main: number; fills: number; words: number };
export type Row = Seen & { screen: string };

export const MEASURE = `(() => {
  const name = (e) => (e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\\s+/).slice(0, 2).join(".") : "")).slice(0, 44);
  const shown = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none"; };
  const said = (e) => !!e && shown(e) && (e.innerText || "").trim().length > 0;
  const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
  const out = {}; for (const k of ["bare", "mute", "long", "glyph", "nested", "pills", "rounded", "boxed", "ruled", "shadow", "gradient", "spaced", "caps", "italic", "mono", "colour"]) out[k] = new Map();
  const add = (k, what) => out[k].set(what, (out[k].get(what) || 0) + 1);

  // a computed colour as red, green, blue (0 to 1) and opacity; the browser prints BUJU's colours as oklch(…),
  // so a canvas turns each into the screen's own numbers
  const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const known = new Map();
  const rgba = (c) => {
    if (!c || c === "none" || c === "transparent") return null;
    if (!known.has(c)) { pen.clearRect(0, 0, 1, 1); pen.fillStyle = "#000"; pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); const d = pen.getImageData(0, 0, 1, 1).data; known.set(c, { r: d[0] / 255, g: d[1] / 255, b: d[2] / 255, a: d[3] / 255 }); }
    return known.get(c);
  };
  const hue = (p) => { const max = Math.max(p.r, p.g, p.b), min = Math.min(p.r, p.g, p.b), d = max - min; if (d === 0) return 0; const h = max === p.r ? ((p.g - p.b) / d) % 6 : max === p.g ? (p.b - p.r) / d + 2 : (p.r - p.g) / d + 4; return (h * 60 + 360) % 360; };
  const strength = (p) => Math.max(p.r, p.g, p.b) - Math.min(p.r, p.g, p.b);
  const token = (n) => { const i = document.createElement("i"); i.style.color = "var(" + n + ")"; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
  const MAIN = token("--color-lantern");
  const bases = ["--color-lantern", "--color-paper", "--color-ink", "--color-peach"].map((n) => rgba(token(n))).filter(Boolean).map(hue);
  // a colour with a hue of its own: strong enough to be seen as a colour, and more than 20 degrees from the paper,
  // the ink, the peach marker and the main action
  const foreign = (c) => { const p = rgba(c); if (!p || strength(p) * p.a <= 0.13) return false; const h = hue(p); return !bases.some((b) => { const d = Math.abs(h - b); return Math.min(d, 360 - d) <= 20; }); };
  const solid = (c) => { const p = rgba(c); return !!p && p.a > 0.02; };

  const SHEET = [...document.querySelectorAll("[role=dialog]")].filter(shown).at(-1) || null;
  let main = 0; const fills = new Set();
  for (const e of document.querySelectorAll("body *")) {
    const tag = e.tagName.toLowerCase();
    if (/^(script|style|canvas)$/.test(tag) || !shown(e)) continue;
    const s = getComputedStyle(e);
    if (e.closest("svg") && tag !== "svg") { if (foreign(s.fill)) add("colour", "a drawing's fill"); if (parseFloat(s.strokeWidth) > 0 && foreign(s.stroke)) add("colour", "a drawing's stroke"); continue; }
    const r = e.getBoundingClientRect();
    const rad = parseFloat(s.borderTopLeftRadius) || 0;
    const circle = Math.abs(r.width - r.height) < 2.5 && rad >= r.width / 2 - 1.5;
    const bw = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map((w) => parseFloat(w) || 0);
    const bc = [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor];
    const side = bw.map((w, i) => w > 0 && s.borderStyle !== "none" && solid(bc[i]));
    const drawn = solid(s.backgroundColor) || side.some(Boolean) || /gradient/.test(s.backgroundImage);
    if (!circle && drawn && r.height >= 12) {
      if (rad >= r.height / 2 - 1 && r.width > r.height + 6) add("pills", name(e));
      else if (rad > 14) add("rounded", name(e));
    }
    const text = ownText(e);
    if (text) {
      if (/mono|courier|menlo|consolas/i.test(s.fontFamily) && !e.closest("pre, code")) add("mono", name(e));
      if (s.textTransform === "uppercase" || /small-caps/.test(s.fontVariantCaps)) add("caps", name(e));
      if (s.letterSpacing !== "normal" && Math.abs(parseFloat(s.letterSpacing)) > 0.01) add("spaced", name(e) + " " + s.letterSpacing);
      if (s.fontStyle === "italic") add("italic", name(e));
      if (foreign(s.color)) add("colour", name(e) + " text");
      // an emoji or an arrow character; what a student wrote in the chat is theirs and is not counted
      const sign = text.match(/[\\u{1F300}-\\u{1FAFF}\\u{2190}-\\u{21FF}\\u{2700}-\\u{27BF}›‹»«]/u);
      if (sign && !e.closest(".whitespace-pre-wrap, blockquote")) add("glyph", name(e) + " " + sign[0]); // a chat bubble, a quoted message
    }
    const control = /^(input|textarea|select|button)$/.test(tag);
    if (!control && !circle && !e.closest("table")) {
      if (side.every(Boolean)) add("boxed", name(e));
      else if (side[0] || side[2]) add("ruled", name(e));
    }
    if (s.boxShadow !== "none" && !/inset/.test(s.boxShadow)) add("shadow", name(e));
    if (/gradient/.test(s.backgroundImage)) add("gradient", name(e));
    if (solid(s.backgroundColor)) { fills.add(s.backgroundColor); if (foreign(s.backgroundColor)) add("colour", name(e) + " fill"); }
    if (/^(button|a)$/.test(tag) && !circle && s.backgroundColor === MAIN && (!SHEET || SHEET.contains(e))) main++;
  }

  // nested corners. For a rounded part whose corner lies inside the rounded corner of the part it sits in, with the
  // same inset on both sides: the gap at the sides is the inset p; the gap round the corner, measured along the
  // diagonal, is (p + r) * sqrt(2) - r - R * (sqrt(2) - 1). The two are equal only when r = R - p.
  const isDrawn = (e) => { const s = getComputedStyle(e); return solid(s.backgroundColor) || /gradient/.test(s.backgroundImage) || ["Top", "Right", "Bottom", "Left"].some((d) => parseFloat(s["border" + d + "Width"]) > 0 && s["border" + d + "Style"] !== "none" && solid(s["border" + d + "Color"])); };
  const radius = (e, corner) => { const r = e.getBoundingClientRect(); return Math.min(parseFloat(getComputedStyle(e)["border" + corner + "Radius"]) || 0, r.width / 2, r.height / 2); };
  const CORNERS = [["TopLeft", "left", "top", 1, 1], ["TopRight", "right", "top", -1, 1], ["BottomLeft", "left", "bottom", 1, -1], ["BottomRight", "right", "bottom", -1, -1]];
  for (const e of document.querySelectorAll("body *")) {
    if (e.closest("svg") || !shown(e) || !isDrawn(e)) continue;
    let outer = e.parentElement;
    while (outer && outer !== document.body && !isDrawn(outer)) outer = outer.parentElement;
    if (!outer || outer === document.body) continue;
    const a = e.getBoundingClientRect(), b = outer.getBoundingClientRect();
    let worst = null;
    for (const [corner, x, y, sx, sy] of CORNERS) {
      const R = radius(outer, corner), r = radius(e, corner);
      if (R < 4) continue;
      const px = (a[x] - b[x]) * sx, py = (a[y] - b[y]) * sy;
      if (px < 2 || py < 2 || px >= R || py >= R || Math.abs(px - py) > 1.5) continue;
      const p = (px + py) / 2;
      const gap = (p + r) * Math.SQRT2 - r - R * (Math.SQRT2 - 1);
      if (Math.abs(gap - p) >= 1 && (!worst || Math.abs(gap - p) > Math.abs(worst.gap - worst.p))) worst = { p, gap, r, R };
    }
    if (worst) add("nested", name(e) + " in " + name(outer) + ": sides " + worst.p.toFixed(0) + "px, corner " + worst.gap.toFixed(1) + "px (radius " + worst.r.toFixed(0) + ", would be " + Math.max(0, worst.R - worst.p).toFixed(0) + ")");
  }

  // line length: a block's lines are read off the screen letter by letter; a block that wraps is judged by its full lines
  const range = document.createRange();
  for (const e of document.querySelectorAll("body *")) {
    if (e.closest("svg, textarea, input, select, pre, code, button, table") || !shown(e) || !ownText(e)) continue;
    const d = getComputedStyle(e).display;
    if (d === "inline" || d === "contents") continue;
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    const lines = []; let top = null;
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = n.textContent;
      for (let i = 0; i < t.length; i++) {
        range.setStart(n, i); range.setEnd(n, i + 1);
        const q = range.getClientRects()[0];
        if (!q || q.height === 0) continue;
        if (top === null || Math.abs(q.top - top) > q.height * 0.6) { lines.push(0); top = q.top; }
        lines[lines.length - 1]++;
      }
    }
    if (lines.length < 2) continue;
    const full = lines.slice(0, -1);
    const chars = Math.round(full.reduce((a, b) => a + b, 0) / full.length);
    if (chars > 75) add("long", name(e) + " " + chars);
  }

  // a button that is off says why: on itself (a title), or in words beside it that it points to
  for (const e of document.querySelectorAll("button:disabled, [aria-disabled=true]")) {
    if (!shown(e)) continue;
    const by = (e.getAttribute("aria-describedby") || "").split(/\\s+/).filter(Boolean).map((id) => document.getElementById(id));
    if ((e.getAttribute("title") || "").trim() || by.some(said)) continue;
    add("mute", "\\"" + (e.innerText || e.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim().slice(0, 28) + "\\"");
  }

  // a field has a label that can be seen and stays: a label element with words, or the words it points to
  for (const e of document.querySelectorAll("input, textarea, select")) {
    if (!shown(e) || /^(hidden|checkbox|radio|submit|button|file)$/.test(e.type)) continue;
    if (e.id === "chat-text") continue; // the chat's writing box: its label is for screen readers, as in every chat
    const label = (e.id && document.querySelector('label[for="' + e.id + '"]')) || e.closest("label");
    const by = (e.getAttribute("aria-labelledby") || "").split(/\\s+/).filter(Boolean).map((id) => document.getElementById(id));
    if (said(label) || by.some(said)) continue;
    add("bare", e.tagName.toLowerCase() + " \\"" + (e.getAttribute("placeholder") || e.getAttribute("aria-label") || e.getAttribute("name") || "").slice(0, 30) + "\\"");
  }

  const res = { main, fills: fills.size, words: (() => { const top = SHEET || document.querySelector("main") || document.body; const copy = top.cloneNode(true); for (const list of copy.querySelectorAll("select")) list.replaceWith(list.selectedOptions[0]?.textContent || ""); const holder = document.createElement("div"); holder.style.cssText = "position:fixed;left:-9999px;top:0;width:" + top.getBoundingClientRect().width + "px"; holder.append(copy); document.body.append(holder); const n = (holder.innerText || "").trim().split(/\\s+/).filter(Boolean).length; holder.remove(); return n; })() };
  for (const k of Object.keys(out)) res[k] = { n: [...out[k].values()].reduce((a, b) => a + b, 0), what: [...out[k]].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w, n]) => w + (n > 1 ? " ×" + n : "")).join("; ") };
  return res;
})()`;

/** The table for docs/screenshots/design-check.txt: one row a screen, then what was counted where. */
export function table(rows: Row[]): string {
  const columns = [...BEHAVIOUR, "main", ...LOOK, "fills", "words"] as const;
  const cell = (row: Row, column: (typeof columns)[number]) => String(typeof row[column] === "number" ? row[column] : (row[column] as Count).n);
  const head = `${"screen".padEnd(38)}${columns.map((c) => c.slice(0, 7).padStart(8)).join("")}`;
  const lines = rows.map((row) => `${row.screen.padEnd(38)}${columns.map((c) => cell(row, c).padStart(8)).join("")}`);
  const notes = rows.flatMap((row) => BEHAVIOUR.filter((k) => row[k].n > 0).map((k) => `${row.screen}: ${k} ${row[k].n}: ${row[k].what}`));
  const look = LOOK.map((k) => {
    const screens = rows.filter((row) => row[k].n > 0);
    const most = [...screens].sort((a, b) => b[k].n - a[k].n)[0];
    return `${k.padEnd(9)} on ${String(screens.length).padStart(2)} of ${rows.length} screens${most ? `; most on ${most.screen} (${most[k].n}): ${most[k].what}` : ""}`;
  });
  // each nested pair once, with the number of screens it shows on
  const pairs = new Map<string, number>();
  for (const row of rows) for (const pair of row.nested.what.split("; ").filter(Boolean)) { const key = pair.replace(/ ×\d+$/, ""); pairs.set(key, (pairs.get(key) ?? 0) + 1); }
  const nested = [...pairs].sort((a, b) => b[1] - a[1]).map(([pair, screens]) => `${pair}; on ${screens} screen${screens === 1 ? "" : "s"}`);
  return [
    "What a script can count of the design rules (DESIGN.md), at every screenshot of the browser run.",
    "bare, mute, long, glyph: behaviour. main: buttons in the colour of the main action. The rest describes the look.",
    "",
    head,
    ...lines,
    "",
    "Behaviour, screen by screen:",
    ...(notes.length ? notes : ["nothing counted"]),
    "",
    "The look, rule by rule:",
    ...look,
    "",
    "Nested corners, each pair once (the gap at the sides against the gap round the corner):",
    ...(nested.length ? nested : ["every pair that was found has the same gap at the sides and round the corner"]),
    "",
  ].join("\n");
}
