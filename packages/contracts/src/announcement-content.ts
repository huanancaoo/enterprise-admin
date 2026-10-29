import { z } from "zod"

// 公告固定引用平台文件版本；文件改名或覆盖不能改变已保存内容。
export const AnnouncementResourceReferenceSchema = z.strictObject({
  fileId: z.uuid(),
  versionId: z.uuid(),
})
