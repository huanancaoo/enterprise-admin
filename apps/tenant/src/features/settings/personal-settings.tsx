import { Link } from "@tanstack/react-router"
import { AdminPage } from "@tenaro/ui/layout"
import {
  PersonalAvatarSettings,
  PersonalSecuritySettings,
} from "@tenaro/ui/auth"
import { useEffect, useId, useState } from "react"
import { useForm } from "@tanstack/react-form"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { useAuthenticatedSession } from "@tenaro/ui/auth"
import { z } from "zod"
import {
  ApiClientError,
  getMyPreferencesOptions,
  getOrganizationAccess,
  getOrganizationAccessOptions,
  localeSettingsKeys,
  organizationKeys,
  updateMyPreferences,
} from "@tenaro/api-client"
import { SupportedLocaleSchema } from "@tenaro/contracts/locale"
import { localeMeta } from "@tenaro/i18n"
import { useUiLocale } from "@tenaro/i18n/react"
import { Button } from "@tenaro/ui/components/button"
import { ArrowRightIcon } from "lucide-react"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@tenaro/ui/components/field"
import { authClient } from "@/lib/auth-client"
import { LocaleSelect } from "@/components/locale-select"
const personalLocaleSchema = z.object({
  preferredLocale: SupportedLocaleSchema.nullable(),
})

