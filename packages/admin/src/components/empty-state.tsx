import type { ReactNode } from "react"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@workspace/ui/components/empty"

export interface EmptyStateContent {
  title: string
  description?: string
}

export interface EmptyStateProps extends EmptyStateContent {
  children?: ReactNode
}

export function EmptyState({ title, description, children }: EmptyStateProps) {
  return (
    <Empty role="status" className="min-h-48">
      <EmptyHeader className="w-full min-w-0">
        <EmptyTitle className="wrap-anywhere">{title}</EmptyTitle>
        {description && (
          <EmptyDescription className="wrap-anywhere">
            {description}
          </EmptyDescription>
        )}
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  )
}
