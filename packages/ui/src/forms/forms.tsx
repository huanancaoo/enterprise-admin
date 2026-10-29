import { useId, type ComponentProps, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "../components/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../components/dialog"
import { LoaderCircle } from "lucide-react"
import { cn } from "cn"

export function FilterBar({
  children,
  onApply,
  pending = false,
}: {
  children: ReactNode
  onApply: () => void
  pending?: boolean
}) {
  const { t } = useTranslation("common")
  return (
    <form
      aria-label={t("filters")}
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault()
        onApply()
      }}
    >
      {/* 筛选请求进行中仍要能改条件；禁用输入会打断正在输入的名称。 */}
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </form>
  )
}

export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  onSubmit,
  pending = false,
  error,
  submitLabel,
  submitDisabled = false,
  finalFocus,
  onOpenChangeComplete,
  contentClassName,
  contentTabIndex,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  children: ReactNode
  onSubmit: () => void
  pending?: boolean
  error?: string
  submitLabel?: string
  submitDisabled?: boolean
  finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"]
  onOpenChangeComplete?: (open: boolean) => void
  contentClassName?: ComponentProps<typeof DialogContent>["className"]
  contentTabIndex?: ComponentProps<typeof DialogContent>["tabIndex"]
}) {
  const { t } = useTranslation("common")
  const formId = useId()
  return (
    <Dialog
      open={open}
      onOpenChangeComplete={onOpenChangeComplete}
      onOpenChange={(value) => {
        if (!pending) onOpenChange(value)
      }}
    >
      <DialogContent
        showCloseButton={false}
        finalFocus={finalFocus}
        className={cn(
          "max-h-[calc(100svh-2rem)] overflow-y-auto",
          contentClassName
        )}
        tabIndex={contentTabIndex}
      >
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{title}</DialogTitle>
          <DialogDescription className="leading-relaxed wrap-anywhere">
            {description}
          </DialogDescription>
        </DialogHeader>
        <form
          id={formId}
          aria-busy={pending}
          onSubmit={(event) => {
            // Portal 中的独立表单会沿 React 树冒泡；它的提交不能保存外层业务草稿。
            if (event.target !== event.currentTarget) return
            event.preventDefault()
            onSubmit()
          }}
        >
          <fieldset disabled={pending} className="space-y-4">
            {children}
          </fieldset>
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm wrap-anywhere text-destructive"
            >
              {error}
            </p>
          )}
        </form>
        <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            {t("cancel")}
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={pending || submitDisabled}
          >
            {pending && (
              <LoaderCircle
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            {pending ? t("submitting") : (submitLabel ?? t("save"))}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
