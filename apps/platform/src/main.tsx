import { createUiI18n } from "@tenaro/i18n/ui"
import { UiI18nProvider } from "@tenaro/i18n/react"
import { bindWorkspaceRequestLocale } from "@tenaro/admin/auth"
import { configureApiClient } from "@tenaro/api-client"
import { AdminDirectionProvider, ThemeProvider } from "@tenaro/admin/workspace"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@tenaro/ui/globals.css"
import { PlatformRouter } from "./platform-router"

const uiI18n = createUiI18n()
configureApiClient({ baseUrl: window.location.origin })
bindWorkspaceRequestLocale(uiI18n)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <UiI18nProvider instance={uiI18n}>
      <AdminDirectionProvider>
        <ThemeProvider>
          <PlatformRouter />
        </ThemeProvider>
      </AdminDirectionProvider>
    </UiI18nProvider>
  </StrictMode>
)
