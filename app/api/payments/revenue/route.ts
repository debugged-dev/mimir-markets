/**
 * GET /api/payments/revenue — live payment earnings across Mimir's paid
 * endpoints (premium price oracle, oracle-as-a-service, council reasoning).
 *
 * Powers the /revenue dashboard. Durable: reads the Neon payments_v2 ledger
 * (falls back to an in-memory buffer when no DB is configured). The x402
 * settlements on Stellar remain the ultimate record.
 *
 * Query parameters:
 * - `offset` (optional): canonical base-10 integer in `0..10000` (default `0`).
 * - `limit` (optional): canonical base-10 integer in `1..100` (default `25`).
 * Non-canonical values (e.g. `25abc`, `1e3`, leading zeros, whitespace) or
 * out-of-range values return `400` (`invalid_request`) instead of clamping.
 *
 * Each revenue row is bound to the canonical purchased-resource digest that
 * was paid for, so the dashboard can attribute earnings per resource and the
 * ledger can prove a payment was consumed against the request it bought.
 */

import { getRevenueSummary } from "@/lib/paid-revenue";
import { apiError } from "@/lib/api/errors";
import { authorizeRequest } from "@/lib/api/policy";
import {
  parseNonNegativeIntegerParam,
  parsePositiveIntegerParam,
} from "@/lib/server/api-validation";

export const dynamic = "force-dynamic";

const DEFAULT_OFFSET = 0;
const MAX_OFFSET = 10_000;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  return "unknown";
}

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const rawOffset = url.searchParams.get("offset");
  const rawLimit = url.searchParams.get("limit");

  let offset = DEFAULT_OFFSET;
  if (rawOffset !== null) {
    const parsedOffset = parseNonNegativeIntegerParam(rawOffset);
    if (parsedOffset === null || parsedOffset > MAX_OFFSET) {
      const err = apiError(
        "invalid_request",
        `offset must be an integer between 0 and ${MAX_OFFSET}`,
        { field: "offset" },
      );
      return Response.json(err.body, {
        status: err.status,
        headers: { ...err.headers, "cache-control": "no-store" },
      });
    }
    offset = parsedOffset;
  }

  let limit = DEFAULT_LIMIT;
  if (rawLimit !== null) {
    const parsedLimit = parsePositiveIntegerParam(rawLimit);
    if (parsedLimit === null || parsedLimit > MAX_LIMIT) {
      const err = apiError(
        "invalid_request",
        `limit must be an integer between 1 and ${MAX_LIMIT}`,
        { field: "limit" },
      );
      return Response.json(err.body, {
        status: err.status,
        headers: { ...err.headers, "cache-control": "no-store" },
      });
    }
    limit = parsedLimit;
  }

  const auth = await authorizeRequest("public_read", {
    route: "/api/payments/revenue",
    ip: clientIp(req),
  });
  if (!auth.allowed && auth.error) {
    // Over-limit callers get the tier's 429 (including its rate-limit
    // headers) straight from the policy layer.
    return Response.json(auth.error.body, { status: auth.error.status, headers: auth.error.headers });
  }

  const summary = await getRevenueSummary(limit, offset);
  return new Response(JSON.stringify(summary), {
    headers: {
      "content-type": "application/json",
      // Served from the edge between refreshes: the dashboard polls this every few
      // seconds and every uncached hit was a function invocation running four
      // aggregates over payments_v2. 10s of staleness on a counter is invisible.
      "cache-control": "s-maxage=10, stale-while-revalidate=30",
    },
  });
}
