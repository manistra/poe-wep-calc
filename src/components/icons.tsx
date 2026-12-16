import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base = {
  width: 14,
  height: 14,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const LockIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="3" y="7" width="10" height="7" rx="1.5" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
  </svg>
);

export const PlusIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M8 3v10M3 8h10" />
  </svg>
);

export const CloseIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);

export const ClipboardIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="3" width="9" height="11" rx="1.5" />
    <path d="M6 3V2h4v1" />
    <path d="M6 7h4M6 10h3" />
  </svg>
);

export const WarningIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M8 2.5 14 13H2L8 2.5Z" />
    <path d="M8 6.5v3M8 11.2v.1" />
  </svg>
);

export const InfoIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 7.2V11M8 5v.1" />
  </svg>
);

export const ChevronIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M5 6.5 8 9.5l3-3" />
  </svg>
);

/** A socketed rune: a faceted stone with a carved mark. */
export const RuneIcon = (p: IconProps) => (
  <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden {...p}>
    <path d="M8 1.5 13.5 5v6L8 14.5 2.5 11V5L8 1.5Z" fill="#3a2f23" stroke="#c8a96e" strokeWidth="1.2" />
    <path d="M8 4.5v7M5.8 6.5 8 8.5l2.2-2" stroke="#ecd39a" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

/** A stylised Divine Orb. */
export const DivineOrb = ({ size = 28, ...p }: IconProps & { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden {...p}>
    <defs>
      <radialGradient id="orb-core" cx="45%" cy="38%" r="60%">
        <stop offset="0%" stopColor="#fffbe8" />
        <stop offset="35%" stopColor="#f3dc9b" />
        <stop offset="75%" stopColor="#b5863a" />
        <stop offset="100%" stopColor="#5b3d14" />
      </radialGradient>
      <radialGradient id="orb-glow" cx="50%" cy="50%" r="50%">
        <stop offset="60%" stopColor="#ecd39a" stopOpacity="0.35" />
        <stop offset="100%" stopColor="#ecd39a" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="16" cy="16" r="16" fill="url(#orb-glow)" />
    <circle cx="16" cy="16" r="9.5" fill="url(#orb-core)" stroke="#e8cf94" strokeOpacity="0.6" />
    <path
      d="M16 9.5v13M10.5 16h11"
      stroke="#fffdf2"
      strokeOpacity="0.85"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    <circle cx="13.2" cy="12.6" r="1.8" fill="#fff" fillOpacity="0.7" />
  </svg>
);
