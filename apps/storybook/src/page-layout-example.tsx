import { useId, useRef, useState } from "react"
import { useForm } from "@tanstack/react-form"
import { z } from "zod"
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { AdminPage } from "@tenaro/ui/layout"
import { FormDialog } from "@tenaro/ui/forms"
import { Button } from "@tenaro/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tenaro/ui/components/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tenaro/ui/components/dropdown-menu"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@tenaro/ui/components/field"
import { Input } from "@tenaro/ui/components/input"
import { Textarea } from "@tenaro/ui/components/textarea"

const recordSchema = z.object({
  name: z.string().trim().min(1, "请输入名称"),
  description: z.string(),
  note: z.string(),
})

const fields = [
  { name: "name", label: "名称", multiline: false },
  { name: "description", label: "说明", multiline: true },
  { name: "note", label: "备注", multiline: true },
] as const

const initialRecord = {
  name: "示例记录",
  description: "用于展示主内容区域的排版与信息层级。",
  note: "内容按主题分组，便于阅读和维护。",
}

export function RecordDetailExample({ onBack }: { onBack: () => void }) {
  const [record, setRecord] = useState(initialRecord)
  const [editing, setEditing] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [detailsSource, setDetailsSource] = useState<"menu" | "aside">("aside")
  const [saved, setSaved] = useState(false)
  const fieldId = useId()
  const editRef = useRef<HTMLButtonElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const detailsRef = useRef<HTMLButtonElement>(null)
  const form = useForm({
    defaultValues: record,
    validators: { onSubmit: recordSchema },
    onSubmit: ({ value }) => {
      setRecord(recordSchema.parse(value))
      setEditing(false)
      setSaved(true)
    },
  })

  function openDetails(source: "menu" | "aside") {
    setDetailsSource(source)
    setDetailsOpen(true)
  }

  return (
    <main className="min-h-svh py-6">
      <AdminPage
        title="记录详情"
        back={
          <Button
            variant="ghost"
            size="sm"
            className="-ms-2 text-muted-foreground"
            onClick={onBack}
          >
            <ChevronLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            返回列表
          </Button>
        }
        meta={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              创建于 <time dateTime="2026-10-26">2026年10月26日</time>
            </span>
            <span className="hidden text-border sm:inline" aria-hidden="true">
              ·
            </span>
            <span>
              最近更新 <time dateTime="2026-10-29">2026年10月29日</time>
            </span>
          </div>
        }
        actions={
          <>
            {saved && (
              <span role="status" className="text-sm text-muted-foreground">
                已保存
              </span>
            )}
            <Button
              ref={editRef}
              className="h-11 rounded-lg px-7 text-base"
              onClick={() => {
                form.reset(record)
                setSaved(false)
                setEditing(true)
              }}
            >
              编辑
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    ref={moreRef}
                    variant="outline"
                    className="h-11 rounded-lg px-5 text-base"
                  />
                }
              >
                更多
                <ChevronDown aria-hidden="true" className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => openDetails("menu")}>
                  查看详情
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
        aside={
          <section aria-labelledby="record-related-title" className="space-y-6">
            <h2
              id="record-related-title"
              className="text-xl font-semibold sm:text-2xl"
            >
              相关信息
            </h2>
            <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-4 gap-y-5 text-base leading-6">
              <dt className="text-muted-foreground">负责人</dt>
              <dd>陈晨</dd>
              <dt className="text-muted-foreground">创建时间</dt>
              <dd>
                <time dateTime="2026-10-26">2026年10月26日</time>
              </dd>
              <dt className="text-muted-foreground">更新时间</dt>
              <dd>
                <time dateTime="2026-10-29">2026年10月29日</time>
              </dd>
            </dl>
            <div className="pt-5">
              <Button
                ref={detailsRef}
                variant="link"
                className="h-11 px-0 text-base"
                onClick={() => openDetails("aside")}
              >
                查看详情
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 rtl:rotate-180"
                />
              </Button>
            </div>
          </section>
        }
      >
        <section
          aria-labelledby="record-information-title"
          className="space-y-5"
        >
          <h2
            id="record-information-title"
            className="text-xl font-semibold sm:text-2xl"
          >
            基本信息
          </h2>
          <dl className="text-base leading-6">
            {fields.map(({ name, label }) => (
              <div
                key={name}
                className="grid gap-2 py-5 first:pt-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd data-testid={`record-${name}`}>{record[name]}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section
          aria-labelledby="record-content-title"
          className="space-y-5 pt-4"
        >
          <h2
            id="record-content-title"
            className="text-xl font-semibold sm:text-2xl"
          >
            详细内容
          </h2>
          <div className="max-w-prose space-y-4 text-base leading-7">
            <p>核心信息优先呈现，次要信息放在右侧。</p>
            <p>较长的正文保持舒适行宽，减少来回扫视。</p>
          </div>
        </section>
      </AdminPage>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(pending) => (
          <FormDialog
            open={editing}
            onOpenChange={setEditing}
            title="编辑记录"
            description="保存后更新当前记录；取消会放弃本次修改。"
            onSubmit={() => void form.handleSubmit()}
            pending={pending}
            finalFocus={editRef}
          >
            <FieldGroup>
              {fields.map(({ name, label, multiline }) => (
                <form.Field key={name} name={name}>
                  {(field) => {
                    const invalid =
                      field.state.meta.isTouched && !field.state.meta.isValid
                    const Control = multiline ? Textarea : Input
                    return (
                      <Field data-invalid={invalid}>
                        <FieldLabel htmlFor={`${fieldId}-${name}`}>
                          {label}
                        </FieldLabel>
                        <Control
                          id={`${fieldId}-${name}`}
                          name={name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={field.handleBlur}
                          required={name === "name"}
                          aria-invalid={invalid}
                        />
                        {invalid && (
                          <FieldError errors={field.state.meta.errors} />
                        )}
                      </Field>
                    )
                  }}
                </form.Field>
              ))}
            </FieldGroup>
          </FormDialog>
        )}
      </form.Subscribe>
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent
          finalFocus={detailsSource === "menu" ? moreRef : detailsRef}
        >
          <DialogHeader>
            <DialogTitle>记录详情</DialogTitle>
            <DialogDescription>{record.name}</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
            <dt className="text-muted-foreground">记录编号</dt>
            <dd>REC-20261029-001</dd>
            <dt className="text-muted-foreground">负责人</dt>
            <dd>陈晨</dd>
            <dt className="text-muted-foreground">创建时间</dt>
            <dd>2026年10月26日</dd>
            <dt className="text-muted-foreground">更新时间</dt>
            <dd>2026年10月29日</dd>
          </dl>
        </DialogContent>
      </Dialog>
    </main>
  )
}
