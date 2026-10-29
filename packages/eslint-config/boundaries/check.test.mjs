import { test } from "vitest"
import assert from "node:assert/strict"
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { checkBoundaries } from "./check.mjs"

test("拒绝前端数据库依赖，包括相对路径、动态导入和契约层穿透", () => {
  const root = mkdtempSync(join(tmpdir(), "s1-boundaries-"))
  const write = (path, text) => {
    mkdirSync(join(root, path, ".."), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  try {
    write("package.json", JSON.stringify({ name: "fixture", private: true }))
    write("pnpm-workspace.yaml", 'packages:\n  - "apps/*"\n  - "packages/*"\n')
    for (const [path, name] of [
      ["apps/tenant", "tenant"],
      ["packages/database", "@tenaro/database"],
      ["packages/contracts", "@tenaro/contracts"],
      ["packages/ui", "@tenaro/ui"],
    ]) {
      write(`${path}/package.json`, JSON.stringify({ name }))
      write(`${path}/src/index.ts`, "export {}")
    }
    write("apps/tenant/src/index.ts", 'import "@tenaro/ui"')
    assert.deepEqual(checkBoundaries(root), [])
    for (const source of [
      'import "@tenaro/database"',
      'import "../../../packages/database/src/index"',
      'import("@tenaro/database")',
      'type DB = import("@tenaro/database")',
    ]) {
      write("apps/tenant/src/index.ts", source)
      assert.equal(checkBoundaries(root).length, 1, source)
    }
    write("apps/tenant/src/index.ts", 'import "@tenaro/contracts"')
    write("packages/contracts/src/index.ts", 'import "drizzle-orm"')
    assert.equal(checkBoundaries(root).length, 1)
    write("packages/contracts/src/index.ts", "export {}")
    write(
      "apps/tenant/package.json",
      JSON.stringify({
        name: "tenant",
        dependencies: { "@tenaro/database": "workspace:*" },
      })
    )
    assert.equal(checkBoundaries(root).length, 1)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

function withWorkspace(patterns, run) {
  const root = mkdtempSync(join(tmpdir(), "workspace-boundaries-"))
  const write = (path, content) => {
    mkdirSync(join(root, path, ".."), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  const pkg = (path, name, manifest = {}) => {
    write(`${path}/package.json`, JSON.stringify({ name, ...manifest }))
    write(`${path}/src/index.ts`, "export {}")
  }
  try {
    write("package.json", JSON.stringify({ name: "fixture", private: true }))
    write(
      "pnpm-workspace.yaml",
      `packages:\n${patterns.map((pattern) => `  - ${JSON.stringify(pattern)}`).join("\n")}\n`
    )
    run({ root, write, pkg })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test("UI 功能模块可依赖前端共享能力，但不能取得服务端能力", () => {
  withWorkspace(["packages/*"], ({ root, write, pkg }) => {
    const dependencies = [
      "api-client",
      "contracts",
      "permissions",
      "i18n",
      "rich-text",
    ]
    for (const name of dependencies) pkg(`packages/${name}`, `@tenaro/${name}`)
    pkg("packages/ui", "@tenaro/ui", {
      dependencies: Object.fromEntries(
        dependencies.map((name) => [`@tenaro/${name}`, "workspace:*"])
      ),
    })
    const file = "packages/ui/src/auth/client.ts"
    write(
      file,
      dependencies.map((name) => `import "@tenaro/${name}"`).join("\n")
    )
    assert.deepEqual(checkBoundaries(root), [])
    for (const dependency of [
      "drizzle-orm",
      "@tenaro/i18n/server",
      "@tenaro/i18n/email",
    ]) {
      write(file, `import "${dependency}"`)
      assert.equal(checkBoundaries(root).length, 1, dependency)
    }
  })
})

test("UI 基础层可互相复用，不能反向导入功能模块或业务 workspace", () => {
  withWorkspace(["packages/*"], ({ root, write, pkg }) => {
    pkg("packages/ui", "@tenaro/ui", {
      dependencies: { "@tenaro/api-client": "workspace:*" },
    })
    pkg("packages/api-client", "@tenaro/api-client")
    write("packages/ui/src/components/button.ts", "export {}")
    write("packages/ui/src/hooks/use-mobile.ts", "export {}")
    write("packages/ui/src/lib/utils.ts", "export {}")
    write("packages/ui/src/auth/index.ts", "export {}")
    write(
      "packages/ui/tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          paths: {
            "@tenaro/ui/*": ["./src/*"],
            "@auth": ["./src/auth/index.ts"],
            "@client": ["../api-client/src/index.ts"],
          },
        },
      })
    )
    for (const directory of ["components", "hooks", "lib"]) {
      const file = `packages/ui/src/${directory}/consumer.ts`
      write(
        file,
        'import "../components/button"; import "@tenaro/ui/hooks/use-mobile"; import "../lib/utils"; import "react"'
      )
      assert.deepEqual(checkBoundaries(root), [])
      const forbiddenImports = [
        'import "../auth"',
        'import "@tenaro/ui/auth"',
        'export * from "@tenaro/ui/layout"',
        'import("@tenaro/ui/files")',
        'type Session = import("@auth")',
        'import "@tenaro/api-client"',
        'import "../../../api-client/src/index"',
        'import "@client"',
      ]
      write(file, forbiddenImports.join("\n"))
      const errors = checkBoundaries(root)
      assert.equal(errors.length, forbiddenImports.length, directory)
      for (const error of errors) {
        assert.match(
          error,
          /violates packages\/ui foundation dependency boundary/
        )
      }
      write(file, "export {}")
    }
  })
})

test("HTTP 契约和两端可依赖统一富文本能力，富文本可使用官方文档引擎", () => {
  withWorkspace(["apps/*", "packages/*"], ({ root, write, pkg }) => {
    pkg("packages/rich-text", "@tenaro/rich-text", {
      dependencies: {
        "@tiptap/core": "3.31.3",
        "@tiptap/starter-kit": "3.31.3",
        "@tiptap/pm": "3.31.3",
      },
    })
    write(
      "packages/rich-text/src/index.ts",
      'import "@tiptap/core"; import "@tiptap/starter-kit"; import "@tiptap/pm/model"'
    )
    for (const [path, name] of [
      ["packages/contracts", "@tenaro/contracts"],
      ["apps/tenant", "tenant"],
      ["apps/platform", "platform"],
    ]) {
      pkg(path, name, {
        dependencies: { "@tenaro/rich-text": "workspace:*" },
      })
      write(`${path}/src/index.ts`, 'import "@tenaro/rich-text"')
    }
    assert.deepEqual(checkBoundaries(root), [])
  })
})

test("富文本不能反向依赖 HTTP 契约或 UI，路径别名也不能绕过", () => {
  withWorkspace(["packages/*"], ({ root, write, pkg }) => {
    pkg("packages/contracts", "@tenaro/contracts")
    pkg("packages/ui", "@tenaro/ui")
    pkg("packages/rich-text", "@tenaro/rich-text")
    write(
      "packages/rich-text/tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          paths: {
            "@contracts": ["../contracts/src/index.ts"],
            "@ui": ["../ui/src/index.ts"],
          },
        },
      })
    )
    const forbiddenImports = [
      'import "@tenaro/contracts"',
      'import "@tenaro/ui/components/button"',
      'import "../../contracts/src/index"',
      'import "../../ui/src/index"',
      'export * from "@contracts"',
      'type UI = import("@ui")',
      'import("@tenaro/contracts/projects")',
    ]
    write("packages/rich-text/src/index.ts", forbiddenImports.join("\n"))
    const errors = checkBoundaries(root)
    assert.equal(errors.length, forbiddenImports.length)
    for (const error of errors)
      assert.match(error, /violates packages\/rich-text dependency boundary/)
    write("packages/rich-text/src/index.ts", "export {}")
    for (const section of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      pkg("packages/rich-text", "@tenaro/rich-text", {
        [section]: {
          "@tenaro/contracts": "workspace:*",
          "@tenaro/ui": "workspace:*",
        },
      })
      assert.equal(checkBoundaries(root).length, 2, section)
    }
  })
})

test("HTTP 契约不能直接引入编辑器，两层文档能力都不能引入 React", () => {
  withWorkspace(["packages/*"], ({ root, write, pkg }) => {
    const reactDependencies = [
      "react",
      "react-dom/client",
      "react-i18next",
      "@tanstack/react-query",
      "@tiptap/react",
    ]
    for (const [path, name, forbidden] of [
      [
        "packages/contracts",
        "@tenaro/contracts",
        [
          "@tiptap/core",
          "@tiptap/starter-kit",
          "prosemirror-model",
          ...reactDependencies,
        ],
      ],
      ["packages/rich-text", "@tenaro/rich-text", reactDependencies],
    ]) {
      pkg(path, name)
      write(
        `${path}/src/index.ts`,
        forbidden.map((dependency) => `import "${dependency}"`).join("\n")
      )
      assert.equal(checkBoundaries(root).length, forbidden.length, path)
      write(`${path}/src/index.ts`, "export {}")
      pkg(path, name, {
        dependencies: Object.fromEntries(
          forbidden.map((dependency) => [
            dependency === "react-dom/client" ? "react-dom" : dependency,
            "1.0.0",
          ])
        ),
      })
      assert.equal(checkBoundaries(root).length, forbidden.length, path)
      pkg(path, name)
    }
  })
})

test("服务端翻译与邮件目录不能进入浏览器，路径别名也受约束", () => {
  withWorkspace(["apps/*", "packages/*"], ({ root, write, pkg }) => {
    pkg("apps/tenant", "tenant")
    pkg("apps/api", "api")
    pkg("packages/i18n", "@tenaro/i18n")
    write("packages/i18n/src/server.ts", "export {}")
    write("packages/i18n/src/email.ts", "export {}")
    write(
      "apps/tenant/tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          paths: { "@server-i18n": ["../../packages/i18n/src/server.ts"] },
        },
      })
    )
    for (const source of [
      'import "@tenaro/i18n/server"',
      'import "@tenaro/i18n/email"',
      'import "../../../packages/i18n/src/server"',
      'import "@server-i18n"',
    ]) {
      write("apps/tenant/src/index.ts", source)
      assert.equal(checkBoundaries(root).length, 1, source)
    }
    write("apps/tenant/src/index.ts", 'import "@tenaro/i18n/react"')
    write("apps/api/src/index.ts", 'import "@tenaro/i18n/server"')
    assert.deepEqual(checkBoundaries(root), [])
  })
})

