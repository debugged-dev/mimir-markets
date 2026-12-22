import assert from "node:assert/strict";
import test from "node:test";

import { GET } from "../../app/api/payments/revenue/route";

function makeRequest(query = ""): Request {
  return new Request(`http://localhost/api/payments/revenue${query}`, {
    headers: { "x-forwarded-for": "198.51.100.42" },
  });
}

test("GET /api/payments/revenue accepts omitted and canonical boundary offset/limit values", async () => {
  for (const query of ["", "?offset=0&limit=1", "?offset=10000&limit=100", "?offset=25&limit=25"]) {
    const res = await GET(makeRequest(query));
    assert.equal(res.status, 200, `expected 200 for ${query || "(no query)"}`);
    assert.equal(res.headers.get("content-type"), "application/json");
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(typeof body, "object");
    assert.ok(body !== null);
  }
});

test("GET /api/payments/revenue rejects non-canonical and out-of-range offset values", async () => {
  for (const badOffset of ["", "25abc", "1e3", "00", "01", "-1", "1.5", "+5", " 5 ", "10001"]) {
    const res = await GET(makeRequest(`?offset=${encodeURIComponent(badOffset)}`));
    assert.equal(res.status, 400, `expected 400 for offset=${JSON.stringify(badOffset)}`);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const body = (await res.json()) as { error?: { code?: string; field?: string } };
    assert.equal(body.error?.code, "invalid_request");
    assert.equal(body.error?.field, "offset");
  }
});

test("GET /api/payments/revenue rejects non-canonical and out-of-range limit values", async () => {
  for (const badLimit of ["", "0", "-5", "25abc", "1e3", "01", "1.5", "+25", " 25 ", "101"]) {
    const res = await GET(makeRequest(`?limit=${encodeURIComponent(badLimit)}`));
    assert.equal(res.status, 400, `expected 400 for limit=${JSON.stringify(badLimit)}`);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const body = (await res.json()) as { error?: { code?: string; field?: string } };
    assert.equal(body.error?.code, "invalid_request");
    assert.equal(body.error?.field, "limit");
  }
});
