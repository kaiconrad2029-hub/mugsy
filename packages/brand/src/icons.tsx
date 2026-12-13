import type { ReactNode, SVGProps } from "react";

/**
 * Mugsy coffee-house icon set — drawn in the same cartoon style as the mug helpers:
 * chunky espresso outlines, flat coffee colours, a soft shade and a white highlight.
 * Colours are fixed (like stickers) so they read on both the latte and espresso themes.
 * Drawn on a 48×48 grid.
 */

const O = "#2B1D17"; // outline
const SW = 2.6; // outline width
const CREAM = "#F7ECDF";
const CREAM_SH = "#E3CDB5";
const LATTE = "#DDB894";
const LATTE_SH = "#C39A72";
const MOCHA = "#8E5D3D";
const MOCHA_SH = "#6E432A";
const ESP = "#4D3328";
const COFFEE = "#3B2418";
const TERRA = "#E27A36";
const TERRA_SH = "#C25A1B";
const GOLD = "#F4B845";
const GOLD_SH = "#D9952A";
const GLOW = "#FFA54F";
const HI = "#FFFFFF";

type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number; title?: string };

function Svg({ size = 24, title, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      stroke={O}
      strokeWidth={SW}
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

/** small white gloss streak */
const Gloss = ({ d }: { d: string }) => <path d={d} stroke={HI} strokeOpacity={0.6} strokeWidth={2.4} fill="none" />;

/** a coffee bean centred at (x,y) */
const Bean = ({ x, y, r = 5, rot = -30, fill = MOCHA }: { x: number; y: number; r?: number; rot?: number; fill?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <ellipse cx={0} cy={0} rx={r * 0.78} ry={r} fill={fill} />
    <path d={`M0 ${-r * 0.75} C${-r * 0.45} ${-r * 0.25} ${r * 0.45} ${r * 0.25} 0 ${r * 0.75}`} strokeWidth={SW * 0.8} />
  </g>
);

/* ------------------------------------------------------------------ */
/* Navigation                                                           */
/* ------------------------------------------------------------------ */

/** Helper Chat — a frothy speech bubble with three coffee beans */
export const IconChat = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 10h30a5 5 0 015 5v14a5 5 0 01-5 5H22l-8 7v-7H9a5 5 0 01-5-5V15a5 5 0 015-5z" fill={CREAM} />
    <path d="M39 12.5a3 3 0 013 3v13a3 3 0 01-3 3" stroke={CREAM_SH} strokeWidth={3} fill="none" />
    <path d="M9 10h30a5 5 0 015 5v14a5 5 0 01-5 5H22l-8 7v-7H9a5 5 0 01-5-5V15a5 5 0 015-5z" fill="none" />
    <Bean x={14} y={22} r={3.6} />
    <Bean x={24} y={22} r={3.6} fill={TERRA} />
    <Bean x={34} y={22} r={3.6} />
    <Gloss d="M8.5 15v4" />
  </Svg>
);

/** Mug Helpers — a terracotta mug behind a little cream helper mug with glowing eyes */
export const IconMugs = (p: IconProps) => (
  <Svg {...p}>
    <path d="M30 13h3.5a5 5 0 010 10H31" fill="none" />
    <path d="M16 9h16v17a5 5 0 01-5 5h-6a5 5 0 01-5-5z" fill={TERRA} />
    <path d="M27 11h4v15a4 4 0 01-3 4" fill="none" stroke={TERRA_SH} strokeWidth={3} />
    <path d="M16 9h16v17a5 5 0 01-5 5h-6a5 5 0 01-5-5z" fill="none" />
    <path d="M29 26h4.5a5 5 0 010 10H31" fill="none" />
    <path d="M7 20h24v18a6 6 0 01-6 6H13a6 6 0 01-6-6z" fill={CREAM} />
    <path d="M26 22h3v16a4 4 0 01-3 4" fill="none" stroke={CREAM_SH} strokeWidth={3} />
    <path d="M7 20h24v18a6 6 0 01-6 6H13a6 6 0 01-6-6z" fill="none" />
    <ellipse cx={19} cy={20} rx={12} ry={2.6} fill={COFFEE} />
    <rect x={11} y={26} width={16} height={9} rx={4} fill="#2A1712" />
    <path d="M14.5 31.5q1.5-2 3 0M20.5 31.5q1.5-2 3 0" stroke={GLOW} strokeWidth={2} />
    <Gloss d="M10 25v9" />
  </Svg>
);

/** Live Browser & Activity — a browser window with a steaming cup on the page */
export const IconBrowser = (p: IconProps) => (
  <Svg {...p}>
    <rect x={4} y={7} width={40} height={34} rx={6} fill={CREAM} />
    <path d="M4 13a6 6 0 016-6h28a6 6 0 016 6v3H4z" fill={LATTE} />
    <rect x={4} y={7} width={40} height={34} rx={6} fill="none" />
    <path d="M4 16h40" />
    <circle cx={10} cy={11.6} r={1.7} fill={TERRA} strokeWidth={1.6} />
    <circle cx={15.5} cy={11.6} r={1.7} fill={GOLD} strokeWidth={1.6} />
    <circle cx={21} cy={11.6} r={1.7} fill={CREAM} strokeWidth={1.6} />
    <path d="M22 27h2.5a3.2 3.2 0 010 6.4H22" fill="none" />
    <path d="M10 24h13v8a4 4 0 01-4 4h-5a4 4 0 01-4-4z" fill={TERRA} />
    <ellipse cx={16.5} cy={24} rx={6.5} ry={1.6} fill={COFFEE} />
    <path d="M14 21q-1-1.5 0-3M18 21q-1-1.5 0-3" stroke={MOCHA} strokeWidth={2} />
    <path d="M29 24h9M29 29.5h7M29 35h8" stroke={LATTE_SH} strokeWidth={2.6} />
  </Svg>
);
export const IconActivity = IconBrowser;

/** Saved Sites — a key with a coffee-bean bow */
export const IconKeyring = (p: IconProps) => (
  <Svg {...p}>
    <path d="M22 25l17 17M33 36l4-4M37.5 40.5l3.5-3.5" strokeWidth={4.6} stroke={O} />
    <path d="M22 25l17 17M33 36l4-4M37.5 40.5l3.5-3.5" strokeWidth={2} stroke={GOLD} />
    <g transform="translate(16 16) rotate(-40)">
      <ellipse cx={0} cy={0} rx={10} ry={12.5} fill={MOCHA} />
      <path d="M5.5 -8 C 8 -3 8 3 5.5 8" stroke={MOCHA_SH} strokeWidth={3} fill="none" />
      <ellipse cx={0} cy={0} rx={10} ry={12.5} fill="none" />
      <path d="M0 -9.5 C -5 -3.5 5 3.5 0 9.5" />
      <path d="M-5.5 -6v4" stroke={HI} strokeOpacity={0.55} strokeWidth={2.2} />
    </g>
    <circle cx={13} cy={13} r={2.4} fill={CREAM} strokeWidth={2} />
  </Svg>
);

/** Email Setup — a cream envelope sealed with a terracotta coffee-bean wax seal */
export const IconEnvelope = (p: IconProps) => (
  <Svg {...p}>
    <rect x={4} y={10} width={40} height={29} rx={5} fill={CREAM} />
    <path d="M6 35l13-11M42 35L29 24" stroke={CREAM_SH} strokeWidth={2.6} />
    <rect x={4} y={10} width={40} height={29} rx={5} fill="none" />
    <path d="M5.5 12.5L24 27l18.5-14.5" fill={CREAM} />
    <g transform="translate(24 27) rotate(-25)">
      <ellipse cx={0} cy={0} rx={5.6} ry={7} fill={TERRA} />
      <path d="M0 -5.2 C -3 -1.8 3 1.8 0 5.2" />
    </g>
    <Gloss d="M8.5 16v6" />
  </Svg>
);

/** Settings — a hand coffee grinder */
export const IconGear = (p: IconProps) => (
  <Svg {...p}>
    <path d="M24 13V7M24 7h11" strokeWidth={4.6} />
    <path d="M24 13V7M24 7h11" strokeWidth={2} stroke={LATTE_SH} />
    <circle cx={36.5} cy={7} r={3.4} fill={TERRA} strokeWidth={2.2} />
    <path d="M14 17q10-6 20 0v4H14z" fill={LATTE} />
    <path d="M12 21h24v19a3 3 0 01-3 3H15a3 3 0 01-3-3z" fill={MOCHA} />
    <path d="M31 23h3v16a2 2 0 01-2 2" fill="none" stroke={MOCHA_SH} strokeWidth={3} />
    <path d="M12 21h24v19a3 3 0 01-3 3H15a3 3 0 01-3-3z" fill="none" />
    <path d="M11 21h26" strokeWidth={3.2} />
    <rect x={17} y={30} width={14} height={7} rx={2} fill={LATTE} />
    <circle cx={24} cy={33.5} r={1.4} fill={O} stroke="none" />
    <Gloss d="M15.5 25v12" />
  </Svg>
);

/* ------------------------------------------------------------------ */
/* Features                                                             */
/* ------------------------------------------------------------------ */

/** File Organizer — a kraft coffee-bag folder with a bean sticker */
export const IconFolder = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12a4 4 0 014-4h10l4 5h18a4 4 0 014 4v20a4 4 0 01-4 4H8a4 4 0 01-4-4z" fill={LATTE} />
    <path d="M4 20a3 3 0 013-3h34a3 3 0 013 3v17a4 4 0 01-4 4H8a4 4 0 01-4-4z" fill={TERRA} />
    <path d="M40 19.5a2 2 0 012 2V37a3 3 0 01-3 3" fill="none" stroke={TERRA_SH} strokeWidth={3} />
    <path d="M4 20a3 3 0 013-3h34a3 3 0 013 3v17a4 4 0 01-4 4H8a4 4 0 01-4-4z" fill="none" />
    <circle cx={24} cy={29} r={6.4} fill={CREAM} />
    <Bean x={24} y={29} r={3.8} />
    <Gloss d="M8.5 22v6" />
  </Svg>
);

/** Inbox Cleanup — an inbox tray with a letter and a little whisk broom */
export const IconInboxBroom = (p: IconProps) => (
  <Svg {...p}>
    <rect x={11} y={8} width={20} height={16} rx={2.5} fill={CREAM} transform="rotate(-6 21 16)" />
    <path d="M14 13l7 5 7-6" transform="rotate(-6 21 16)" />
    <path d="M4 27l5-8h30l5 8v10a4 4 0 01-4 4H8a4 4 0 01-4-4z" fill={LATTE} />
    <path d="M4 27h11l2.5 4h13l2.5-4h11v10a4 4 0 01-4 4H8a4 4 0 01-4-4z" fill={MOCHA} />
    <path d="M40 29v8a2 2 0 01-2 2" fill="none" stroke={MOCHA_SH} strokeWidth={3} />
    <path d="M4 27h11l2.5 4h13l2.5-4h11v10a4 4 0 01-4 4H8a4 4 0 01-4-4z" fill="none" />
    <path d="M44 4L35 17" strokeWidth={4.6} />
    <path d="M44 4L35 17" strokeWidth={2} stroke={TERRA} />
    <path d="M33 14.5l6 4.2-3.6 6.4-8.4-3.2z" fill={GOLD} />
    <path d="M30.5 20l2 3.4M33.4 21.6l1.4 2.6" strokeWidth={1.6} />
  </Svg>
);

/** Web Helper — a latte-art globe: a cup seen from above, foam continents */
export const IconGlobe = (p: IconProps) => (
  <Svg {...p}>
    <path d="M38 18h3a5 5 0 010 10h-3" fill={CREAM} />
    <circle cx={22} cy={23} r={18} fill={CREAM} />
    <circle cx={22} cy={23} r={13} fill={MOCHA} />
    <path d="M15 14c3 1 3 4 6 4s3 3 0 5-1 4 1 6M27 12.5c-1 2 1 3.5 3 3.5s3.5 2 3.5 4M29 27c2 0 3 2 2 4" stroke={CREAM} strokeWidth={2.8} />
    <circle cx={22} cy={23} r={13} fill="none" />
    <circle cx={22} cy={23} r={18} fill="none" />
    <Gloss d="M9 16a14 14 0 015-6" />
  </Svg>
);

/** Encrypted Saved Logins — a terracotta coffee canister padlock */
export const IconLock = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 21v-6a9 9 0 0118 0v6" strokeWidth={6.4} />
    <path d="M15 21v-6a9 9 0 0118 0v6" strokeWidth={3} stroke={LATTE_SH} />
    <rect x={8} y={20} width={32} height={23} rx={6} fill={TERRA} />
    <path d="M35 22.5a3 3 0 013 3V37a4 4 0 01-4 4" fill="none" stroke={TERRA_SH} strokeWidth={3} />
    <rect x={8} y={20} width={32} height={23} rx={6} fill="none" />
    <rect x={14} y={25.5} width={20} height={12} rx={3} fill={CREAM} />
    <Bean x={24} y={31.5} r={3.6} rot={-20} />
    <Gloss d="M12 24v14" />
  </Svg>
);

