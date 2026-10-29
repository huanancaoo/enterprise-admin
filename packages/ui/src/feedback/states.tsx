import { useTranslation } from "react-i18next"
import { Button } from "../components/button"
import { Skeleton } from "../components/skeleton"
import { LoaderCircle, ShieldAlert, TriangleAlert } from "lucide-react"

export function LoadingState() {
  const { t } = useTranslation("common")
  return (
    <div
      role="status"
      aria-busy="true"
      className="min-w-0 space-y-5 rounded-xl border bg-card p-6 sm:p-8"
    >
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle
          className="size-4 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
        {t("loading")}
      </p>
      <div className="max-w-xl space-y-3">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  )
}

export function ErrorState({
  onRetry,
  message,
}: {
  onRetry?: () => void
  message?: string
}) {
  const { t } = useTranslation("common")
  return (
    <div className="flex min-w-0 items-start gap-4 rounded-xl border border-destructive/20 bg-card p-6">
      <TriangleAlert
        className="mt-0.5 size-5 shrink-0 text-destructive"
        aria-hidden="true"
      />
      <div className="min-w-0 space-y-4">
        <div role="alert" className="space-y-1.5">
          <h2 className="font-semibold">{t("errorTitle")}</h2>
          <p className="text-sm leading-relaxed wrap-anywhere text-muted-foreground">
            {message ?? t("errorDescription")}
          </p>
        </div>
        {onRetry && (
          <Button variant="outline" onClick={onRetry}>
            {t("retry")}
          </Button>
        )}
      </div>
    </div>
  )
}

export function NotFoundContent() {
  const { t } = useTranslation("common")
  return (
    <section className="mx-auto w-full max-w-lg space-y-3 rounded-xl border bg-card p-8">
      <h2 className="font-heading text-xl font-semibold tracking-tight">
        {t("notFoundTitle")}
      </h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {t("notFoundDescription")}
      </p>
    </section>
  )
}

export function PermissionDeniedState() {
  const { t } = useTranslation("common")
  return (
    <div
      role="alert"
      className="flex min-w-0 items-start gap-4 rounded-xl border bg-card p-6"
    >
      <ShieldAlert
        className="mt-0.5 size-5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <div className="min-w-0 space-y-1.5">
        <h2 className="font-semibold">{t("permissionDenied")}</h2>
        <p className="text-sm leading-relaxed wrap-anywhere text-muted-foreground">
          {t("permissionDescription")}
        </p>
      </div>
    </div>
  )
}
