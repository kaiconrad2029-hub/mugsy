import type { ReactNode, SVGProps } from "react";

/**
 * Mugsy illustrated icon set — chunky coffee-house vector style:
 * filled shapes, 2px espresso outlines, a pop of burnt orange.
 * Colors come from CSS variables so they flip with light/dark theme.
 */

const L = "var(--mg-icon-line)";
const F = "var(--mg-icon-fill)";
const LT = "var(--mg-icon-latte)";
const MO = "var(--mg-icon-mocha)";
const A = "#D96B27";

type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number; title?: string };

function Svg({ size = 24, title, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      stroke={L}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export const IconChat = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 8.5C5 6.6 6.6 5 8.5 5h15C25.4 5 27 6.6 27 8.5v9c0 1.9-1.6 3.5-3.5 3.5H14l-5.5 5v-5h0C6.6 21 5 19.4 5 17.5z" fill={F} />
    <circle cx={11} cy={13} r={1.6} fill={A} stroke="none" />
    <circle cx={16} cy={13} r={1.6} fill={A} stroke="none" />
    <circle cx={21} cy={13} r={1.6} fill={A} stroke="none" />
  </Svg>
);

export const IconMugs = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20.5 13h3a3 3 0 010 6h-3" fill={LT} />
    <path d="M10 11h11v11a4 4 0 01-4 4h-3a4 4 0 01-4-4z" fill={A} />
    <path d="M6.5 15.5h-1a2.5 2.5 0 000 5h1" />
    <path d="M4.5 9.5h4v0" />
    <path d="M11 6c0-1.5 1.5-1.5 1.5-3M15.5 7c0-1.5 1.5-1.5 1.5-3" stroke={MO} />
    <rect x={12.5} y={15} width={6} height={3.5} rx={1.6} fill="#2A1712" stroke="none" />
    <circle cx={14.4} cy={16.8} r={0.7} fill="#FF9A4D" stroke="none" />
    <circle cx={16.6} cy={16.8} r={0.7} fill="#FF9A4D" stroke="none" />
  </Svg>
);

export const IconBrowser = (p: IconProps) => (
  <Svg {...p}>
    <rect x={4} y={6} width={24} height={20} rx={4} fill={F} />
    <path d="M4 11.5h24" />
    <circle cx={8} cy={8.8} r={0.9} fill={A} stroke="none" />
    <circle cx={11} cy={8.8} r={0.9} fill={LT} stroke="none" />
    <path d="M12 16h3.5a2 2 0 010 4H12" fill="none" />
    <path d="M8 15h5v5.5a2 2 0 01-2 2H10a2 2 0 01-2-2z" fill={A} />
    <path d="M17 17h6M17 21h4" stroke={MO} />
  </Svg>
);

export const IconActivity = IconBrowser;

export const IconKeyring = (p: IconProps) => (
  <Svg {...p}>
    <rect x={14} y={14} width={13} height={12} rx={3} fill={A} />
    <path d="M16.5 14v-3a4 4 0 018 0v3" />
    <circle cx={20.5} cy={19.5} r={1.4} fill={L} stroke="none" />
    <path d="M20.5 20.5v2.3" />
    <circle cx={9} cy={10} r={4.5} fill={LT} />
    <circle cx={9} cy={10} r={1.4} fill={F} />
    <path d="M11.5 13.5L5 22l2 2M7.5 19l2 2" />
  </Svg>
);

export const IconEnvelope = (p: IconProps) => (
  <Svg {...p}>
    <rect x={4} y={8} width={24} height={17} rx={3.5} fill={F} />
    <path d="M5 10l11 8 11-8" />
    <ellipse cx={16} cy={20} rx={3} ry={3.6} fill={A} transform="rotate(-20 16 20)" />
    <path d="M15 17.4c1.4 1.2 1.4 3.6 0 5.2" stroke={F} strokeWidth={1.3} />
  </Svg>
);

export const IconGear = (p: IconProps) => (
  <Svg {...p}>
    <path
      d="M16 4.5l2.2 2.6 3.3-.9.7 3.3 3.2 1.2-1.1 3.2 2 2.7-2.8 1.9.3 3.4-3.4.3-1.4 3.1-3-1.6-3 1.6-1.4-3.1-3.4-.3.3-3.4-2.8-1.9 2-2.7-1.1-3.2 3.2-1.2.7-3.3 3.3.9z"
      fill={LT}
    />
    <ellipse cx={16} cy={16} rx={4.2} ry={5.2} fill={A} transform="rotate(25 16 16)" />
    <path d="M14.6 12.6c1.8 1.6 1.4 5.4 2.8 6.8" stroke={F} strokeWidth={1.4} />
  </Svg>
);

export const IconFolder = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 10a3 3 0 013-3h5l2.5 3H25a3 3 0 013 3v9a3 3 0 01-3 3H7a3 3 0 01-3-3z" fill={LT} />
    <path d="M4 14h24v8a3 3 0 01-3 3H7a3 3 0 01-3-3z" fill={A} />
    <path d="M9 19h6" stroke={F} />
  </Svg>
);

export const IconInboxBroom = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 17l3.5-9h17l3.5 9v6a3 3 0 01-3 3H7a3 3 0 01-3-3z" fill={F} />
    <path d="M4 17h7l1.5 3h7l1.5-3h7" />
    <path d="M22 3l-5 10" stroke={MO} />
    <path d="M14.5 12.5l5 2.5-2 4-6-1.5z" fill={A} />
  </Svg>
);