/** AI brain / Groq key — a single glossy coffee bean */
export const IconBean = (p: IconProps) => (
  <Svg {...p}>
    <g transform="translate(24 24) rotate(30)">
      <ellipse cx={0} cy={0} rx={13} ry={17} fill={MOCHA} />
      <path d="M8 -12 C 12 -5 12 5 8 12" stroke={MOCHA_SH} strokeWidth={4} fill="none" />
      <ellipse cx={0} cy={0} rx={13} ry={17} fill="none" />
      <path d="M0 -14 C -8 -5 8 5 0 14" strokeWidth={3} />
      <path d="M-7 -8v7" stroke={HI} strokeOpacity={0.55} strokeWidth={2.6} />
    </g>
  </Svg>
);

/** Autonomous Mode — a moka pot that brews on its own */
export const IconMokaPot = (p: IconProps) => (
  <Svg {...p}>
    <path d="M33 13l7 3.5-5 6" fill="none" strokeWidth={4.6} />
    <path d="M33 13l7 3.5-5 6" fill="none" strokeWidth={2} stroke={ESP} />
    <path d="M13 8h18l3 15H10z" fill={CREAM_SH} />
    <path d="M10 8l3-3h18l3 3z" fill={ESP} />
    <path d="M13 8h18l3 15H10z" fill="none" />
    <path d="M8 23h28" strokeWidth={4} />
    <path d="M10 24l-3 15a3 3 0 003 4h24a3 3 0 003-4l-3-15z" fill={CREAM} />
    <path d="M31.5 26l2.5 13a2 2 0 01-2 2.5" fill="none" stroke={CREAM_SH} strokeWidth={3} />
    <path d="M10 24l-3 15a3 3 0 003 4h24a3 3 0 003-4l-3-15z" fill="none" />
    <circle cx={22} cy={33} r={3.6} fill={TERRA} strokeWidth={2.2} />
    <path d="M18 3q-1.5-1.5 0-3M23 3q-1.5-1.5 0-3" stroke={MOCHA} strokeWidth={2} transform="translate(0 0)" />
    <Gloss d="M13 27l-1.5 9" />
  </Svg>
);

