import { useId, type CSSProperties } from "react";
import { mugInfo, type EyeShape, type MugState, type MugVariant } from "./mugs";

/**
 * <MugHelperAvatar variant="classic-cream" state="thinking" size={96} />
 *
 * The mug itself is the original illustration (PNG with a blank visor).
 * The eyes are live SVG drawn on top of the visor, so they can blink,
 * glance around and morph between expressions:
 *
 *   idle · listening · thinking · reading · working · waiting · happy · error · sleepy
 *
 * Every eye shape is the same 4-curve path, so the browser can smoothly
 * morph one into another (CSS `d` transition; browsers without it just swap).
 * Motion lives in packages/brand/theme.css and respects prefers-reduced-motion.
 */

type P = [number, number];
/** start point + 4 cubic segments (3 points each) = 13 points, in visor-height units */
type Shape = P[];

const blob = (w: number, top: number, bottom: number, k = 0.62): Shape => [
  [-w, 0],
  [-w, -top * k], [-w * k, -top], [0, -top],
  [w * k, -top], [w, -top * k], [w, 0],
  [w, bottom * k], [w * k, bottom], [0, bottom],
  [-w * k, bottom], [-w, bottom * k], [-w, 0],
];

/** ^ shaped crescent (happy) */
const crescent = (w: number, rise: number, drop: number, t: number): Shape => [
  [-w, drop],
  [-w * 0.86, -rise * 0.3], [-w * 0.5, -rise], [0, -rise],
  [w * 0.5, -rise], [w * 0.86, -rise * 0.3], [w, drop],
  [w * 0.86 - t * 0.7, -rise * 0.3 + t * 0.95], [w * 0.45, -rise + t * 1.25], [0, -rise + t * 1.25],
  [-w * 0.45, -rise + t * 1.25], [-w * 0.86 + t * 0.7, -rise * 0.3 + t * 0.95], [-w, drop],
];

const SHAPES: Record<EyeShape, Shape> = {
  happy: crescent(0.2, 0.12, 0.1, 0.075),
  pill: blob(0.115, 0.2, 0.2, 0.86),
  pillWide: blob(0.135, 0.2, 0.2, 0.86),
  round: blob(0.155, 0.165, 0.165, 0.6),
  slit: blob(0.23, 0.058, 0.058, 0.92),
};

// expression-only shapes
const SMALL = blob(0.1, 0.11, 0.11, 0.6);
const WIDE = blob(0.165, 0.2, 0.2, 0.62);
const LIDDED = blob(0.16, 0.07, 0.115, 0.82); // flat top = heavy lids, for reading
const FOCUS = blob(0.13, 0.12, 0.13, 0.86);
const SLEEPY = blob(0.2, 0.03, 0.045, 0.95);
const WORRIED = blob(0.16, 0.075, 0.1, 0.85);
const LOOK_DOWN = blob(0.14, 0.13, 0.16, 0.66);

interface Eye {
  shape: Shape;
  dx: number;
  dy: number;
  rot: number;
}
const eye = (shape: Shape, dx = 0, dy = 0, rot = 0): Eye => ({ shape, dx, dy, rot });

function expression(state: MugState, rest: [EyeShape, EyeShape]): [Eye, Eye] {
  switch (state) {
    case "listening":
      return [eye(LOOK_DOWN, -0.03, 0.07), eye(LOOK_DOWN, -0.03, 0.07)];
    case "thinking":
      return [eye(SMALL, 0.09, -0.12), eye(SMALL, 0.09, -0.12)];
    case "reading":
      return [eye(LIDDED, -0.05, 0.06), eye(LIDDED, -0.05, 0.06)];
    case "working":
      return [eye(FOCUS, 0, 0.02), eye(FOCUS, 0, 0.02)];
    case "waiting":
      return [eye(WIDE, 0, -0.03), eye(WIDE, 0, -0.03)];
    case "happy":
      return [eye(SHAPES.happy, 0, -0.01), eye(SHAPES.happy, 0, -0.01)];
    case "error":
      return [eye(WORRIED, 0.01, 0.05, -16), eye(WORRIED, -0.01, 0.05, 16)];
    case "sleepy":
      return [eye(SLEEPY, 0, 0.09), eye(SLEEPY, 0, 0.09)];
    case "idle":
    default:
      return [eye(SHAPES[rest[0]]), eye(SHAPES[rest[1]])];
  }
}

