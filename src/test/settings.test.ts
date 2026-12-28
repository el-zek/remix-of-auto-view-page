import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyStock, ownerAlertClock, resolveStockThresholds, stockSettingsSchema, receiptSettingsSchema, notificationSettingsSchema } from "../lib/settings-schema";

test("per-product thresholds override global defaults while null inherits", () => {
  const global = stockSettingsSchema.parse({ lowStock: 5, outOfStock: 0, expiryDays: 30 });
  assert.deepEqual(resolveStockThresholds({ low_stock_threshold: 12, out_of_stock_threshold: null, expiry_warning_days: 7 }, global), { lowStock: 12, outOfStock: 0, expiryDays: 7 });
});
test("stock boundaries classify out of stock and low stock inclusively", () => {
  assert.equal(classifyStock(0, { lowStock: 5, outOfStock: 0 }), "Out of Stock");
  assert.equal(classifyStock(5, { lowStock: 5, outOfStock: 0 }), "Low Stock");
  assert.equal(classifyStock(6, { lowStock: 5, outOfStock: 0 }), "In Stock");
});
test("reject negative, fractional and inverted stock thresholds", () => {
  assert.equal(stockSettingsSchema.safeParse({ lowStock: -1 }).success, false);
  assert.equal(stockSettingsSchema.safeParse({ lowStock: 1.5 }).success, false);
  assert.equal(stockSettingsSchema.safeParse({ lowStock: 2, outOfStock: 3 }).success, false);
});
test("receipt sizes support 80mm, 58mm and A4 only", () => {
  for (const paperSize of ["80mm", "58mm", "A4"]) assert.equal(receiptSettingsSchema.parse({ paperSize }).paperSize, paperSize);
  assert.equal(receiptSettingsSchema.safeParse({ paperSize: "100mm" }).success, false);
});
test("evening summary appears at the chosen local time, not before", () => {
  assert.deepEqual(ownerAlertClock(new Date("2026-12-28T14:59:00Z"), "Africa/Dar_es_Salaam", "18:00"), { day: "2026-12-28", due: false });
  assert.deepEqual(ownerAlertClock(new Date("2026-12-28T15:00:00Z"), "Africa/Dar_es_Salaam", "18:00"), { day: "2026-12-28", due: true });
  assert.equal(notificationSettingsSchema.safeParse({ dailyTime: "25:00" }).success, false);
  assert.equal(notificationSettingsSchema.safeParse({ timezone: "Invalid/Zone" }).success, false);
});
