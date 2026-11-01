export function announcementMediaErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
