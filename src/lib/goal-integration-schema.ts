import { z } from "zod";

const label = z.string().max(300);
const quantity = z.number().nonnegative().max(1_000_000);

export const integrationSummarySchema = z.object({
  provider: z.enum(["healthkit", "garmin", "health_connect"]),
  status: z.enum(["disconnected", "connected", "preview_sample", "error"]),
  date: z.iso.date(), sourceLabel: label, steps: quantity.optional(), activeCalories: quantity.optional(),
  sleepHours: z.number().min(0).max(24).optional(), bodyBattery: z.number().int().min(0).max(100).optional(),
  stressLevel: z.enum(["low", "moderate", "high"]).optional(), recoveryLabel: label.optional(),
  workoutPlanned: label.optional(), lastSyncAt: z.iso.datetime({ offset: true }).optional(), note: z.string().max(2000).optional(),
});
