import { z } from "zod"
import { FileVersionIdSchema } from "@tenaro/contracts/files"

export const fileDetailSearchSchema = z.object({
  versionId: FileVersionIdSchema.optional(),
})
