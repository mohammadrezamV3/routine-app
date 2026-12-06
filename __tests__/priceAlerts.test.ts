import { describe, expect, it } from "vitest";
import { canTriggerAgain, evaluateAlert, ALERT_MIN_GAP_MS } from "@/lib/marketData/alerts";
import { parseAlertCreate, parseAlertPatch } from "@/lib/marketData/alertInput";

describe("evaluateAlert", () => {
  it("crossUp", () => {
    const a = { condition: "crossUp" as const, price: 1.1 };
    expect(evaluateAlert(a, 1.09, 1.1)).toBe(true);
    expect(evaluateAlert(a, 1.09, 1.12)).toBe(true);
    expect(evaluateAlert(a, 1.1, 1.12)).toBe(false);
    expect(evaluateAlert(a, 1.12, 1.09)).toBe(false);
    expect(evaluateAlert(a, null, 1.12)).toBe(false);
  });
  it("crossDown", () => {
    const a = { condition: "crossDown" as const, price: 1.1 };
    expect(evaluateAlert(a, 1.12, 1.1)).toBe(true);
    expect(evaluateAlert(a, 1.12, 1.09)).toBe(true);
    expect(evaluateAlert(a, 1.1, 1.09)).toBe(false);
    expect(evaluateAlert(a, 1.09, 1.12)).toBe(false);
  });
  it("cross either way", () => {
    const a = { condition: "cross" as const, price: 100 };
    expect(evaluateAlert(a, 99, 101)).toBe(true);
    expect(evaluateAlert(a, 101, 99)).toBe(true);
    expect(evaluateAlert(a, 101, 102)).toBe(false);
  });
  it("above/below", () => {
    expect(evaluateAlert({ condition: "above", price: 10 }, null, 10)).toBe(true);
    expect(evaluateAlert({ condition: "above", price: 10 }, null, 9.9)).toBe(false);
    expect(evaluateAlert({ condition: "below", price: 10 }, null, 10)).toBe(true);
    expect(evaluateAlert({ condition: "below", price: 10 }, null, 10.1)).toBe(false);
  });
  it("NaN price never fires", () => {
    expect(evaluateAlert({ condition: "above", price: 10 }, null, NaN)).toBe(false);
  });
});

describe("canTriggerAgain", () => {
  const now = 1_000_000_000_000;
  it("once is always allowed", () => expect(canTriggerAgain({ once: true, lastTriggeredAt: now }, now)).toBe(true));
  it("repeating needs 15 min gap", () => {
    expect(canTriggerAgain({ once: false, lastTriggeredAt: null }, now)).toBe(true);
    expect(canTriggerAgain({ once: false, lastTriggeredAt: now - ALERT_MIN_GAP_MS + 1 }, now)).toBe(false);
    expect(canTriggerAgain({ once: false, lastTriggeredAt: new Date(now - ALERT_MIN_GAP_MS) }, now)).toBe(true);
  });
});

describe("alert input validation", () => {
  it("accepts a valid body", () => {
    const r = parseAlertCreate({ symbol: "eurusd", condition: "crossUp", price: 1.1, note: " hi " });
    expect(r.ok && r.data).toMatchObject({ symbol: "EURUSD", price: 1.1, note: "hi", once: true });
  });
  it("rejects bad input", () => {
    expect(parseAlertCreate({ symbol: "NOPE", condition: "cross", price: 1 }).ok).toBe(false);
    expect(parseAlertCreate({ symbol: "EURUSD", condition: "x", price: 1 }).ok).toBe(false);
    expect(parseAlertCreate({ symbol: "EURUSD", condition: "cross", price: -1 }).ok).toBe(false);
    expect(parseAlertCreate({ symbol: "EURUSD", condition: "cross", price: "abc" }).ok).toBe(false);
    expect(parseAlertCreate({ symbol: "EURUSD", condition: "cross", price: 1, note: "x".repeat(141) }).ok).toBe(false);
  });
  it("patch", () => {
    expect(parseAlertPatch({}).ok).toBe(false);
    expect(parseAlertPatch({ active: "yes" }).ok).toBe(false);
    expect(parseAlertPatch({ active: false, note: null }).ok).toBe(true);
  });
});
