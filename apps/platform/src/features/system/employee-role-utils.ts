import type { z } from "zod"

export function localizedDirectoryValidation<T>(
  schema: z.ZodType<T>,
  messages: Record<string, string>
) {
  return ({ value }: { value: T }) => {
    const result = schema.safeParse(value)
    if (result.success) return undefined
    return {
      fields: Object.fromEntries(
        result.error.issues.map((issue) => [
          String(issue.path[0]),
          { message: messages[String(issue.path[0])]! },
        ])
      ),
    }
  }
}

export function changeDirectorySelection(
  field: {
    state: { value: string[] }
    removeValue: (index: number) => unknown
    pushValue: (value: string) => unknown
  },
  next: string[]
) {
  const current = field.state.value
  for (let index = current.length - 1; index >= 0; index--) {
    if (!next.includes(current[index]!)) void field.removeValue(index)
  }
  for (const id of next) {
    if (!current.includes(id)) void field.pushValue(id)
  }
}