export function PersonalLocaleSettingsRoute() {
  const { t, i18n } = useTranslation(["settings", "common", "identity"])
  const session = useAuthenticatedSession()!
  const locale = useUiLocale()
  const queryClient = useQueryClient()
  const personalPreferencesKey = localeSettingsKeys.personal(session.user.id)
  const preferences = useQuery(getMyPreferencesOptions(session.user.id))
  const activeOrganization = useQuery({
    queryKey: ["auth", "active-organization"],
    retry: false,
    queryFn: async () => {
      const result = await authClient.organization.getFullOrganization()
      if (result.error) throw new Error(result.error.message)
      return result.data?.id ?? null
    },
  })
  const activeAccess = useQuery({
    ...getOrganizationAccessOptions(activeOrganization.data ?? ""),
    enabled: Boolean(activeOrganization.data),
  })
  const id = useId()
  const [submitError, setSubmitError] = useState<string>()
  const [saved, setSaved] = useState(false)
  const form = useForm({
    defaultValues: {
      preferredLocale: preferences.data?.data.preferredLocale ?? null,
    },
    validators: { onSubmit: personalLocaleSchema },
    onSubmit: async ({ value, formApi }) => {
      if (!preferences.data) return
      setSubmitError(undefined)
      setSaved(false)
      if (
        value.preferredLocale === null &&
        (activeOrganization.isPending || activeOrganization.isError)
      ) {
        // 固定个人偏好不依赖组织目录；继承选择须先确认组织，失败时尚未保存。
        setSubmitError(t("saveError"))
        return
      }
      let result
      try {
        result = await updateMyPreferences({
          preferredLocale: value.preferredLocale,
          expectedVersion: preferences.data.data.version,
        })
      } catch (error) {
        if (
          error instanceof ApiClientError &&
          error.body.code === "VERSION_CONFLICT"
        ) {
          setSubmitError(t("versionConflict"))
          // 版本读回前保持提交锁定，下一次写入必须使用最新版本并保留当前草稿。
          await queryClient.invalidateQueries({
            queryKey: personalPreferencesKey,
          })
        } else {
          setSubmitError(t("saveError"))
        }
        return
      }

      const organizationId = activeOrganization.data
      // 无组织时的继承来自服务端平台设置，不能固化为某一种默认语言。
      let nextLocale = result.data.effectiveLocale
      let nextSource = result.data.effectiveLocaleSource
      if (organizationId && value.preferredLocale === null) {
        try {
          await queryClient.invalidateQueries({
            queryKey: organizationKeys.access(organizationId),
          })
          const access = await getOrganizationAccess(organizationId)
          queryClient.setQueryData(
            organizationKeys.access(organizationId),
            access
          )
          nextLocale = access.data.effectiveLocale
          nextSource = access.data.effectiveLocaleSource
        } catch {
          queryClient.setQueryData(personalPreferencesKey, result)
          setSubmitError(t("localeRefreshError"))
          setSaved(true)
          return
        }
      } else if (organizationId && value.preferredLocale) {
        queryClient.setQueryData(
          organizationKeys.access(organizationId),
          (
            current:
              Awaited<ReturnType<typeof getOrganizationAccess>> | undefined
          ) =>
            current
              ? {
                  ...current,
                  data: {
                    ...current.data,
                    effectiveLocale: value.preferredLocale,
                    effectiveLocaleSource: "user" as const,
                  },
                }
              : current
        )
      }
      queryClient.setQueryData(personalPreferencesKey, {
        ...result,
        data: {
          ...result.data,
          effectiveLocale: nextLocale,
          effectiveLocaleSource: nextSource,
        },
      })
      await i18n.changeLanguage(nextLocale)
      formApi.reset({ preferredLocale: value.preferredLocale })
      setSaved(true)
    },
  })
  useEffect(() => {
    if (!preferences.data || form.state.isDirty) return
    form.reset({ preferredLocale: preferences.data.data.preferredLocale })
  }, [form, form.state.isDirty, preferences.data])
  if (preferences.isPending)
    return (
      <AdminPage title={t("personalSettings")} contentWidth="form">
        <p role="status" className="text-sm text-muted-foreground">
          {t("common:loading")}
        </p>
      </AdminPage>
    )
  if (preferences.error)
    return (
      <AdminPage title={t("personalSettings")} contentWidth="form">
        <p role="alert" className="text-sm text-destructive">
          {t("loadError")}
        </p>
      </AdminPage>
    )
  const source = preferences.data.data.preferredLocale
    ? "user"
    : (activeAccess.data?.data.effectiveLocaleSource ?? "platform")
  const sourceTranslationKeys = {
    request: "sourceRequest",
    user: "sourceUser",
    organization: "sourceOrganization",
    platform: "sourcePlatform",
  } as const

  return (
    <AdminPage title={t("personalSettings")} contentWidth="form">
      <Link
        to="/app/settings/login-events"
        search={{ page: 1, pageSize: 20 }}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {t("personalLoginEvents")}
        <ArrowRightIcon className="size-4 rtl:rotate-180" aria-hidden="true" />
      </Link>
      <PersonalAvatarSettings client={authClient} />
      <PersonalSecuritySettings client={authClient} />
      <div className="rounded-xl border bg-card p-4 text-sm shadow-sm sm:p-5">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-1">
            <dt className="font-medium">{t("effectiveLanguage")}</dt>
            <dd>{localeMeta[locale].label}</dd>
          </div>
          <div className="min-w-0 space-y-1">
            <dt className="font-medium">{t("languageSource")}</dt>
            <dd className="text-muted-foreground">
              {t(
                sourceTranslationKeys[
                  source as keyof typeof sourceTranslationKeys
                ]
              )}
            </dd>
          </div>
        </dl>
      </div>
      {/* 提交锁定须订阅表单状态，字段的局部更新不会重绘整张表单。 */}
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
            <fieldset disabled={isSubmitting} className="contents">
              <FieldGroup>
                <form.Field name="preferredLocale">
                  {(field) => {
                    const invalid =
                      field.state.meta.isTouched && !field.state.meta.isValid
                    return (
                      <Field data-invalid={invalid}>
                        <FieldLabel htmlFor={`${id}-locale`}>
                          {t("language")}
                        </FieldLabel>
                        <FieldDescription>
                          {t("followOrganization")}
                        </FieldDescription>
                        <LocaleSelect
                          id={`${id}-locale`}
                          label={t("language")}
                          value={field.state.value ?? "__inherit__"}
                          inheritLabel={t("followOrganization")}
                          invalid={invalid}
                          disabled={isSubmitting}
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
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t("saving") : t("save")}
              </Button>
            </fieldset>
          </form>
        )}
      </form.Subscribe>
    </AdminPage>
  )
}