/** High-risk checks — a takeaway cup wearing a "hot!" warning badge */
export const IconHotCup = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 12h22l-3 31H13z" fill={CREAM} />
    <path d="M11 22h20l-1.2 12H12.2z" fill={TERRA} />
    <path d="M27 13l-2.6 28" stroke={CREAM_SH} strokeWidth={3} />
    <path d="M10 12h22l-3 31H13z" fill="none" />
    <path d="M11 22h20M12.2 34h17.6" />
    <path d="M8 8h26v4H8z" fill={ESP} />
    <path d="M12 8l2-3h14l2 3" fill={ESP} />
    <path d="M36 21l9 16H27z" fill={GOLD} strokeLinejoin="round" />
    <path d="M36 27v4" strokeWidth={2.8} />
    <circle cx={36} cy={34.3} r={0.6} fill={O} strokeWidth={2.2} />
  </Svg>
);

/** Dry-Run Preview — a magnifying glass inspecting a bean ("taste test") */
export const IconTaste = (p: IconProps) => (
  <Svg {...p}>
    <path d="M30 30l11 11" strokeWidth={7} />
    <path d="M30 30l11 11" strokeWidth={3.4} stroke={TERRA} />
    <circle cx={20} cy={20} r={14} fill={CREAM} />
    <circle cx={20} cy={20} r={10} fill="#FFF8F0" />
    <Bean x={20} y={20} r={6} rot={-25} />
    <circle cx={20} cy={20} r={14} fill="none" />
    <path d="M10.5 15a10 10 0 014-4.5" stroke={HI} strokeOpacity={0.7} strokeWidth={2.4} />
  </Svg>
);
export const IconEye = IconTaste;

