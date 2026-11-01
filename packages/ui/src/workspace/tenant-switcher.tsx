import { useId } from "react"
import { useTranslation } from "react-i18next"
import { Field, FieldLabel } from "../components/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/select"

export function TenantSwitcher({
  organizations,
  organizationId,
  onSelect,
  disabled = false,
}: {
  organizations: readonly { id: string; name: string }[]
  organizationId: string | null
  onSelect: (organizationId: string) => void
  disabled?: boolean
}) {
  const { t } = useTranslation("organization")
  const id = useId()
  return (
    <Field className="min-w-0">
      <FieldLabel htmlFor={id}>{t("select")}</FieldLabel>
      <Select
        value={organizationId}
        disabled={disabled || organizations.length === 0}
        items={Object.fromEntries(
          organizations.map((organization) => [
            organization.id,
            organization.name,
          ])
        )}
        onValueChange={(value) => {
          if (value !== null) onSelect(value)
        }}
      >
        <SelectTrigger id={id} className="w-full min-w-0">
          <SelectValue placeholder={t("select")} />
        </SelectTrigger>
        <SelectContent
          aria-label={t("select")}
          className="max-w-[calc(100vw-2rem)]"
        >
          {organizations.map((organization) => (
            <SelectItem
              key={organization.id}
              value={organization.id}
              className="[&>span]:min-w-0 [&>span]:whitespace-normal"
            >
              {organization.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}
