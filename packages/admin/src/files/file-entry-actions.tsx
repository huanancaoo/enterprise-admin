import { useId } from "react"
import { useTranslation } from "react-i18next"
import { EllipsisIcon, PencilIcon } from "lucide-react"
import type { FileView, FolderView } from "./types"
import type { FilePathActions } from "./file-path-operations"
import type { FileUploadActions } from "./file-uploads"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@workspace/ui/components/dropdown-menu"
import type { FilePathAction } from "./use-file-path-operations"

export type FileEntryActionProps<
  F extends FileView = FileView,
  D extends FolderView = FolderView,
> = {
  entry: F | D
  canOverwrite?: boolean
  presentation?: "buttons" | "menu" | "preview"
  onOpenDetails?: () => void
  idPrefix?: string
}

export function FileEntryActions<F extends FileView, D extends FolderView>({
  entry,
  canOverwrite = false,
  presentation = "buttons",
  onOpenDetails,
  idPrefix,
  paths,
  uploads,
}: FileEntryActionProps<F, D> & {
  paths: FilePathActions<F | D>
  uploads: Pick<FileUploadActions<D, F>, "onOverwrite">
}) {
  const { t } = useTranslation("files")
  const generatedId = useId()
  const instanceId = idPrefix ?? generatedId
  const labels = {
    rename: t("renameEntry"),
    move: t("moveEntry"),
    trash: t("trashEntry"),
    restore: t("restoreEntry"),
    purge: t("purgeEntry"),
  }
  const actions: FilePathAction[] =
    entry.state === "active"
      ? ["rename", "move", "trash"]
      : ["restore", "purge"]
  const visibleActions = actions.filter((action) =>
    paths.canShow(entry, action)
  )
  const overwrite =
    canOverwrite && entry.kind === "file" && entry.state === "active"
  const menuId = `${instanceId}-menu`
  if (presentation !== "buttons") {
    const menuActions = visibleActions.filter(
      (action) => presentation !== "preview" || action !== "rename"
    )
    // 菜单项关闭后会卸载；直接交付稳定触发器身份，不再依赖调用前的 DOM 焦点。
    return (
      <div className="flex flex-wrap items-center gap-2">
        {presentation === "preview" && visibleActions.includes("rename") && (
          <Button
            id={`${instanceId}-rename`}
            variant="outline"
            disabled={!paths.canPerform(entry, "rename")}
            onClick={() =>
              paths.onAction(entry, "rename", `${instanceId}-rename`)
            }
          >
            <PencilIcon />
            {t("renameEntry")}
          </Button>
        )}
        {(onOpenDetails || overwrite || menuActions.length > 0) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  id={menuId}
                  variant={presentation === "menu" ? "ghost" : "outline"}
                  size={presentation === "menu" ? "icon-sm" : "icon"}
                  aria-label={t("entryActions", { name: entry.name })}
                />
              }
            >
              <EllipsisIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onOpenDetails && (
                <DropdownMenuItem onClick={onOpenDetails}>
                  {t("detail")}
                </DropdownMenuItem>
              )}
              {overwrite && (
                <DropdownMenuItem
                  disabled={entry.operationId !== null}
                  onClick={() =>
                    entry.kind === "file" && uploads.onOverwrite(entry, menuId)
                  }
                >
                  {t("overwriteFile")}
                </DropdownMenuItem>
              )}
              {(onOpenDetails || overwrite) && menuActions.length > 0 && (
                <DropdownMenuSeparator />
              )}
              {menuActions.map((action) => (
                <DropdownMenuItem
                  key={action}
                  variant={
                    action === "trash" || action === "purge"
                      ? "destructive"
                      : "default"
                  }
                  disabled={!paths.canPerform(entry, action)}
                  onClick={() => paths.onAction(entry, action, menuId)}
                >
                  {labels[action]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {canOverwrite && entry.kind === "file" && entry.state === "active" && (
        <Button
          id={`${instanceId}-overwrite`}
          variant="outline"
          disabled={entry.operationId !== null}
          onClick={() => uploads.onOverwrite(entry, `${instanceId}-overwrite`)}
        >
          {t("overwriteFile")}
        </Button>
      )}
      {visibleActions.map((action) => (
        <Button
          key={action}
          id={`${instanceId}-${action}`}
          variant="outline"
          // 操作占用只禁用已授权入口，保留 Dialog 完成时应返回的同一个触发节点。
          disabled={!paths.canPerform(entry, action)}
          onClick={() =>
            paths.onAction(entry, action, `${instanceId}-${action}`)
          }
        >
          {labels[action]}
        </Button>
      ))}
    </div>
  )
}
