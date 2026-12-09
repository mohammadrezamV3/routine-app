import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { symbolIconSpec } from "@/lib/marketData/symbolIcon";
import { MARKET_SYMBOLS } from "@/lib/marketData/catalog";

describe("symbolIconSpec", () => {
  it("forex pair uses two flags", () => {
    expect(symbolIconSpec("EURUSD")).toEqual({ kind: "pair", srcs: ["/images/symbols/flags/eu.svg", "/images/symbols/flags/us.svg"] });
  });
  it("crypto and index", () => {
    expect(symbolIconSpec("BTCUSD").srcs).toEqual(["/images/symbols/crypto/btc.svg"]);
    expect(symbolIconSpec("GER40").srcs).toEqual(["/images/symbols/flags/de.svg"]);
  });
  it("metals, stocks and unknown fall back", () => {
    expect(symbolIconSpec("XAUUSD").kind).toBe("none");
    expect(symbolIconSpec("AAPL").kind).toBe("none");
    expect(symbolIconSpec("NOPE").kind).toBe("none");
  });
  it("every referenced file exists in public", () => {
    for (const s of MARKET_SYMBOLS) {
      for (const src of symbolIconSpec(s.code).srcs) {
        expect(fs.existsSync(path.join(process.cwd(), "public", src)), `${s.code} ${src}`).toBe(true);
      }
    }
  });
});
