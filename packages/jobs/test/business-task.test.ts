import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"
import type { EventEmitter } from "node:events"
import type { BusinessTask } from "@workspace/contracts/framework-capabilities"
import type { TenantTx } from "@workspace/database/tenant"
import { defineBusinessTask } from "../src/business-task.ts"
import { readWorkerConfig } from "../src/config.ts"
import {
  createTaskEnvelope,
  taskJobId,
  TaskPermanentError,
  type TaskEnvelope,
  type TaskTenantRunner,
} from "../src/contract.ts"
import { createTaskProducer } from "../src/runtime.ts"
import { startBusinessTaskRuntime } from "../src/business-task-runtime.ts"

type StoredTask = Pick<
  BusinessTask,
  "id" | "actorId" | "type" | "status" | "result"
> & {
  intentFingerprint: string
}
type Transaction = {
  row: StoredTask | undefined
  effects: number
  locked: boolean
}
type QueueJob = {
  id: string
  name: string
  data: TaskEnvelope
  attemptsStarted: number
  attemptsMade: number
  failedReason: string
  getState: () => Promise<"waiting">
}
const transport = vi.hoisted(() => ({
  jobs: new Map<string, QueueJob>(),
  process: undefined as ((job: QueueJob) => Promise<unknown>) | undefined,
  runInTenant: undefined as TaskTenantRunner | undefined,
  job: undefined as QueueJob | undefined,
  worker: undefined as EventEmitter | undefined,
  readyError: undefined as Error | undefined,
  onClose: undefined as ((worker: EventEmitter) => Promise<void>) | undefined,
  consumerClose: vi.fn(),
  queueClose: vi.fn(),
  disconnect: vi.fn(),
  scan: vi.fn(async () => []),
  record: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
}))
vi.mock("@workspace/database/task-tenant", () => ({
  createTaskTenantRunner: () => transport.runInTenant,
}))
vi.mock("@workspace/database/business-task-control", () => ({
  pendingBusinessTaskScopes: transport.scan,
  recordBusinessTaskAttempt: transport.record,
}))
vi.mock("@workspace/database/repositories/business-tasks", () => ({
  businessTaskRepository: {
    async lock(tx: Transaction, id: string) {
      tx.locked = true
      return tx.row?.id === id ? tx.row : undefined
    },
    async find(tx: Transaction, id: string) {
      return tx.row?.id === id ? tx.row : undefined
    },
  },
}))
vi.mock("bullmq", async () => {
  const { EventEmitter } = await import("node:events")
  return {
    UnrecoverableError: class UnrecoverableError extends Error {},
    Queue: class Queue {
      on() {}
      async waitUntilReady() {}
      async close() {
        transport.queueClose()
      }
      async getJob(id: string) {
        return transport.jobs.get(id)
      }
      async add(name: string, data: TaskEnvelope, options: { jobId: string }) {
        transport.jobs.set(options.jobId, {
          id: options.jobId,
          name,
          data,
          attemptsStarted: 1,
          attemptsMade: 0,
          failedReason: "",
          getState: async () => "waiting",
        })
      }
    },
    Worker: class Worker extends EventEmitter {
      constructor(
        _name: string,
        process: (job: QueueJob) => Promise<unknown>,
        options: { autorun?: boolean }
      ) {
        super()
        transport.process = process
        transport.worker = this
        if (options.autorun !== false) void this.run()
      }
      async run() {
        this.emit("active", transport.job)
      }
      async waitUntilReady() {
        if (transport.readyError) throw transport.readyError
      }
      async close(force?: boolean) {
        transport.consumerClose(force)
        await transport.onClose?.(this)
      }
      async disconnect() {}
    },
  }
})
vi.mock("ioredis", () => ({
  Redis: class Redis {
    on() {}
    disconnect() {
      transport.disconnect()
    }
  },
}))
vi.mock("bullmq-otel", () => ({ BullMQOtel: class BullMQOtel {} }))
vi.mock("@workspace/observability", () => ({
  observeQueue: () => () => {},
  recordTaskEvent: () => {},
}))

const types = [
  "projects.import",
  "projects.export",
  "members.export",
  "audit.export",
  "invitations.import",
] as const satisfies readonly BusinessTask["type"][]
const identity = {
  organizationId: "ad484634-ad26-4e23-807c-9bb289d9f704",
  actorId: "835415d1-57cc-4304-b27e-314c63f2984b",
  resourceId: "5dafba22-b158-4f24-95d2-98fd6015d6e3",
  locale: "zh-CN" as const,
  requestId: "business-task-execution",
}
const completed = { count: 1, issues: [] }
const close: Array<() => Promise<void>> = []

