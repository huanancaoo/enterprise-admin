import { downloadBlob } from "@tenaro/ui/lib/download-blob"

export function saveAnnouncementResource(reply: {
  data: Blob
  headers: Headers
}) {
  const disposition = reply.headers.get("content-disposition") ?? ""
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1]
  const quoted = /filename="([^"]+)"/i.exec(disposition)?.[1]
  const fileName = encoded ? decodeURIComponent(encoded) : quoted
  if (!fileName) throw new Error("Missing authorized download filename")
  downloadBlob(reply.data, fileName)
}
