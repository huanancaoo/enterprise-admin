import { type ReactNode } from "react"
import { localeMeta } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { DirectionProvider } from "../components/direction"

export function AdminDirectionProvider({ children }: { children: ReactNode }) {
  const locale = useUiLocale()
  return (
    <DirectionProvider direction={localeMeta[locale].direction}>
      {children}
    </DirectionProvider>
  )
}
