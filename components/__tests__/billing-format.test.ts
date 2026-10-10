import { describe, expect, it } from "vitest";
import {
  formatAmount,
  formatInterval,
  stripeAmountDivisor,
} from "@/components/billing/format";

describe("formatAmount", () => {
  it("divides two-decimal currencies by 100", () => {
    expect(formatAmount(1200, "usd", "en-US")).toBe("$12.00");
  });

  it("uses whole units for zero-decimal currencies", () => {
    expect(stripeAmountDivisor("jpy")).toBe(1);
    expect(formatAmount(1200, "jpy", "en-US")).toBe("¥1,200");
    expect(formatAmount(5000, "KRW", "en-US")).toBe("₩5,000");
  });

  it("uses thousandths for three-decimal currencies", () => {
    expect(stripeAmountDivisor("kwd")).toBe(1000);
    // Intl separates the code with a non-breaking space.
    expect(formatAmount(1500, "kwd", "en-US")).toMatch(/^KWD\s1\.500$/);
  });

  it("shows a dash when the amount or currency is missing", () => {
    expect(formatAmount(null, "usd")).toBe("—");
    expect(formatAmount(100, null)).toBe("—");
  });
});

describe("formatInterval", () => {
  it("describes one-time and recurring prices", () => {
    expect(formatInterval({ interval: null, intervalCount: null })).toBe(
      "one-time",
    );
    expect(formatInterval({ interval: "month", intervalCount: 1 })).toBe(
      "per month",
    );
    expect(formatInterval({ interval: "month", intervalCount: 3 })).toBe(
      "every 3 months",
    );
  });
});
