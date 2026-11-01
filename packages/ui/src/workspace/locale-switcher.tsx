import { useId } from "react"
import { useTranslation } from "react-i18next"
import { localeMeta, supportedLocales } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { Field, FieldLabel } from "../components/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../components/dropdown-menu"
import { Button } from "../components/button"
import { ChevronDownIcon, GlobeIcon } from "lucide-react"
import { cn } from "cn"

export type LocaleSwitcherProps = {
  variant?: "dropdown" | "icon" | "select" | "submenu"
  align?: "start" | "end" | "center"
  className?: string
  onLocaleSelect?: () => void
}

export function LocaleSwitcher({
  variant = "dropdown",
  align = "end",
  className,
  onLocaleSelect,
}: LocaleSwitcherProps = {}) {
  const { t, i18n } = useTranslation("common")
  const locale = useUiLocale()
  const id = useId()
  const selectLocale = (value: string) => {
    onLocaleSelect?.()
    void i18n.changeLanguage(value)
  }

  if (variant === "submenu") {
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger className={className}>
          <GlobeIcon aria-hidden="true" />
          <span>{t("language")}</span>
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup
            value={locale}
            onValueChange={(value) => {
              if (value) selectLocale(value)
            }}
          >
            {supportedLocales.map((value) => (
              <DropdownMenuRadioItem key={value} value={value} closeOnClick>
                {localeMeta[value].label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    )
  }

  if (variant === "select") {
    return (
      <Field
        orientation="horizontal"
        className={cn("w-fit max-w-full", className)}
      >
        <FieldLabel htmlFor={id}>{t("language")}</FieldLabel>
        <Select
          value={locale}
          items={Object.fromEntries(
            supportedLocales.map((value) => [value, localeMeta[value].label])
          )}
          onValueChange={(value) => {
            if (value !== null) selectLocale(value)
          }}
        >
          <SelectTrigger id={id} className="min-w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent aria-label={t("language")}>
            {supportedLocales.map((value) => (
              <SelectItem key={value} value={value}>
                {localeMeta[value].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    )
  }

  const isIconOnly = variant === "icon"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size={isIconOnly ? "icon-sm" : "sm"}
            className={cn("cursor-pointer", className)}
            aria-label={t("language")}
          />
        }
      >
        <GlobeIcon
          className="size-4 shrink-0"
          data-icon={isIconOnly ? undefined : "inline-start"}
          aria-hidden="true"
        />
        {!isIconOnly && <span>{localeMeta[locale].label}</span>}
        {!isIconOnly && (
          <ChevronDownIcon
            className="size-3.5 shrink-0 opacity-60"
            data-icon="inline-end"
            aria-hidden="true"
          />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align}>
        <DropdownMenuRadioGroup
          value={locale}
          onValueChange={(value) => {
            if (value) selectLocale(value)
          }}
        >
          {supportedLocales.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              {localeMeta[value].label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
