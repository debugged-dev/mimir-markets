import assert from "node:assert/strict";
import test from "node:test";
import {
  deriveVsProgressStep,
  isDeadlineReached,
  VS_PROGRESS_STEP_COUNT,
} from "@/lib/vs-progress";

const DEADLINE = 1_800_000_000;

test("deriveVsProgressStep maps canonical states before deadline", () => {
  assert.equal(VS_PROGRESS_STEP_COUNT, 4);
  assert.equal(
    deriveVsProgressStep({ canonicalState: "open", deadline: DEADLINE, nowSec: DEADLINE - 60 }),
    0,
  );
  assert.equal(
    deriveVsProgressStep({ canonicalState: "accepted", deadline: DEADLINE, nowSec: DEADLINE - 1 }),
    1,
  );
  assert.equal(
    deriveVsProgressStep({ canonicalState: "resolved", deadline: DEADLINE, nowSec: DEADLINE - 60 }),
    3,
  );
  assert.equal(
    deriveVsProgressStep({ canonicalState: "cancelled", deadline: DEADLINE, nowSec: DEADLINE - 60 }),
    -1,
  );
});

test("deriveVsProgressStep advances accepted markets to Verifying at and after deadline", () => {
  // 1 second before deadline -> still Accepted (step 1)
  assert.equal(
    deriveVsProgressStep({ canonicalState: "accepted", deadline: DEADLINE, nowSec: DEADLINE - 1 }),
    1,
  );
  // Exact deadline boundary -> Verifying (step 2)
  assert.equal(
    deriveVsProgressStep({ canonicalState: "accepted", deadline: DEADLINE, nowSec: DEADLINE }),
    2,
  );
  // Past deadline -> Verifying (step 2)
  assert.equal(
    deriveVsProgressStep({ canonicalState: "accepted", deadline: DEADLINE, nowSec: DEADLINE + 300 }),
    2,
  );
  // Open market past deadline stays on Created (step 0), not Verifying
  assert.equal(
    deriveVsProgressStep({ canonicalState: "open", deadline: DEADLINE, nowSec: DEADLINE + 300 }),
    0,
  );
  // Resolved market past deadline stays on Proven (step 3)
  assert.equal(
    deriveVsProgressStep({ canonicalState: "resolved", deadline: DEADLINE, nowSec: DEADLINE + 300 }),
    3,
  );
  // Cancelled market stays hidden (-1) even past deadline or with visualStepIndex
  assert.equal(
    deriveVsProgressStep({
      canonicalState: "cancelled",
      deadline: DEADLINE,
      nowSec: DEADLINE + 300,
      visualStepIndex: 2,
    }),
    -1,
  );
});

test("deriveVsProgressStep handles missing/invalid deadlines and visualStepIndex overrides", () => {
  // Missing, zero, negative, or non-finite deadlines never trigger Verifying
  assert.equal(isDeadlineReached(undefined, DEADLINE), false);
  assert.equal(isDeadlineReached(null, DEADLINE), false);
  assert.equal(isDeadlineReached(0, DEADLINE), false);
  assert.equal(isDeadlineReached(-100, DEADLINE), false);
  assert.equal(isDeadlineReached(Number.NaN, DEADLINE), false);
  assert.equal(isDeadlineReached(DEADLINE, Number.NaN), false);

  assert.equal(
    deriveVsProgressStep({ canonicalState: "accepted", deadline: null, nowSec: DEADLINE }),
    1,
  );
  assert.equal(
    deriveVsProgressStep({ canonicalState: "accepted", deadline: 0, nowSec: DEADLINE }),
    1,
  );

  // Valid design-preview visualStepIndex overrides canonical state
  assert.equal(
    deriveVsProgressStep({
      canonicalState: "open",
      deadline: DEADLINE,
      nowSec: DEADLINE - 60,
      visualStepIndex: 2,
    }),
    2,
  );

  // Out-of-range or non-integer visualStepIndex falls back to derived state
  assert.equal(
    deriveVsProgressStep({
      canonicalState: "accepted",
      deadline: DEADLINE,
      nowSec: DEADLINE + 10,
      visualStepIndex: 4,
    }),
    2,
  );
  assert.equal(
    deriveVsProgressStep({
      canonicalState: "accepted",
      deadline: DEADLINE,
      nowSec: DEADLINE - 10,
      visualStepIndex: -1,
    }),
    1,
  );
  assert.equal(
    deriveVsProgressStep({
      canonicalState: "accepted",
      deadline: DEADLINE,
      nowSec: DEADLINE - 10,
      visualStepIndex: 1.5,
    }),
    1,
  );

  // Unknown canonical state falls back to step 0
  assert.equal(
    deriveVsProgressStep({ canonicalState: "unknown", deadline: DEADLINE, nowSec: DEADLINE + 10 }),
    0,
  );
});
