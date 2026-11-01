import { localeMeta } from "@tenaro/i18n"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tenaro/ui/components/select"

export function LocaleSelect({
  id,
  label,
  value,
  onChange,
  inheritLabel,
  invalid,
  onBlur,
  disabled = false,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string | null) => void
  inheritLabel: string
  invalid?: boolean
  onBlur?: () => void
  disabled?: boolean
}) {
  return (
    <Select
      value={value}
      items={{
        __inherit__: inheritLabel,
        ...Object.fromEntries(
          Object.entries(localeMeta).map(([locale, meta]) => [
            locale,
            meta.label,
          ])
        ),
      }}
      onValueChange={onChange}
    >
      <SelectTrigger
        id={id}
        className="w-full sm:max-w-sm"
        onBlur={onBlur}
        aria-invalid={invalid}
        disabled={disabled}
      >
        <SelectValue className="min-w-0 truncate" />
      </SelectTrigger>
      <SelectContent aria-label={label}>
        <SelectItem value="__inherit__">{inheritLabel}</SelectItem>
        {Object.entries(localeMeta).map(([locale, meta]) => (
          <SelectItem key={locale} value={locale}>
            {meta.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
