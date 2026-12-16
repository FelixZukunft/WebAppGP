// Small building blocks used on every screen.
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { useT } from "../i18n";

// ---------- buttons and inputs ----------

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" };

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  const look =
    variant === "primary"
      ? "bg-lantern text-white shadow-[var(--shadow-soft)] active:bg-lantern-dark"
      : "bg-transparent text-ink border border-line-strong active:bg-peach-soft";
  return (
    <button
      {...props}
      className={`min-h-13 w-full rounded-[var(--radius-inner)] px-5 text-[17px] font-semibold transition-colors disabled:opacity-50 ${look} ${className}`}
    />
  );
}

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`min-h-13 w-full rounded-[var(--radius-inner)] border border-line-strong bg-card px-4 text-[17px] text-ink placeholder:text-ink-soft/70 ${className}`}
    />
  );
}

/**
 * A list to pick from, with BUJU's own arrow. The browser's arrow sits about 4px from the border and looks
 * different on every phone; this one is drawn like the other icons and has room to its right.
 * `className` dresses the list itself, `boxClassName` the box around it (for its width in a row).
 */
export function SelectBox({ className = "", boxClassName = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { boxClassName?: string }) {
  return (
    <span className={`relative block ${boxClassName}`}>
      <select {...props} className={`w-full appearance-none pr-9 ${className}`}>
        {children}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-soft">
        <IconDown size={18} />
      </span>
    </span>
  );
}

/** A label, the input below it, and the error text if the input was wrong. */
export function Field(props: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-semibold">{props.label}</span>
      {props.hint && <span className="-mt-1 mb-2 block text-sm text-ink-soft">{props.hint}</span>}
      {props.children}
      {props.error && <ErrorNote>{props.error}</ErrorNote>}
    </label>
  );
}

/**
 * The quiet line that says why a button is off because something is missing (DESIGN.md rule 3). A title alone
 * shows on no phone. Give the button `aria-describedby={id}` while it is off, so a screen reader says it too.
 */
export function OffReason({ id, className = "", children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <p id={id} className={`text-sm text-ink-soft ${className}`}>
      {children}
    </p>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-2 text-sm font-medium text-lantern-dark">
      {children}
    </p>
  );
}

/** A tap-to-select chip. `selected` gets the peach marker of the wireframes. */
export function Chip(props: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={props.selected}
      onClick={props.onClick}
      className={`min-h-11 rounded-[var(--radius-chip)] border px-3.5 text-[15px] transition-colors ${
        props.selected ? "border-ink bg-peach font-semibold text-ink" : "border-line-strong bg-card text-ink"
      }`}
    >
      {props.children}
    </button>
  );
}