test("新增 workspace 即使尚未被依赖，也必须声明边界策略", () => {
  withWorkspace(
    ["apps/*", "packages/*", "extensions/**", "!extensions/excluded"],
    ({ root, pkg }) => {
      pkg("apps/tenant", "tenant")
      pkg("extensions/excluded", "excluded")
      assert.deepEqual(checkBoundaries(root), [])
      pkg("extensions/nested/new-package", "new-package")
      assert.deepEqual(checkBoundaries(root), [
        "extensions/nested/new-package/package.json: workspace package has no dependency boundary policy",
      ])
    }
  )
})

test("未登记包不能通过源码导入、路径别名或 manifest 绕过边界", () => {
  withWorkspace(["apps/*", "packages/*"], ({ root, write, pkg }) => {
    pkg("apps/tenant", "tenant")
    pkg("packages/new-server", "@tenaro/new-server")
    write(
      "apps/tenant/tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          paths: { "@new-server": ["../../packages/new-server/src/index.ts"] },
        },
      })
    )
    for (const source of [
      'import "@tenaro/new-server"',
      'export * from "@tenaro/new-server/subpath"',
      'import("@tenaro/new-server")',
      'require("@tenaro/new-server")',
      'type Server = import("@tenaro/new-server")',
      'import "../../../packages/new-server/src/index"',
      'import "@new-server"',
    ]) {
      write("apps/tenant/src/index.ts", source)
      const errors = checkBoundaries(root)
      assert.equal(errors.length, 2, source)
      assert.ok(
        errors.some((error) =>
          error.includes("violates apps/tenant dependency boundary")
        ),
        source
      )
    }
    write("apps/tenant/src/index.ts", "export {}")
    for (const section of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      pkg("apps/tenant", "tenant", {
        [section]: { "@tenaro/new-server": "workspace:*" },
      })
      assert.equal(checkBoundaries(root).length, 2, section)
    }
  })
})

