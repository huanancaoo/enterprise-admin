import { http, HttpResponse } from "msw"
import { AnnouncementInboxQuerySchema } from "@tenaro/contracts/platform-announcements"

export function createEmptyPlatformAnnouncementInboxHandler() {
  return http.get("*/api/v1/platform/announcement-inbox", ({ request }) => {
    const query = AnnouncementInboxQuerySchema.parse(
      Object.fromEntries(new URL(request.url).searchParams)
    )
    return HttpResponse.json({
      items: [],
      total: 0,
      unreadCount: 0,
      page: query.page,
      pageSize: query.pageSize,
    })
  })
}
