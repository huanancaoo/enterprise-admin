import { execFileSync } from "node:child_process"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

function loadedContractModules(path: string) {
  const entry = new URL(
    `../../packages/contracts/dist/${path}`,
    import.meta.url
  )
  const output = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      String.raw`
        import { registerHooks } from "node:module"
        const editorModules = new Set()
        const uiModules = new Set()
        const contractModules = new Set()
        registerHooks({
          load(url, context, nextLoad) {
            if (/\/(?:@tiptap|prosemirror-[^/]+)\//.test(url)) editorModules.add(url)
            if (/\/(?:react|react-dom)\//.test(url) || url.includes("/packages/ui/")) uiModules.add(url)
            if (url.includes("/packages/contracts/dist/")) contractModules.add(url.split("/").at(-1))
            return nextLoad(url, context)
          },
        })
        await import(${JSON.stringify(entry.href)})
        console.log(JSON.stringify({ editorModules: [...editorModules], uiModules: [...uiModules], contractModules: [...contractModules].sort() }))
      `,
    ],
    { encoding: "utf8" }
  )
  return JSON.parse(output) as {
    editorModules: string[]
    uiModules: string[]
    contractModules: string[]
  }
}

describe("HTTP contract runtime isolation", () => {
  it("resolves emitted rich text contract types through declared dependencies", () => {
    execFileSync(
      process.execPath,
      [
        createRequire(import.meta.url).resolve("typescript/bin/tsc"),
        "--ignoreConfig",
        "--noEmit",
        "--target",
        "ES2022",
        "--module",
        "ESNext",
        "--moduleResolution",
        "Bundler",
        "--skipLibCheck",
        "false",
        fileURLToPath(
          new URL(
            "../../packages/contracts/dist/project-files.d.ts",
            import.meta.url
          )
        ),
      ],
      { encoding: "utf8" }
    )
  }, 30_000)

  it("loads the shared editor schema without React or UI when importing rich text contracts", () => {
    const modules = loadedContractModules("index.js")
    expect(modules.editorModules.length).toBeGreaterThan(0)
    expect(modules.uiModules).toEqual([])
  })

  it("loads only error and locale facts for the HTTP error boundary", () => {
    expect(loadedContractModules("api-error.js")).toEqual({
      editorModules: [],
      uiModules: [],
      contractModules: ["api-error.js", "file-errors.js", "locale.js"],
    })
  })

  it("does not load tenant project or integration schemas for the platform", () => {
    expect(loadedContractModules("platform.js").contractModules).toEqual([
      "audit.js",
      "identifiers.js",
      "identity-management.js",
      "locale.js",
      "organizations.js",
      "platform.js",
    ])
  })
})
