import { createTaskTenantRunner } from "@workspace/database/task-tenant"
import { startBusinessTaskDispatch } from "./business-task-dispatch.ts"
import { observeBusinessTasks } from "./business-task-observer.ts"
import { createTaskWorker, type TaskRuntimeOptions } from "./runtime.ts"

export type BusinessTaskRuntimeOptions = Omit<
  TaskRuntimeOptions,
  "runInTenant"
> & {
  pool: Parameters<typeof createTaskTenantRunner>[0]
}

export async function startBusinessTaskRuntime({
  pool,
  ...options
}: BusinessTaskRuntimeOptions) {
  const runtime = createTaskWorker({
    ...options,
    runInTenant: createTaskTenantRunner(pool),
  })
  const closeObserver = observeBusinessTasks(
    runtime.worker,
    pool,
    options.config.attempts,
    options.registry
  )
  let closeDispatcher: (() => Promise<void>) | undefined
  let closing: Promise<void> | undefined
  function close() {
    closing ??= (async () => {
      try {
        await closeDispatcher?.()
      } finally {
        try {
          await runtime.close()
        } finally {
          // Worker 停止期间仍可能产生终态；先停止消费，再等待最后一笔状态结算。
          await closeObserver()
        }
      }
    })()
    return closing
  }
  try {
    await runtime.start()
    closeDispatcher = startBusinessTaskDispatch(
      pool,
      options.config,
      options.registry
    )
    return { close }
  } catch (error) {
    try {
      await close()
    } catch (closeError) {
      throw new AggregateError(
        [error, closeError],
        "BUSINESS_TASK_START_FAILED",
        { cause: closeError }
      )
    }
    throw error
  }
}
