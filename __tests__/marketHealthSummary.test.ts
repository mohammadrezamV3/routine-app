import { describe, it, expect } from "vitest";
import { diagnoseProvider, isBreakerNoise, lastRealFailure, failureSummaryFor, type RealFailure } from "@/lib/marketData/healthSummary";

const rec = (provider: string, reason: string, at: number, status: number | null = null): RealFailure => ({ provider, status, reason, at });

describe("isBreakerNoise", () => {
  it("flags circuit-open and upstream-busy messages only", () => {
    expect(isBreakerNoise("dukascopy request failed: circuit open: dukascopy")).toBe(true);
    expect(isBreakerNoise("upstream busy: binance")).toBe(true);
    expect(isBreakerNoise("dukascopy http 429")).toBe(false);
    expect(isBreakerNoise(null)).toBe(false);
  });
});

describe("lastRealFailure", () => {
  it("returns the newest real failure of the provider and skips breaker noise", () => {
    const records = [
      rec("dukascopy", "dukascopy http 429", 1000, 429),
      rec("dukascopy", "dukascopy request failed: circuit open: dukascopy", 3000),
      rec("dukascopy", "dukascopy http 503", 2000, 503),
      rec("binance", "binance http 451", 4000, 451),
    ];
    expect(lastRealFailure(records, "dukascopy")).toEqual({ status: 503, reason: "dukascopy http 503", at: 2000 });
    expect(lastRealFailure(records, "okx")).toBeNull();
  });

  it("returns null when only breaker noise was recorded", () => {
    expect(lastRealFailure([rec("dukascopy", "circuit open: dukascopy", 1)], "dukascopy")).toBeNull();
  });
});

describe("diagnoseProvider", () => {
  const open = { state: "open" as const, reopensInSec: 17 };

  it("ok probe keeps the breaker view and has no failure", () => {
    const d = diagnoseProvider({ ok: true, status: null, error: null, at: 10, breaker: { state: "closed", reopensInSec: null }, lastReal: null });
    expect(d).toEqual({ kind: "ok", status: null, reason: null, lastRealAt: null, breaker: { state: "closed", reopensInSec: null } });
  });

  it("circuit open shows the last real status, reason and time, plus reopen countdown", () => {
    const d = diagnoseProvider({
      ok: false,
      status: null,
      error: "dukascopy request failed: circuit open: dukascopy",
      at: 50,
      breaker: open,
      lastReal: { status: 429, reason: "dukascopy http 429 Bot blocked", at: 1234 },
    });
    expect(d.kind).toBe("circuit_open");
    expect(d.status).toBe(429);
    expect(d.reason).toBe("dukascopy http 429 Bot blocked");
    expect(d.lastRealAt).toBe(1234);
    expect(d.breaker).toEqual(open);
  });

  it("circuit open without any recorded real error leaves reason empty", () => {
    const d = diagnoseProvider({ ok: false, status: null, error: "circuit open: binance", at: 50, breaker: open, lastReal: null });
    expect(d).toMatchObject({ kind: "circuit_open", status: null, reason: null, lastRealAt: null });
  });

  it("a real failure is reported as failed with the probe time", () => {
    const d = diagnoseProvider({ ok: false, status: 403, error: "binance http 403", at: 77, breaker: { state: "closed", reopensInSec: null }, lastReal: null });
    expect(d).toEqual({ kind: "failed", status: 403, reason: "binance http 403", lastRealAt: 77, breaker: { state: "closed", reopensInSec: null } });
  });
});

describe("failureSummaryFor", () => {
  it("names the Dukascopy fallback source when Dukascopy is down", () => {
    const codes = failureSummaryFor(
      [{ provider: "dukascopy", ok: false, quality: null }],
      [{ symbol: "EURUSD", tf: "1m", ok: true, source: "OANDA", quality: { stairStep: false } }],
    );
    expect(codes).toEqual(["dukascopy_down:OANDA"]);
  });
});