export const IconGlobe = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={16} cy={16} r={11} fill={LT} />
    <path d="M9 9.5c3 1 3 4 6 4.5s2 4-1 5.5-1 4 0 5.5" fill="none" stroke={MO} />
    <path d="M20 6.5c-1 2 1 3.5 3 3.5s3.5 2 3.5 4" stroke={MO} />
    <circle cx={22} cy={21} r={3.6} fill={A} />
    <path d="M24.6 23.6l3 3" />
  </Svg>
);

export const IconLock = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 14v-3.5a6 6 0 0112 0V14" />
    <rect x={6.5} y={14} width={19} height={13} rx={3.5} fill={A} />
    <ellipse cx={16} cy={20.5} rx={2.2} ry={2.8} fill={F} transform="rotate(20 16 20.5)" />
  </Svg>
);

export const IconBean = (p: IconProps) => (
  <Svg {...p}>
    <ellipse cx={16} cy={16} rx={8} ry={10.5} fill={MO} transform="rotate(30 16 16)" />
    <path d="M12.5 8.5c4 3 1.5 11 6.5 15" stroke={F} />
  </Svg>
);

export const IconSteam = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 15h17v5a7 7 0 01-7 7h-3a7 7 0 01-7-7z" fill={A} />
    <path d="M23 17h1.5a3 3 0 010 6H22" />
    <path d="M11 11c0-2 2-2 2-4.5M16 11c0-2 2-2 2-4.5" stroke={MO} />
  </Svg>
);

export const IconStop = (p: IconProps) => (
  <Svg {...p}>
    <rect x={7} y={7} width={18} height={18} rx={5} fill={A} />
    <rect x={12.5} y={12.5} width={7} height={7} rx={1.5} fill={F} stroke="none" />
  </Svg>
);

export const IconSend = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 15.5L27 5l-7 22-4.5-8.5z" fill={F} />
    <path d="M15.5 18.5L27 5" />
  </Svg>
);

export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M16 7v18M7 16h18" strokeWidth={2.6} />
  </Svg>
);

export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={16} cy={16} r={11} fill={A} />
    <path d="M11 16.5l3.5 3.5 7-7.5" stroke={F} strokeWidth={2.6} />
  </Svg>
);

export const IconX = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 9l14 14M23 9L9 23" strokeWidth={2.6} />
  </Svg>
);

export const IconSun = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={16} cy={16} r={5.5} fill={A} />
    <path d="M16 4v3M16 25v3M4 16h3M25 16h3M7.5 7.5l2 2M22.5 22.5l2 2M7.5 24.5l2-2M22.5 9.5l2-2" />
  </Svg>
);

export const IconMoon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M24.5 19.5A10 10 0 0112.5 7.5 10 10 0 1024.5 19.5z" fill={LT} />
    <circle cx={22} cy={8} r={1.2} fill={A} stroke="none" />
  </Svg>
);

export const IconMonitor = (p: IconProps) => (
  <Svg {...p}>
    <rect x={4} y={6} width={24} height={16} rx={3} fill={F} />
    <path d="M4 14.5h24" stroke="none" />
    <path d="M17 6h8a3 3 0 013 3v10a3 3 0 01-3 3h-8z" fill={LT} stroke="none" />
    <rect x={4} y={6} width={24} height={16} rx={3} />
    <path d="M12 27h8M16 22v5" />
  </Svg>
);

export const IconDownload = (p: IconProps) => (
  <Svg {...p}>
    <path d="M16 5v14M10 13.5l6 6 6-6" strokeWidth={2.4} />
    <path d="M6 22v2.5A2.5 2.5 0 008.5 27h15a2.5 2.5 0 002.5-2.5V22" />
  </Svg>
);

export const IconChevron = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 8l8 8-8 8" strokeWidth={2.6} />
  </Svg>
);

export const IconTrash = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 10h16l-1.3 14.2a3 3 0 01-3 2.8h-7.4a3 3 0 01-3-2.8z" fill={LT} />
    <path d="M5.5 10h21M12.5 10V7a2 2 0 012-2h3a2 2 0 012 2v3" />
    <path d="M13.5 15v7M18.5 15v7" stroke={MO} />
  </Svg>
);

export const IconEye = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 16S8 8 16 8s12.5 8 12.5 8S24 24 16 24 3.5 16 3.5 16z" fill={F} />
    <circle cx={16} cy={16} r={4} fill={A} />
  </Svg>
);

export const IconShield = (p: IconProps) => (
  <Svg {...p}>
    <path d="M16 4l10 4v7c0 6.5-4.3 11-10 13-5.7-2-10-6.5-10-13V8z" fill={LT} />
    <path d="M11.5 16l3 3 6-6.5" stroke={A} strokeWidth={2.6} />
  </Svg>
);

export const IconSparkle = (p: IconProps) => (
  <Svg {...p}>
    <path d="M16 4c1 6 3 8 9 9-6 1-8 3-9 9-1-6-3-8-9-9 6-1 8-3 9-9z" fill={A} />
    <path d="M25 21c.4 2 1 2.6 3 3-2 .4-2.6 1-3 3-.4-2-1-2.6-3-3 2-.4 2.6-1 3-3z" fill={LT} />
  </Svg>
);

export const IconGithub = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 26c-5 1.5-5-2.5-7-3m14 6v-3.9a3.4 3.4 0 00-.9-2.6c3.1-.4 6.4-1.5 6.4-6.9a5.4 5.4 0 00-1.5-3.7 5 5 0 00-.1-3.7s-1.2-.4-3.8 1.4a13.3 13.3 0 00-6.8 0C9.7 5.8 8.5 6.2 8.5 6.2a5 5 0 00-.1 3.7A5.4 5.4 0 006.9 13.6c0 5.4 3.3 6.5 6.4 6.9a3.4 3.4 0 00-.9 2.6V29" />
  </Svg>
);
