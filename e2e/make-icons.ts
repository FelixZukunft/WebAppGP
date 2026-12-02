// Draws BUJU's home-screen icons from one drawing, client/icon/app-icon.svg, with headless Chrome:
//
//   npm run icons
//
// The drawing is a full square: the phone cuts its own corners (iPhone) or its own shape (Android, "maskable"),
// so everything that matters stays inside the middle 80%. Chrome draws the text with the Mac's fonts, so the
// icons look the same on every phone. Run it again after a change to the drawing and commit the PNGs.
import { readFileSync, writeFileSync } from "node:fs";
import { Browser } from "./cdp";

const ROOT = new URL("..", import.meta.url).pathname;
const drawing = readFileSync(`${ROOT}client/icon/app-icon.svg`, "utf8");

// The colour of the drawing's ground (its first rect), for the margin of the Android icon below.
const ground = /<rect[^>]*fill="([^"]+)"/.exec(drawing)?.[1] ?? "#4b3a2c";

// file name in client/public -> size in pixels, and how much of it the drawing fills
const ICONS: [string, number, number][] = [
  ["apple-touch-icon.png", 180, 1], // iPhone home screen
  ["icon-192.png", 192, 1], // Android home screen, and the picture on BUJU's home-screen page
  ["icon-512.png", 512, 1], // Android splash screen and app list
  // Android may cut an icon down to the circle in its middle 80% ("maskable"): the whole drawing goes in there
  ["icon-maskable-512.png", 512, 0.8],
];

const browser = await Browser.launch();
try {
  for (const [file, size, fill] of ICONS) {
    await browser.send("Emulation.setDeviceMetricsOverride", { width: size, height: size, deviceScaleFactor: 1, mobile: false });
    const inner = Math.round(size * fill);
    const page = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:${ground};
      display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px">${drawing.replace("<svg ", `<svg width="${inner}" height="${inner}" `)}</body></html>`;
    await browser.goto(`data:text/html;base64,${Buffer.from(page).toString("base64")}`);
    await browser.eval("document.fonts.ready.then(() => true)");
    const { data } = await browser.send("Page.captureScreenshot", {
      format: "png",
      clip: { x: 0, y: 0, width: size, height: size, scale: 1 },
    });
    writeFileSync(`${ROOT}client/public/${file}`, Buffer.from(data, "base64"));
    console.log(`client/public/${file}  ${size}x${size}`);
  }
} finally {
  await browser.close();
}
