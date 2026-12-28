import { z } from "zod";

const threshold = z.coerce.number().int().min(0).max(1000000);
export const stockSettingsSchema = z.object({
  lowStock: threshold.default(5), outOfStock: threshold.default(0),
  expiryDays: z.coerce.number().int().min(0).max(3650).default(30),
  lowEnabled: z.boolean().default(true), outEnabled: z.boolean().default(true), expiryEnabled: z.boolean().default(false),
}).refine((v) => v.lowStock >= v.outOfStock, { message: "Low-stock threshold must be at least the out-of-stock threshold." });
export const receiptSettingsSchema = z.object({
  paperSize: z.enum(["80mm", "58mm", "A4"]).default("80mm"),
  footer: z.string().max(500).default(""), showLogo: z.boolean().default(true),
  showTax: z.boolean().default(true), showCashier: z.boolean().default(true),
});
export const notificationSettingsSchema = z.object({
  system: z.boolean().default(true), updates: z.boolean().default(true), offers: z.boolean().default(false),
  dailySummary: z.boolean().default(false), dailyTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("18:00"),
  criticalStock: z.boolean().default(false), unsyncedDevices: z.boolean().default(false),
  timezone: z.string().min(1).max(80).default("Africa/Dar_es_Salaam").refine((v) => { try { new Intl.DateTimeFormat("en", { timeZone: v }); return true; } catch { return false; } }, "Choose a valid time zone."),
});
export const profileSettingsSchema = z.object({
  business_name: z.string().trim().min(1).max(200), business_address: z.string().max(1000),
  phone: z.string().max(100), additional_phones: z.string().max(300),
  business_email: z.union([z.email(), z.literal("")]), tax_registration_number: z.string().max(100),
  currency: z.string().regex(/^[A-Z]{3}$/, "Use a three-letter currency code, such as TZS."),
  receipt_header: z.string().max(500),
});
export const locationSchema = z.object({
  id: z.uuid().optional(), name: z.string().trim().min(1).max(200), address: z.string().max(1000),
  phone: z.string().max(100), active: z.boolean(),
});
export const productThresholdSchema = z.object({
  id: z.uuid(), low_stock_threshold: threshold.nullable(), out_of_stock_threshold: threshold.nullable(),
  expiry_warning_days: z.coerce.number().int().min(0).max(3650).nullable(),
});
export type StockSettings = z.infer<typeof stockSettingsSchema>;
export type ReceiptSettings = z.infer<typeof receiptSettingsSchema>;
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;
export function resolveStockThresholds(product: { low_stock_threshold: number | null; out_of_stock_threshold: number | null; expiry_warning_days: number | null }, global: StockSettings) {
  return { lowStock: product.low_stock_threshold ?? global.lowStock, outOfStock: product.out_of_stock_threshold ?? global.outOfStock, expiryDays: product.expiry_warning_days ?? global.expiryDays };
}
export function classifyStock(quantity: number, thresholds: { lowStock: number; outOfStock: number }) {
  return quantity <= thresholds.outOfStock ? "Out of Stock" : quantity <= thresholds.lowStock ? "Low Stock" : "In Stock";
}

export function ownerAlertClock(now: Date, timezone: string, dailyTime: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (name: string) => parts.find((p) => p.type === name)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, due: `${get("hour")}:${get("minute")}` >= dailyTime };
}
