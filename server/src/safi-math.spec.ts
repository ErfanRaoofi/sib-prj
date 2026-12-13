import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeSafi, purchaseProfit } from "./safi-math.ts";

describe("computeSafi", () => {
  it("pays the cargo owner gross minus commission, costs, and advance", () => {
    const result = computeSafi({
      type: "consignment",
      commissionRate: 8,
      partnerShare: 0,
      freight: 2_000_000,
      unloading: 500_000,
      scaleFee: 150_000,
      tip: 200_000,
      advance: 5_000_000,
      paidOut: 0,
      gross: 64_200_000,
    });
    assert.equal(result.commission, 5_136_000);
    assert.equal(result.payable, 51_214_000);
    assert.equal(result.remaining, 51_214_000);
  });

  it("pays the partner their share after house deductions and advance", () => {
    const result = computeSafi({
      type: "partnership",
      commissionRate: 10,
      partnerShare: 50,
      freight: 5_000,
      unloading: 0,
      scaleFee: 0,
      tip: 0,
      advance: 2_500,
      paidOut: 1_000,
      gross: 100_000,
    });
    assert.equal(result.commission, 10_000);
    assert.equal(result.netAfterHouse, 85_000);
    assert.equal(result.partnerShareAmount, 42_500);
    assert.equal(result.payable, 40_000);
    assert.equal(result.remaining, 39_000);
  });

  it("does not produce an owner safi for an outright purchase", () => {
    const result = computeSafi({
      type: "purchase",
      commissionRate: 8,
      partnerShare: 0,
      freight: 1_000,
      unloading: 0,
      scaleFee: 0,
      tip: 0,
      advance: 0,
      paidOut: 0,
      gross: 50_000,
    });
    assert.equal(result.applicable, false);
    assert.equal(result.payable, 0);
  });
});

describe("purchaseProfit", () => {
  it("subtracts allocated purchase cost from sales", () => {
    assert.equal(purchaseProfit(4_000_000, 160, 18_500, 1_330_000, 1000), 4_000_000 - 2_960_000 - 212_800);
  });
});
