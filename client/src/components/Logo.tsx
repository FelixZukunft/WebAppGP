// BUJU's mark: a written question mark whose dot is a lantern. It is the ？ of 不揪？ in the name on top of every
// page and on the sign-in screen; the home-screen icon (client/icon/app-icon.svg) is the same drawing on sepia ink.
// The question is the name ("not inviting me?"), the lantern is the evening out the groups meet for.
// The numbers match client/icon/app-icon.svg; the box is cut to the drawing so it sits in a line of text.

const GOLD = "#e2a64b";

/** The mark at the size of the text around it; the question mark takes the text colour. */
export function LanternMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="156 22 202 446" aria-hidden className={`inline-block h-[1.12em] w-auto align-[-0.17em] ${className}`}>
      <g transform="translate(256 50) scale(0.8) translate(-258 -88)">
        <path
          d="M168 184 C168 126 208 88 258 88 C310 88 350 124 350 176 C350 216 326 238 294 256 C268 271 258 286 258 312"
          fill="none"
          stroke="currentColor"
          strokeWidth="62"
          strokeLinecap="round"
        />
      </g>
      <rect x="220.8" y="292" width="70.4" height="16" rx="6" fill="currentColor" />
      <ellipse cx="256" cy="363" rx="80" ry="59" fill="var(--color-lantern)" />
      <ellipse cx="256" cy="363" rx="49.6" ry="59" fill="none" stroke="var(--color-lantern-dark)" strokeWidth="5" opacity=".55" />
      <ellipse cx="256" cy="363" rx="20" ry="59" fill="none" stroke="var(--color-lantern-dark)" strokeWidth="5" opacity=".55" />
      <ellipse cx="228.8" cy="344.1" rx="19.2" ry="23.6" fill="#fff" opacity=".16" />
      <rect x="220.8" y="414" width="70.4" height="16" rx="6" fill="currentColor" />
      <path d="M256 430 v30" stroke={GOLD} strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

/** 不揪 with the mark as its question mark; screen readers and copied text get the ？ as a character. */
export function NameZh({ className = "" }: { className?: string }) {
  return (
    <span className={className}>
      不揪
      <LanternMark className="ml-[0.1em]" />
      <span className="sr-only">？</span>
    </span>
  );
}
