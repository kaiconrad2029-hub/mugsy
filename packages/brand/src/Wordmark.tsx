import { MugHelperAvatar } from "./MugHelperAvatar";
import type { MugState, MugVariant } from "./mugs";

/** Logo lock-up: terracotta mug + rounded "Muggo" wordmark. */
export function MuggoWordmark({
  size = 40,
  variant = "terracotta",
  state = "idle",
  className = "",
}: {
  size?: number;
  variant?: MugVariant;
  state?: MugState;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center ${className}`} style={{ gap: size * 0.05 }}>
      <MugHelperAvatar variant={variant} state={state} size={size * 0.78} fit="tight" title="Muggo logo" />
      <span
        className="font-display font-black tracking-tight text-ink"
        style={{ fontSize: size * 0.62, lineHeight: 1 }}
      >
        Mug<span className="text-accent">go</span>
      </span>
    </span>
  );
}
