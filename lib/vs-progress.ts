/**
 * Pure lifecycle-step derivation for the VS detail page `ProgressBar`.
 *
 * Step indices:
 *   -1 -> hidden (`cancelled`)
 *    0 -> Created (`open`, or unknown fallback)
 *    1 -> Accepted (`accepted`, before deadline)
 *    2 -> Verifying (`accepted`, at or past deadline, not yet resolved)
 *    3 -> Proven (`resolved`)
 */

export const VS_PROGRESS_STEP_COUNT = 4;

export type VsProgressStepIndex = -1 | 0 | 1 | 2 | 3;

export interface VsProgressStepInput {
  canonicalState: string;
  /** Market deadline as a Unix timestamp in seconds. */
  deadline?: number | null;
  /** Current time as a Unix timestamp in seconds. Defaults to `Math.floor(Date.now() / 1000)`. */
  nowSec?: number;
  /** Optional design-preview step override (0–3). Ignored for cancelled markets or invalid values. */
  visualStepIndex?: number | null;
}

/**
 * Returns true when `deadline` is a valid positive Unix timestamp (seconds)
 * and `nowSec` is at or past it (`nowSec >= deadline`).
 */
export function isDeadlineReached(
  deadline: number | null | undefined,
  nowSec: number = Math.floor(Date.now() / 1000),
): boolean {
  if (
    typeof deadline !== "number" ||
    !Number.isFinite(deadline) ||
    deadline <= 0
  ) {
    return false;
  }
  if (typeof nowSec !== "number" || !Number.isFinite(nowSec)) {
    return false;
  }
  return nowSec >= deadline;
}

/**
 * Derive the canonical progress bar step index from market state and deadline.
 * Returns `-1` when the progress bar must be hidden (`cancelled`).
 */
export function deriveVsProgressStep({
  canonicalState,
  deadline,
  nowSec = Math.floor(Date.now() / 1000),
  visualStepIndex = null,
}: VsProgressStepInput): VsProgressStepIndex {
  if (canonicalState === "cancelled") {
    return -1;
  }

  const stepIndexFromState: VsProgressStepIndex =
    canonicalState === "open"
      ? 0
      : canonicalState === "accepted"
        ? isDeadlineReached(deadline, nowSec)
          ? 2
          : 1
        : canonicalState === "resolved"
          ? 3
          : 0;

  if (
    typeof visualStepIndex === "number" &&
    Number.isInteger(visualStepIndex) &&
    visualStepIndex >= 0 &&
    visualStepIndex < VS_PROGRESS_STEP_COUNT
  ) {
    return visualStepIndex as VsProgressStepIndex;
  }

  return stepIndexFromState;
}
