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

interface ImageIconProps {
  /** Rendered size in px (the image keeps its aspect ratio inside a square box). */
  size?: number;
  className?: string;
  title?: string;
}

/** The Divine Orb artwork (public/divine-orb.png). */
export const DivineOrb = ({ size = 28, className = "", title }: ImageIconProps) => (
  <img
    src="/divine-orb.png"
    width={size}
    height={size}
    alt={title ?? ""}
    aria-hidden={title ? undefined : true}
    draggable={false}
    className={`inline-block select-none object-contain drop-shadow-[0_0_6px_rgba(236,211,154,0.35)] ${className}`}
    style={{ width: size, height: size }}
  />
);

/** The rune artwork (public/rune.png). */
export const RuneIcon = ({ size = 18, className = "", title }: ImageIconProps) => (
  <img
    src="/rune.png"
    width={size}
    height={size}
    alt={title ?? ""}
    aria-hidden={title ? undefined : true}
    draggable={false}
    className={`inline-block select-none object-contain ${className}`}
    style={{ width: size, height: size }}
  />
);