/** Token Saver — a coffee-shop tip jar full of coins and a bean */
export const IconTipJar = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 12h24v3l2 4v20a4 4 0 01-4 4H14a4 4 0 01-4-4V19l2-4z" fill="#E9F1F2" />
    <circle cx={18} cy={35} r={4.4} fill={GOLD} strokeWidth={2.2} />
    <circle cx={28} cy={36} r={4.4} fill={GOLD} strokeWidth={2.2} />
    <circle cx={23} cy={29} r={4.4} fill={GOLD} strokeWidth={2.2} />
    <path d="M16.5 35h3M26.5 36h3M21.5 29h3" stroke={GOLD_SH} strokeWidth={1.6} />
    <Bean x={31} y={27} r={3.4} rot={30} />
    <path d="M12 12h24v3l2 4v20a4 4 0 01-4 4H14a4 4 0 01-4-4V19l2-4z" fill="none" />
    <rect x={10} y={6} width={28} height={6} rx={2} fill={TERRA} />
    <path d="M14.5 21v14" stroke={HI} strokeOpacity={0.8} strokeWidth={2.4} />
  </Svg>
);
export const IconSteam = IconTipJar;

/** Fresh cup with a sparkle — "new chat" / something new */
export const IconSparkle = (p: IconProps) => (
  <Svg {...p}>
    <path d="M27 22h3.5a5 5 0 010 10H28" fill="none" />
    <path d="M7 19h22v15a7 7 0 01-7 7h-8a7 7 0 01-7-7z" fill={CREAM} />
    <path d="M24 21h3v13a5 5 0 01-4 5" fill="none" stroke={CREAM_SH} strokeWidth={3} />
    <path d="M7 19h22v15a7 7 0 01-7 7h-8a7 7 0 01-7-7z" fill="none" />
    <ellipse cx={18} cy={19} rx={11} ry={2.6} fill={COFFEE} />
    <path d="M36 3c.8 4.4 2.6 6.2 7 7-4.4.8-6.2 2.6-7 7-.8-4.4-2.6-6.2-7-7 4.4-.8 6.2-2.6 7-7z" fill={GOLD} strokeWidth={2.2} />
    <path d="M15 15q-1.5-2 0-4M21 15q-1.5-2 0-4" stroke={MOCHA} strokeWidth={2} />
    <Gloss d="M11 24v9" />
  </Svg>
);

