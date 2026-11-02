import { z } from "zod"

export const DailyCountSeriesSchema = z
  .strictObject({
    from: z.iso.date(),
    to: z.iso.date(),
    timeZone: z.literal("UTC"),
    points: z
      .array(
        z.strictObject({ date: z.iso.date(), count: z.number().int().min(0) })
      )
      .length(28),
  })
  .meta({ id: "DailyCountSeries" })

export type DailyCountSeries = z.infer<typeof DailyCountSeriesSchema>
