import { useParams } from "@tanstack/react-router"
import { AdminPage } from "@tenaro/ui/layout"
import { useEffect, useId, useState } from "react"
import { useForm } from "@tanstack/react-form"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { z } from "zod"
import {
  ApiClientError,
  getOrganizationSettingsOptions,
  localeSettingsKeys,
  updateOrganizationSettings,
} from "@tenaro/api-client"
import { SupportedLocaleSchema } from "@tenaro/contracts/locale"
import { Button } from "@tenaro/ui/components/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@tenaro/ui/components/field"
import { LocaleSelect } from "@/components/locale-select"
import { getOrganizationSettingsPermissionsOptions } from "@/features/organization/organization-settings-permissions"
const organizationLocaleSchema = z.object({
  defaultLocale: SupportedLocaleSchema.nullable(),
})

export function OrganizationLocaleSettingsRoute({
  organizationId,
}: {
  organizationId: string
}) {
  const { t } = useTranslation(["settings", "common"])
  const queryClient = useQueryClient()
  const settings = useQuery(getOrganizationSettingsOptions(organizationId))
  const permissions = useQuery(
    getOrganizationSettingsPermissionsOptions(organizationId)
  )
  const id = useId()
  const [submitError, setSubmitError] = useState<string>()
  const [saved, setSaved] = useState(false)
  const form = useForm({
    // 权限查询完成后的重绘不能把已加载值清空，默认值须与服务端快照一致。
    defaultValues: { defaultLocale: settings.data?.data.defaultLocale ?? null },
    validators: { onSubmit: organizationLocaleSchema },
    onSubmit: async ({ value, formApi }) => {
      if (!settings.data) return
      setSubmitError(undefined)
      setSaved(false)
      try {
        const result = await updateOrganizationSettings(organizationId, {
          defaultLocale: value.defaultLocale,
          expectedVersion: settings.data.data.version,
        })
        queryClient.setQueryData(
          localeSettingsKeys.organization(organizationId),
          result
        )
        await queryClient.invalidateQueries({
          queryKey: ["organizations", organizationId, "access"],
        })
        formApi.reset({ defaultLocale: value.defaultLocale })
        setSaved(true)
      } catch (error) {
        if (
          error instanceof ApiClientError &&
          error.body.code === "VERSION_CONFLICT"
        ) {
          setSubmitError(t("versionConflict"))
          // 错误提示不代表版本读回完成，不能提前开放下一次提交。
          await queryClient.invalidateQueries({
            queryKey: localeSettingsKeys.organization(organizationId),
          })
        } else if (error instanceof ApiClientError && error.status === 403) {
          setSubmitError(t("permissionDenied"))
        } else {
          setSubmitError(t("saveError"))
        }
      }
    },
  })
  useEffect(() => {
    if (!settings.data || form.state.isDirty) return
    form.reset({ defaultLocale: settings.data.data.defaultLocale })
  }, [form, form.state.isDirty, settings.data])

  if (settings.isPending || permissions.isPending)
    return (
      <AdminPage title={t("organizationSettings")} contentWidth="form">
        <p role="status" className="text-sm text-muted-foreground">
          {t("common:loading")}
        </p>
      </AdminPage>
    )
  if (settings.error || permissions.error) {
    const error = settings.error ?? permissions.error
    return (
      <AdminPage title={t("organizationSettings")} contentWidth="form">
        <p role="alert" className="text-sm text-destructive">
          {error instanceof ApiClientError && error.status === 403
            ? t("permissionDenied")
            : t("loadError")}
        </p>
      </AdminPage>
    )
  }
  const canUpdate = permissions.data?.canUpdate === true
  return (
    <AdminPage title={t("organizationSettings")} contentWidth="form">
      {!canUpdate && (
        <p className="rounded-lg bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          {t("readOnly")}
        </p>
      )}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void form.handleSubmit()
            }}
            className="space-y-6 rounded-xl border bg-card p-4 shadow-sm sm:p-6"
            aria-busy={isSubmitting}
          >
            <fieldset
              disabled={isSubmitting || !canUpdate}
              className="contents"
            >
              <FieldGroup>
                <form.Field name="defaultLocale">
                  {(field) => {
                    const invalid =
                      field.state.meta.isTouched && !field.state.meta.isValid
                    return (
                      <Field data-invalid={invalid}>
                        <FieldLabel htmlFor={`${id}-locale`}>
                          {t("language")}
                        </FieldLabel>
                        <FieldDescription>
                          {t("followPlatform")}
                        </FieldDescription>
                        <LocaleSelect
                          id={`${id}-locale`}
                          label={t("language")}
                          value={field.state.value ?? "__inherit__"}
                          inheritLabel={t("followPlatform")}
                          invalid={invalid}
                          disabled={isSubmitting || !canUpdate}
                          onBlur={field.handleBlur}
                          onChange={(value) =>
                            field.handleChange(
                              value === null || value === "__inherit__"
                                ? null
                                : SupportedLocaleSchema.parse(value)
                            )
                          }
                        />
                        {invalid && (
                          <FieldError errors={field.state.meta.errors} />
                        )}
                      </Field>
                    )
                  }}
                </form.Field>
              </FieldGroup>
              {submitError && (
                <p role="alert" className="text-sm text-destructive">
                  {submitError}
                </p>
              )}
              {saved && (
                <p role="status" className="text-sm text-muted-foreground">
                  {t("saved")}
                </p>
              )}
              {canUpdate && (
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? t("saving") : t("save")}
                </Button>
              )}
            </fieldset>
          </form>
        )}
      </form.Subscribe>
    </AdminPage>
  )
}

export function OrganizationLocaleSettingsPage() {
  const { organizationId } = useParams({
    from: "/app/organizations/$organizationId/settings",
  })
  return <OrganizationLocaleSettingsRoute organizationId={organizationId} />
}