export function Switch(props: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      onClick={() => props.onChange(!props.checked)}
      className={`relative h-8 w-14 shrink-0 rounded-full p-1 transition-colors ${props.checked ? "bg-leaf" : "bg-line-strong"}`}
    >
      <span
        className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${props.checked ? "translate-x-6" : ""}`}
      />
    </button>
  );
}

// ---------- while data arrives ----------

/**
 * The shape of what is coming, in place of the word "Loading…": soft blocks that breathe (index.css, .loading).
 * A screen reader hears the word. `shape` says which screen is on its way.
 */
export function Loading({ shape }: { shape: "start" | "tiles" | "rows" | "card" | "chat" }) {
  const t = useT();
  const block = "rounded-[var(--radius-inner)] bg-line";
  const tile = "rounded-[var(--radius-tile)] bg-line";
  return (
    <div role="status" aria-label={t("Loading…")} data-loading={shape} className="loading">
      {shape === "start" && (
        <div className="space-y-4">
          <div className={`h-9 w-3/4 ${block}`} />
          <div className={`h-4 w-full ${block}`} />
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className={`aspect-[3/4] ${tile}`} />
            <div className={`aspect-[3/4] ${tile}`} />
          </div>
        </div>
      )}
      {shape === "tiles" && (
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`aspect-square ${tile}`} />
          ))}
        </div>
      )}
      {shape === "rows" && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`h-16 ${block}`} />
          ))}
        </div>
      )}
      {shape === "card" && (
        <div className="space-y-4">
          <div className={`h-9 w-1/2 ${block}`} />
          <div className={`h-72 ${tile}`} />
        </div>
      )}
      {shape === "chat" && (
        <div className="space-y-3">
          <div className={`h-12 ${block}`} />
          <div className={`ml-auto h-11 w-3/5 ${block}`} />
          <div className={`h-11 w-1/2 ${block}`} />
        </div>
      )}
    </div>
  );
}

// ---------- avatar ----------

/**
 * BUJU has no profile photos (interview finding F3). The picture is generated:
 * the colour comes from the student's number, the letter from the display name.
 */
export function Avatar(props: { name: string; seed: number; size?: number }) {
  const size = props.size ?? 44;
  const hue = (props.seed * 47) % 360;
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        fontFamily: "var(--font-display)",
        background: `linear-gradient(140deg in oklch, oklch(0.9 0.07 ${hue}), oklch(0.82 0.1 ${hue + 40}))`,
        color: `oklch(0.34 0.08 ${hue})`,
        border: "1px solid oklch(0.33 0.035 55 / 0.14)",
      }}
    >
      {(props.name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

// ---------- icons ----------
// Line icons drawn to fit the text next to them: stroke 1.9 beside semibold labels.

function Icon({ children, size = 24 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

/** Safari's Share button: a box with an arrow out of its top. */
export const IconShare = ({ size = 20 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M12 3.5v11M8.2 7.2 12 3.5l3.8 3.7" />
    <path d="M8.5 10.5H7a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-1.5" />
  </Icon>
);

/** Three dots in a row (Safari's "more" button) or in a column (Chrome's menu on Android). */
export const IconDots = ({ size = 20, upright = false }: { size?: number; upright?: boolean }) => (
  <Icon size={size}>
    {[6, 12, 18].map((at) => (
      <circle key={at} cx={upright ? 12 : at} cy={upright ? at : 12} r="1.4" fill="currentColor" stroke="none" />
    ))}
  </Icon>
);

export const IconGroups = () => (
  <Icon>
    <circle cx="6" cy="8" r="2.2" />
    <circle cx="12" cy="7" r="2.4" />
    <circle cx="18" cy="8" r="2.2" />
    <path d="M2.5 18c.3-3 1.7-4.6 3.5-4.6 1 0 1.8.4 2.4 1.1M21.5 18c-.3-3-1.7-4.6-3.5-4.6-1 0-1.8.4-2.4 1.1M8 19c.3-3.6 1.8-5.5 4-5.5s3.7 1.9 4 5.5" />
  </Icon>
);

export const IconFilter = () => (
  <Icon>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Icon>
);

export const IconProfile = () => (
  <Icon>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c.6-4 3.2-6 7-6s6.4 2 7 6" />
  </Icon>
);

export const IconBack = () => (
  <Icon>
    <path d="M14.5 5.5 8 12l6.5 6.5" />
  </Icon>
);

/** "This opens a list": the arrow of SelectBox. */
export const IconDown = ({ size }: { size?: number }) => (
  <Icon size={size}>
    <path d="M6 9.5 12 15.5l6-6" />
  </Icon>
);

/** "This leads on": the mirror of IconBack. */
export const IconForward = ({ size }: { size?: number }) => (
  <Icon size={size}>
    <path d="M9.5 5.5 16 12l-6.5 6.5" />
  </Icon>
);

export const IconCalendar = ({ size }: { size?: number }) => (
  <Icon size={size}>
    <rect x="4" y="5.5" width="16" height="14.5" rx="3" />
    <path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
  </Icon>
);

export const IconCheck = ({ size }: { size?: number }) => (
  <Icon size={size}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);

export const IconLock = ({ size }: { size?: number }) => (
  <Icon size={size}>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
  </Icon>
);

export const IconEye = ({ size }: { size?: number }) => (
  <Icon size={size}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </Icon>
);

// ---------- decoration ----------

/** Contour lines like on a hiking map: a quiet hint at "going out together". */
export function Contours({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 300"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden
      className={`pointer-events-none absolute text-ink/15 ${className}`}
    >
      <path d="M310 -20c-60 30-90 70-70 120s80 60 130 40 60-70 40-120" />
      <path d="M330 -30c-90 20-140 80-110 150s110 90 180 60 80-100 50-170" />
      <path d="M350 -50c-130 10-210 100-170 200s150 120 240 80 110-140 70-230" />
      <path d="M360 -80c-170 0-280 130-230 250s190 150 300 100" />
      <path d="M300 30c-25 15-35 35-25 55s35 25 55 15 25-30 15-50-30-28-45-20Z" />
    </svg>
  );
}
