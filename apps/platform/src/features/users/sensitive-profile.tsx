import { useState } from "react"
import { useForm } from "@tanstack/react-form"
import { useRouter } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { ApiClientError, getPlatformSensitiveProfile } from "@tenaro/api-client"
import {
  PlatformSensitiveProfileSchema,
  SensitiveProfileQuerySchema,
} from "@tenaro/contracts/platform"
import { Button } from "@tenaro/ui/components/button"
import { Textarea } from "@tenaro/ui/components/textarea"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@tenaro/ui/components/field"

export function SensitiveProfile({ userId }: { userId: string }) {
  const { t } = useTranslation("organization")
  const router = useRouter()
  const [email, setEmail] = useState<string>()
  const [failed, setFailed] = useState(false)
  const form = useForm({
    defaultValues: { purpose: "" },
    validators: {
      onSubmit: ({ value }) =>
        SensitiveProfileQuerySchema.safeParse(value).success
          ? undefined
          : {
              fields: { purpose: { message: t("platformReadPurposeInvalid") } },
            },
    },
    onSubmit: async ({ value }) => {
      setEmail(undefined)
      setFailed(false)
      try {
        // 完整邮箱只在本次显式展开内保存，不进入目录 Query Cache 或持久化缓存。
        const profile = PlatformSensitiveProfileSchema.parse(
          (await getPlatformSensitiveProfile(userId, value)).data
        )
        setEmail(profile.email)
      } catch (error) {
        setFailed(true)
        if (
          error instanceof ApiClientError &&
          [401, 403].includes(error.status)
        )
          await router.invalidate()
      }
    },
  })
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(submitting) => (
        <form
          aria-busy={submitting}
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <FieldGroup>
            <form.Field name="purpose">
              {(field) => {
                const invalid =
                  field.state.meta.isTouched && !field.state.meta.isValid
                return (
                  <Field data-invalid={invalid}>
                    <FieldLabel htmlFor="sensitive-purpose">
                      {t("platformReadPurpose")}
                    </FieldLabel>
                    <Textarea
                      id="sensitive-purpose"
                      value={field.state.value}
                      required
                      maxLength={500}
                      disabled={submitting}
                      aria-invalid={invalid}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      onBlur={field.handleBlur}
                    />
                    {invalid && <FieldError errors={field.state.meta.errors} />}
                  </Field>
                )
              }}
            </form.Field>
            <Button variant="secondary" type="submit" disabled={submitting}>
              {t("platformReadFullEmail")}
            </Button>
            {failed && (
              <p
                role="alert"
                className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive"
              >
                {t("platformSensitiveReadFailed")}
              </p>
            )}
            {email && (
              <p
                role="status"
                className="rounded-xl bg-muted px-4 py-3 text-sm break-all"
              >
                <bdi>{email}</bdi>
              </p>
            )}
          </FieldGroup>
        </form>
      )}
    </form.Subscribe>
  )
}
