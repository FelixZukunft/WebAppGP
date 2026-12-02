// The little drawing and the colour of each room tile. Rooms come from the database;
// a room that is not in this list still works and gets a neutral drawing.
import type { ReactNode } from "react";

type Look = { hue: number; art: ReactNode };

const tint = "var(--tint)";

const LOOKS: Record<string, Look> = {
  "Night market": {
    hue: 38,
    art: (
      <>
        <path d="M32 5v6" />
        <rect x="24" y="11" width="16" height="5" rx="2" fill={tint} />
        <ellipse cx="32" cy="31.5" rx="17" ry="15.5" fill={tint} />
        <path d="M32 16v31M24.5 18c-4 8-4 19 0 27M39.5 18c4 8 4 19 0 27" />
        <rect x="24" y="47" width="16" height="5" rx="2" fill={tint} />
        <path d="M32 52v8M28 58l4 2 4-2" />
      </>
    ),
  },
  Beach: {
    hue: 225,
    art: (
      <>
        <circle cx="42" cy="21" r="9" fill="oklch(0.9 0.1 85)" />
        <path d="M42 5v3M27 21h3M54 21h3M31.5 10.5l2 2M52.5 10.5l-2 2" />
        <path d="M5 44c5-5 9-5 14 0s9 5 14 0 9-5 14 0 7 4 12 0" />
        <path d="M5 55c5-5 9-5 14 0s9 5 14 0 9-5 14 0 7 4 12 0" />
      </>
    ),
  },
  Campus: {
    hue: 150,
    art: (
      <>
        <path d="M33 59c-1.5-12-1-22 1-33" />
        <path d="M34 26c-7-8-16-9-24-3M34 26c-3-10-9-15-18-16M34 26c2-10 9-16 18-15M34 26c8-6 16-5 23 2M34 26c6 1 10 5 12 11M34 26c-6 1-10 5-12 11" />
        <path d="M17 59h32" />
      </>
    ),
  },
  Café: {
    hue: 70,
    art: (
      <>
        <path d="M13 28h30v11a14 14 0 0 1-14 14h-2a14 14 0 0 1-14-14Z" fill={tint} />
        <path d="M43 31h4a6 6 0 0 1 0 12h-5" />
        <path d="M21 20c-2-3 2-5 0-8M29 20c-2-3 2-5 0-8M37 20c-2-3 2-5 0-8" />
        <path d="M9 59h38" />
      </>
    ),
  },
  "Mandarin–English": { hue: 300, art: <Bubbles left="中" right="EN" /> },
  "Mandarin–Japanese": { hue: 350, art: <Bubbles left="中" right="日" /> },
  "Mandarin–Korean": { hue: 195, art: <Bubbles left="中" right="韓" /> },
  // hues spread so that no two tiles on the language screen look alike
  "Mandarin–Spanish": { hue: 25, art: <Bubbles left="中" right="ES" /> },
  "Mandarin–French": { hue: 255, art: <Bubbles left="中" right="FR" /> },
  "Mandarin–Italian": { hue: 130, art: <Bubbles left="中" right="IT" /> },
  "Mandarin–German": { hue: 75, art: <Bubbles left="中" right="DE" /> },
};

function Bubbles({ left, right }: { left: string; right: string }) {
  const text = {
    stroke: "none",
    fill: "currentColor",
    fontWeight: 700,
    textAnchor: "middle" as const,
    fontFamily: "PingFang TC, Noto Sans TC, system-ui, sans-serif",
  };
  return (
    <>
      <path d="M8 8h26a5 5 0 0 1 5 5v15a5 5 0 0 1-5 5H20l-8 7v-7H8a5 5 0 0 1-5-5V13a5 5 0 0 1 5-5Z" fill={tint} />
      <path d="M32 27h24a5 5 0 0 1 5 5v14a5 5 0 0 1-5 5h-3v7l-8-7H32a5 5 0 0 1-5-5V32a5 5 0 0 1 5-5Z" fill="oklch(0.992 0.006 85)" />
      <text x="21" y="26.5" fontSize="15" {...text}>
        {left}
      </text>
      <text x="44" y="44.5" fontSize={right.length > 1 ? 12 : 15} {...text}>
        {right}
      </text>
    </>
  );
}

function lookOf(room: { id: number; nameEn: string }): Look {
  return LOOKS[room.nameEn] ?? { hue: (room.id * 67) % 360, art: <Bubbles left="揪" right="?" /> };
}

/** The soft colour in the corner of a room tile (a gradient mixed in OKLCH). */
export function roomTileBackground(room: { id: number; nameEn: string }): string {
  const { hue } = lookOf(room);
  return `radial-gradient(130% 105% at 100% 0% in oklch, oklch(0.9 0.085 ${hue} / 0.95), oklch(0.96 0.03 ${hue} / 0.5) 45%, transparent 70%), var(--color-card)`;
}

export function RoomArt({ room, size = 64 }: { room: { id: number; nameEn: string }; size?: number }) {
  const { hue, art } = lookOf(room);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      style={{ ["--tint" as string]: `oklch(0.86 0.1 ${hue})` }}
    >
      {art}
    </svg>
  );
}