const toPath = (s: Shape, u: number) => {
  const f = (p: P) => `${(p[0] * u).toFixed(2)} ${(p[1] * u).toFixed(2)}`;
  return `M${f(s[0])}C${f(s[1])} ${f(s[2])} ${f(s[3])}C${f(s[4])} ${f(s[5])} ${f(s[6])}C${f(s[7])} ${f(s[8])} ${f(s[9])}C${f(s[10])} ${f(s[11])} ${f(s[12])}Z`;
};

const EYE_CORE = "#FFA54F";

export interface MugHelperAvatarProps {
  variant?: MugVariant;
  state?: MugState;
  size?: number | string;
  className?: string;
  /** accessible label; defaults to the mug's name + what it's doing */
  title?: string;
  /**
   * "shelf" (default): square box, every mug bottom-aligned at the same scale — good for rows of mugs.
   * "tight": box hugs the mug itself, `size` = height — use next to text (logos, labels) so it centres properly.
   */
  fit?: "shelf" | "tight";
}

export function MugHelperAvatar({
  variant = "classic-cream",
  state = "idle",
  size = 96,
  className,
  title,
  fit = "shelf",
}: MugHelperAvatarProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const m = mugInfo(variant);
  const [vx, vy, vw, vh] = m.visor;
  const u = vh; // eye geometry is expressed in visor-height units
  const eyeY = (m.eyes[0][1] + m.eyes[1][1]) / 2;
  const eyes = expression(state, m.rest);
  const inset = 5;
  const label = title ?? `${m.name} helper (${state})`;
  const [bx, by, bw, bh] = m.bounds;
  const pad = 3;
  const tight = fit === "tight";
  const viewBox = tight ? `${bx - pad} ${by - pad} ${bw + pad * 2} ${bh + pad * 2}` : "0 0 300 300";
  const height = size;
  const width = tight && typeof size === "number" ? (size * (bw + pad * 2)) / (bh + pad * 2) : size;

  return (
    <svg
      viewBox={viewBox}
      width={width}
      height={height}
      role="img"
      aria-label={label}
      className={`mug-avatar mug-s-${state} ${className ?? ""}`}
    >
      <defs>
        <clipPath id={`${uid}-visor`}>
          <rect x={vx + inset} y={vy + inset} width={vw - inset * 2} height={vh - inset * 2} rx={(vh - inset * 2) * 0.42} />
        </clipPath>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#FF8A2E" stopOpacity={0.55} />
          <stop offset="55%" stopColor="#E0611C" stopOpacity={0.18} />
          <stop offset="100%" stopColor="#E0611C" stopOpacity={0} />
        </radialGradient>
        <filter id={`${uid}-eyeglow`} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur in="SourceGraphic" stdDeviation={u * 0.05} result="b" />
          <feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 0.55 0 0 0  0 0 0.2 0 0  0 0 0 1.3 0" result="halo" />
          <feMerge>
            <feMergeNode in="halo" />
            <feMergeNode in="halo" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g className="mug-body">
        <image href={m.src} x={0} y={0} width={300} height={300} className="mug-art" />

        <g clipPath={`url(#${uid}-visor)`}>
          <ellipse className="mug-visor-glow" cx={vx + vw / 2} cy={eyeY} rx={vw * 0.55} ry={vh * 0.62} fill={`url(#${uid}-glow)`} />
          <g className="mug-eyes" filter={`url(#${uid}-eyeglow)`}>
            {eyes.map((e, i) => {
              const cx = m.eyes[i][0] + e.dx * u;
              const cy = eyeY + e.dy * u;
              const d = toPath(e.shape, u);
              return (
                <g key={i} className="mug-eye-pos" style={{ transform: `translate(${cx}px, ${cy}px) rotate(${e.rot}deg)` }}>
                  <g className="mug-eye">
                    <path
                      d={d}
                      style={{ d: `path("${d}")` } as CSSProperties}
                      fill={EYE_CORE}
                      stroke={EYE_CORE}
                      strokeWidth={u * 0.03}
                      strokeLinejoin="round"
                    />
                  </g>
                </g>
              );
            })}
          </g>
        </g>
      </g>
    </svg>
  );
}

export default MugHelperAvatar;