/** Plain cup — replaces the ☕ emoji in text */
export const IconCup = (p: IconProps) => (
  <Svg {...p}>
    <path d="M30 19h3.5a5.5 5.5 0 010 11H31" fill="none" />
    <path d="M8 16h24v16a8 8 0 01-8 8h-8a8 8 0 01-8-8z" fill={TERRA} />
    <path d="M27 18h3v14a6 6 0 01-5 6" fill="none" stroke={TERRA_SH} strokeWidth={3} />
    <path d="M8 16h24v16a8 8 0 01-8 8h-8a8 8 0 01-8-8z" fill="none" />
    <ellipse cx={20} cy={16} rx={12} ry={2.8} fill={COFFEE} />
    <path d="M16 11q-1.5-2.5 0-5M22 11q-1.5-2.5 0-5" stroke={MOCHA} strokeWidth={2.2} />
    <path d="M6 43h28" strokeWidth={3} />
    <Gloss d="M12 21v10" />
  </Svg>
);

/* ------------------------------------------------------------------ */
/* Actions & small UI                                                   */
/* ------------------------------------------------------------------ */

/** Stop — a terracotta stop sign */
export const IconStop = (p: IconProps) => (
  <Svg {...p}>
    <path d="M17 5h14l12 12v14L31 43H17L5 31V17z" fill={TERRA} />
    <path d="M38 19v11L29.5 38.5" fill="none" stroke={TERRA_SH} strokeWidth={3} />
    <path d="M17 5h14l12 12v14L31 43H17L5 31V17z" fill="none" />
    <rect x={17} y={17} width={14} height={14} rx={3} fill={CREAM} />
  </Svg>
);