test("嵌套 workspace 使用自身包边界，不被父包的合法依赖掩盖", () => {
  withWorkspace(["apps/*", "packages/**"], ({ root, write, pkg }) => {
    pkg("apps/tenant", "tenant")
    pkg("packages/ui", "@tenaro/ui")
    pkg("packages/ui/nested", "nested")
    write("packages/ui/nested/src/index.ts", 'import "drizzle-orm"')
    write(
      "apps/tenant/src/index.ts",
      'import "../../../packages/ui/nested/src/index"'
    )
    const errors = checkBoundaries(root)
    assert.equal(errors.length, 2)
    assert.ok(
      errors.some((error) =>
        error.includes("violates apps/tenant dependency boundary")
      )
    )
    assert.ok(
      errors.some((error) =>
        error.startsWith("packages/ui/nested/package.json:")
      )
    )
  })
})

test("租户 Repository 禁止导入 Pool、db 工厂和租户事务运行入口", () => {
  withWorkspace(["packages/*"], ({ root, write, pkg }) => {
    pkg("packages/database", "@tenaro/database")
    write(
      "packages/database/src/tenant.ts",
      "export type TenantTx = {}; export function createTenantRunner() {}"
    )
    write(
      "packages/database/src/schema/projects.ts",
      "export const projects = {}"
    )
    const file = "packages/database/src/repositories/projects.ts"
    write(
      file,
      'import type { TenantTx } from "../tenant.ts"; import { projects } from "../schema/projects.ts"; import { eq } from "drizzle-orm"'
    )
    assert.deepEqual(checkBoundaries(root), [])
    for (const source of [
      'import { Pool } from "pg"',
      'import { drizzle } from "drizzle-orm/node-postgres"',
      'import { createDatabase } from "../index.ts"',
      'import { createTenantRunner } from "../tenant.ts"',
      'import("../index.ts")',
      'export * from "../index.ts"',
    ]) {
      write(file, source)
      assert.ok(
        checkBoundaries(root).some((error) =>
          error.includes("TenantTx repository boundary")
        ),
        source
      )
    }
  })
})