async function fixture(type: BusinessTask["type"] = "projects.import") {
  const state = { authorized: true, failExecution: false, effects: 0 }
  let row: StoredTask | undefined
  const definition = defineBusinessTask({
    type,
    inputSchema: z.strictObject({ name: z.string() }),
    permissions: { project: ["create"] },
    async execute(tx) {
      const transaction = tx as unknown as Transaction
      expect(transaction.locked).toBe(true)
      transaction.effects++
      transaction.row!.status = "completed"
      transaction.row!.result = completed
      if (state.failExecution) throw new Error("execution interrupted")
      return completed
    },
  })
  const request = {
    type,
    identity,
    idempotencyKey: "one",
    input: { name: "example" },
  }
  const envelope = createTaskEnvelope([definition], request)
  row = {
    id: identity.resourceId,
    actorId: identity.actorId,
    type,
    status: "queued",
    result: null,
    intentFingerprint: envelope.intentFingerprint,
  }
  // 内存事务只承接提交/回滚；当前身份、PostgreSQL 锁与 RLS 由真实 Worker 测试验证。
  const runInTenant: TaskTenantRunner = async (
    _identity,
    _permissions,
    work
  ) => {
    if (!state.authorized) throw new TaskPermanentError("PERMISSION_DENIED")
    const transaction: Transaction = {
      row: structuredClone(row),
      effects: state.effects,
      locked: false,
    }
    const result = await work(transaction as unknown as TenantTx)
    row = transaction.row
    state.effects = transaction.effects
    return result
  }
  const options = {
    config: readWorkerConfig({ REDIS_URL: "redis://localhost:6379" }),
    registry: [definition],
    runInTenant,
  }
  const producer = createTaskProducer(options)
  close.push(() => producer.close())
  const job: QueueJob = {
    id: taskJobId(identity, type, request.idempotencyKey),
    name: type,
    data: envelope,
    attemptsStarted: 1,
    attemptsMade: 0,
    failedReason: "",
    getState: async () => "waiting",
  }
  transport.runInTenant = runInTenant
  transport.job = job
  const worker = await startBusinessTaskRuntime({
    config: options.config,
    registry: options.registry,
    pool: {} as Parameters<typeof startBusinessTaskRuntime>[0]["pool"],
  })
  close.push(worker.close)
  return {
    state,
    close: worker.close,
    job,
    submit: () => producer.submit(request),
    execute: () => transport.process!(job),
    stored: () => row,
    replace: (value: StoredTask | undefined) => {
      row = value
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  transport.jobs.clear()
  transport.process = undefined
  transport.readyError = undefined
  transport.onClose = undefined
  transport.scan.mockReset().mockResolvedValue([])
  transport.record.mockReset().mockResolvedValue(undefined)
})
afterEach(async () => {
  await Promise.all(close.splice(0).map((stop) => stop()))
})

describe("business task execution through producer and Worker", () => {
  it.each(types)(
    "commits %s once across submission and execution retries",
    async (type) => {
      const task = await fixture(type)
      expect(await task.submit()).toMatchObject({ status: "enqueued" })
      expect(await task.execute()).toEqual({
        business: "committed",
        result: completed,
      })
      expect(await task.execute()).toEqual({
        business: "already_committed",
        result: completed,
      })
      expect(await task.submit()).toMatchObject({
        status: "already_completed",
        result: completed,
      })
      expect(task.state.effects).toBe(1)
      expect(task.stored()).toMatchObject({
        status: "completed",
        result: completed,
      })
    }
  )

  it.each([
    ["missing task", undefined],
    ["different actor", { actorId: identity.organizationId }],
    ["different type", { type: "members.export" }],
    ["different intent", { intentFingerprint: "a".repeat(64) }],
    ["permanently rejected", { status: "rejected" }],
    ["failed without a result", { status: "failed", result: null }],
  ] as const)("does not enqueue or execute a %s", async (_reason, patch) => {
    const task = await fixture()
    task.replace(patch ? { ...task.stored()!, ...patch } : undefined)
    await expect(task.submit()).rejects.toMatchObject({
      code: "RESOURCE_DENIED",
    })
    await expect(task.execute()).rejects.toThrow("RESOURCE_DENIED")
    expect(task.state.effects).toBe(0)
    expect(transport.jobs.size).toBe(0)
  })

  it.each([
    ["projects.import", true],
    ["invitations.import", true],
    ["projects.export", false],
    ["members.export", false],
    ["audit.export", false],
  ] as const)(
    "preserves %s failed-result receipt semantics",
    async (type, committedFailure) => {
      const task = await fixture(type)
      const report = {
        count: 0,
        issues: [
          { row: 1, field: "file" as const, code: "INVALID_FILE" as const },
        ],
      }
      task.replace({ ...task.stored()!, status: "failed", result: report })
      if (committedFailure) {
        expect(await task.submit()).toMatchObject({
          status: "already_completed",
          result: report,
        })
        expect(await task.execute()).toEqual({
          business: "already_committed",
          result: report,
        })
        expect(task.state.effects).toBe(0)
        expect(transport.jobs.size).toBe(0)
      } else {
        expect(await task.submit()).toMatchObject({ status: "enqueued" })
        expect(await task.execute()).toEqual({
          business: "committed",
          result: completed,
        })
        expect(task.state.effects).toBe(1)
      }
    }
  )

  it("checks current authorization before returning an already committed result", async () => {
    const task = await fixture()
    await task.execute()
    task.state.authorized = false
    await expect(task.submit()).rejects.toMatchObject({
      code: "PERMISSION_DENIED",
    })
    await expect(task.execute()).rejects.toThrow("PERMISSION_DENIED")
    expect(task.state.effects).toBe(1)
    expect(transport.jobs.size).toBe(0)
  })

  it("keeps the business result in the execution transaction and retries only after rollback", async () => {
    const task = await fixture()
    task.state.failExecution = true
    await expect(task.execute()).rejects.toThrow("EXECUTION_FAILED")
    expect(task.state.effects).toBe(0)
    expect(task.stored()).toMatchObject({ status: "queued", result: null })
    task.state.failExecution = false
    expect(await task.execute()).toEqual({
      business: "committed",
      result: completed,
    })
    expect(await task.execute()).toEqual({
      business: "already_committed",
      result: completed,
    })
    expect(task.state.effects).toBe(1)
  })
})

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe("business task runtime lifecycle", () => {
  it("records the first active event when consumption starts", async () => {
    const task = await fixture()
    expect(transport.record).toHaveBeenCalledWith(
      expect.anything(),
      { ...identity, intentFingerprint: task.job.data.intentFingerprint },
      "running",
      null
    )
  })

  it("drains dispatch, active work and its final observation before closing once", async () => {
    const scan = deferred<[]>()
    const execution = deferred<void>()
    const settlement = deferred<void>()
    transport.scan.mockReturnValueOnce(scan.promise)
    const task = await fixture()
    transport.record.mockImplementationOnce(() => settlement.promise)
    transport.onClose = async (worker) => {
      worker.emit(
        "failed",
        { ...task.job, attemptsMade: 3, failedReason: "EXECUTION_FAILED" },
        new Error("EXECUTION_FAILED")
      )
      await execution.promise
    }
    const closing = task.close()
    expect(task.close()).toBe(closing)
    expect(transport.consumerClose).not.toHaveBeenCalled()
    let stopped = false
    void closing.then(() => {
      stopped = true
    })
    scan.resolve([])
    await vi.waitFor(() =>
      expect(transport.consumerClose).toHaveBeenCalledTimes(1)
    )
    expect(transport.queueClose).toHaveBeenCalledTimes(1)
    execution.resolve()
    await vi.waitFor(() =>
      expect(transport.worker!.listenerCount("active")).toBe(0)
    )
    expect(stopped).toBe(false)
    expect(transport.record).toHaveBeenLastCalledWith(
      expect.anything(),
      { ...identity, intentFingerprint: task.job.data.intentFingerprint },
      "failed",
      "EXECUTION_FAILED"
    )
    settlement.resolve()
    await closing
    transport.worker!.emit("active", task.job)
    expect(transport.record).toHaveBeenCalledTimes(2)
    expect(transport.scan).toHaveBeenCalledTimes(1)
  })

  it("releases the consumer and observation when startup fails before dispatch", async () => {
    const failure = new Error("unavailable")
    transport.readyError = failure
    await expect(fixture()).rejects.toBe(failure)
    expect(transport.consumerClose).toHaveBeenCalledExactlyOnceWith(true)
    expect(transport.disconnect).toHaveBeenCalledTimes(1)
    expect(transport.worker!.listenerCount("active")).toBe(0)
    expect(transport.scan).not.toHaveBeenCalled()
  })
})