/** Send — a paper plane folded from kraft paper */
export const IconSend = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 22L44 5 33 42 22 30z" fill={CREAM} />
    <path d="M22 30l22-25-15 30z" fill={LATTE} />
    <path d="M22 30l1 12 6-7" fill={LATTE_SH} />
    <path d="M4 22L44 5 33 42 22 30zM22 30L44 5" fill="none" />
  </Svg>
);

export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M24 9v30M9 24h30" strokeWidth={9} />
    <path d="M24 9v30M9 24h30" strokeWidth={4.4} stroke={TERRA} />
  </Svg>
);

/** Check — a terracotta badge with a cream tick */
export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={24} cy={24} r={18} fill={TERRA} />
    <path d="M37 16a16 16 0 01-13 24" fill="none" stroke={TERRA_SH} strokeWidth={3.4} />
    <circle cx={24} cy={24} r={18} fill="none" />
    <path d="M15 24.5l6 6 12-13" strokeWidth={7} />
    <path d="M15 24.5l6 6 12-13" strokeWidth={3.4} stroke={CREAM} />
  </Svg>
);

export const IconX = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13 13l22 22M35 13L13 35" strokeWidth={9} />
    <path d="M13 13l22 22M35 13L13 35" strokeWidth={4.4} stroke={LATTE} />
  </Svg>
);

export const IconChevron = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 11l13 13-13 13" strokeWidth={8} />
    <path d="M18 11l13 13-13 13" strokeWidth={3.8} stroke={LATTE} />
  </Svg>
);

/** Download — an arrow dripping into a cup */
export const IconDownload = (p: IconProps) => (
  <Svg {...p}>
    <path d="M24 4v17M17 15l7 7 7-7" strokeWidth={8} />
    <path d="M24 4v17M17 15l7 7 7-7" strokeWidth={3.8} stroke={TERRA} />
    <path d="M33 30h3a4.5 4.5 0 010 9h-3" fill="none" />
    <path d="M9 27h26v9a8 8 0 01-8 8H17a8 8 0 01-8-8z" fill={CREAM} />
    <path d="M30 29h3v7a6 6 0 01-5 6" fill="none" stroke={CREAM_SH} strokeWidth={3} />
    <path d="M9 27h26v9a8 8 0 01-8 8H17a8 8 0 01-8-8z" fill="none" />
    <ellipse cx={22} cy={27} rx={13} ry={2.6} fill={COFFEE} />
  </Svg>
);

