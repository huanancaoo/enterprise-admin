import { AdminPage } from "@tenaro/ui/layout"
import { PermissionDeniedState } from "@tenaro/ui/feedback"
import { useTranslation } from "react-i18next"

export function PlatformHomePage() {
  const { t } = useTranslation("auth")
  return (
    <AdminPage title={t("platformTitle")}>
      <PermissionDeniedState />
    </AdminPage>
  )
}
