export const platformAnnouncementKeys = {
  manage: (userId: string) => ["platform", userId, "announcements"] as const,
  inbox: (userId: string) =>
    ["platform", userId, "announcement-inbox"] as const,
}