/** Trash — a knock box with an old paper cup */
export const IconTrash = (p: IconProps) => (
  <Svg {...p}>
    <path d="M25 6l10 2.5-2 9.5-9-1z" fill={CREAM} transform="rotate(12 30 12)" />
    <path d="M23 9h11" transform="rotate(12 30 12)" stroke={TERRA} strokeWidth={3} />
    <path d="M9 17h30l-3 23a4 4 0 01-4 3.5H16a4 4 0 01-4-3.5z" fill={MOCHA} />
    <path d="M34 19.5l-2.6 20a2.5 2.5 0 01-2.4 2" fill="none" stroke={MOCHA_SH} strokeWidth={3} />
    <path d="M9 17h30l-3 23a4 4 0 01-4 3.5H16a4 4 0 01-4-3.5z" fill="none" />
    <path d="M7 17h34" strokeWidth={4} />
    <path d="M19 24v13M29 24v13" stroke={MOCHA_SH} strokeWidth={2.6} />
    <path d="M14.5 23l1.6 12" stroke={HI} strokeOpacity={0.45} strokeWidth={2.2} />
  </Svg>
);

/** Shield / caution (kept for compatibility) → hot cup */
export const IconShield = IconHotCup;

/* ------------------------------------------------------------------ */
/* Theme switcher                                                       */
/* ------------------------------------------------------------------ */

/** Light — a golden morning sun */
export const IconSun = (p: IconProps) => (
  <Svg {...p}>
    <path d="M24 3v6M24 39v6M3 24h6M39 24h6M9 9l4.2 4.2M34.8 34.8L39 39M9 39l4.2-4.2M34.8 13.2L39 9" strokeWidth={6.4} />
    <path d="M24 3v6M24 39v6M3 24h6M39 24h6M9 9l4.2 4.2M34.8 34.8L39 39M9 39l4.2-4.2M34.8 13.2L39 9" strokeWidth={2.8} stroke={GOLD} />
    <circle cx={24} cy={24} r={11} fill={GOLD} />
    <path d="M32 19a10 10 0 01-9 14" fill="none" stroke={GOLD_SH} strokeWidth={3} />
    <circle cx={24} cy={24} r={11} fill="none" />
    <path d="M18 21a7 7 0 013.5-4" stroke={HI} strokeOpacity={0.7} strokeWidth={2.4} />
  </Svg>
);

/** Dark — a sleepy crescent moon and a star */
export const IconMoon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M30 6a18 18 0 1012 30A15 15 0 0130 6z" fill={CREAM} />
    <path d="M38 35a15 15 0 01-20 4" fill="none" stroke={CREAM_SH} strokeWidth={3.2} />
    <path d="M30 6a18 18 0 1012 30A15 15 0 0130 6z" fill="none" />
    <path d="M38 8c.5 2.6 1.6 3.7 4.2 4.2-2.6.5-3.7 1.6-4.2 4.2-.5-2.6-1.6-3.7-4.2-4.2 2.6-.5 3.7-1.6 4.2-4.2z" fill={GOLD} strokeWidth={2} />
    <path d="M14 18a12 12 0 016-7" stroke={HI} strokeOpacity={0.6} strokeWidth={2.4} />
  </Svg>
);

/** System — a little monitor with Mugsy's glowing eyes */
export const IconMonitor = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 36l-2 6h16l-2-6" fill={LATTE} />
    <path d="M13 43h22" strokeWidth={3.4} />
    <rect x={4} y={6} width={40} height={30} rx={5} fill={LATTE} />
    <rect x={9} y={11} width={30} height={20} rx={4} fill="#2A1712" />
    <path d="M17 23q2.5-3.5 5 0M26 23q2.5-3.5 5 0" stroke={GLOW} strokeWidth={2.6} />
    <rect x={4} y={6} width={40} height={30} rx={5} fill="none" />
  </Svg>
);

/** Code / GitHub link — a cup wearing a </> sleeve */
export const IconGithub = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 10h24l-3 33H13z" fill={ESP} />
    <path d="M11.4 20h21.2l-1.3 14H12.7z" fill={CREAM} />
    <path d="M11.4 20h21.2l-1.3 14H12.7z" fill="none" />
    <path d="M10 10h24l-3 33H13z" fill="none" />
    <path d="M8 6h28v4H8z" fill={MOCHA} />
    <path d="M18.5 24l-3 3 3 3M25.5 24l3 3-3 3M23 23l-2 8" strokeWidth={2} />
  </Svg>
);