test("区分同名 npm 工具和 workspace 应用，仍拒绝应用间源码依赖", () => {
  withWorkspace(["apps/*"], ({ root, write, pkg }) => {
    pkg("apps/tenant", "tenant", { devDependencies: { storybook: "10.6.0" } })
    pkg("apps/storybook", "storybook")
    write("apps/tenant/src/index.ts", 'import "storybook/test"')
    assert.deepEqual(checkBoundaries(root), [])
    write("apps/tenant/src/index.ts", 'import "../../storybook/src/index"')
    assert.equal(checkBoundaries(root).length, 1)
    write("apps/tenant/src/index.ts", 'import "storybook/test"')
    pkg("apps/tenant", "tenant", {
      devDependencies: { storybook: "workspace:*" },
    })
    assert.equal(checkBoundaries(root).length, 1)
  })
})

test("本地 file/link 依赖不能以显式版本名绕过边界", () => {
  withWorkspace(["apps/*", "packages/*"], ({ root, pkg }) => {
    pkg("packages/database", "@tenaro/database")
    for (const protocol of ["file", "link"]) {
      pkg("apps/tenant", "tenant", {
        dependencies: {
          "@tenaro/database": `${protocol}:../../packages/database`,
        },
      })
      assert.equal(checkBoundaries(root).length, 1)
    }
  })
})
