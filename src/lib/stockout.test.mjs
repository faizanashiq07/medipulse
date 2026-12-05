import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const directory = path.dirname(fileURLToPath(import.meta.url));
const stockoutPath = path.join(directory, "stockout.ts");
const stockoutSource = readFileSync(stockoutPath, "utf8");
const stockoutCode = ts.transpileModule(stockoutSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;
const stockoutModule = new Module(stockoutPath);
stockoutModule.filename = stockoutPath;
stockoutModule.paths = Module._nodeModulePaths(directory);
stockoutModule._compile(stockoutCode, stockoutPath);
const {
  assessStockout,
  applyRedistributionTransfer,
  getAverageDailyConsumption,
  getRedistributionRecommendations,
} = stockoutModule.exports;

const today = new Date("2026-12-05T00:00:00.000Z");

function medicine(overrides = {}) {
  const item = {
    id: "medicine-1",
    name: "Example medicine",
    genericName: "example",
    category: "Antibiotic",
    strength: "250 mg",
    batch: "EX-001",
    expiryDate: "2027-12-01",
    centerId: "centre-a",
    centerName: "Centre A",
    currentStock: 100,
    minStock: 50,
    safetyStock: 40,
    avgDailyConsumption: 10,
    supplier: "Example supplier",
    expectedDeliveryDate: null,
    incomingQuantity: 0,
    history: [70],
    ...overrides,
  };
  if (
    overrides.avgDailyConsumption !== undefined &&
    overrides.history === undefined
  ) {
    item.history = [overrides.avgDailyConsumption * 7];
  }
  return item;
}

test("calculates daily consumption from weekly history", () => {
  const item = medicine({
    avgDailyConsumption: 4,
    history: [70, 140, 210],
  });

  assert.equal(getAverageDailyConsumption(item), 20);
});

test("flags stock that will run out before its scheduled delivery as an estimate", () => {
  const assessment = assessStockout(
    medicine({ expectedDeliveryDate: "2026-12-25" }),
    14,
    today,
  );

  assert.equal(assessment.risk, "high");
  assert.equal(assessment.daysRemaining, 10);
  assert.equal(assessment.confirmedShortage, false);
  assert.equal(assessment.estimatedStockoutDate?.toISOString(), "2026-12-15T00:00:00.000Z");
  assert.match(assessment.reason, /next delivery is 20 days away/);
});

test("classifies imminent stockout as critical even without a scheduled delivery", () => {
  const assessment = assessStockout(
    medicine({ currentStock: 20, expectedDeliveryDate: null }),
    14,
    today,
  );

  assert.equal(assessment.risk, "critical");
  assert.equal(assessment.confirmedShortage, false);
});

test("does not count overdue incoming supply as available stock", () => {
  const assessment = assessStockout(
    medicine({
      currentStock: 100,
      expectedDeliveryDate: "2026-12-01",
      incomingQuantity: 200,
    }),
    14,
    today,
  );

  assert.equal(assessment.deliveryOverdue, true);
  assert.equal(assessment.projectedAtDelivery, null);
  assert.equal(assessment.recommendedQuantity, 240);
  assert.match(assessment.reason, /scheduled delivery is overdue/);
});

test("accounts for an on-time incoming supply when projecting stock after delivery", () => {
  const assessment = assessStockout(
    medicine({
      currentStock: 500,
      expectedDeliveryDate: "2026-12-10",
      incomingQuantity: 200,
    }),
    14,
    today,
  );

  assert.equal(assessment.projectedAtDelivery, 650);
  assert.equal(assessment.risk, "low");
  assert.equal(assessment.confirmedShortage, false);
});

test("distinguishes recorded zero stock from an estimated shortage", () => {
  const assessment = assessStockout(medicine({ currentStock: 0 }), 14, today);

  assert.equal(assessment.risk, "critical");
  assert.equal(assessment.confirmedShortage, true);
  assert.match(assessment.reason, /confirmed stockout/);
});

test("redistribution transfers only genuine surplus and preserves donor reserve", () => {
  const donor = medicine({
    id: "donor",
    centerId: "donor-centre",
    centerName: "Donor Centre",
    currentStock: 170,
    minStock: 120,
    safetyStock: 160,
    avgDailyConsumption: 5,
  });
  const receiver = medicine({
    id: "receiver",
    centerId: "receiver-centre",
    centerName: "Receiver Centre",
    currentStock: 0,
    minStock: 50,
    safetyStock: 40,
    avgDailyConsumption: 5,
  });

  const [recommendation] = getRedistributionRecommendations(
    [donor, receiver],
    14,
    today,
  );

  assert.ok(recommendation);
  assert.equal(recommendation.quantity, 10);
  assert.equal(donor.currentStock - recommendation.quantity, 160);
  assert.equal(
    donor.currentStock - recommendation.quantity >= recommendation.donorReserve,
    true,
  );
  const firstTransfer = applyRedistributionTransfer(
    [donor, receiver],
    recommendation.id,
    14,
    today,
  );
  assert.ok(firstTransfer);
  assert.equal(firstTransfer.inventory.find((item) => item.id === donor.id).currentStock, 160);
  assert.equal(firstTransfer.inventory.find((item) => item.id === receiver.id).currentStock, 10);
  assert.equal(
    applyRedistributionTransfer(firstTransfer.inventory, recommendation.id, 14, today),
    null,
  );
});
