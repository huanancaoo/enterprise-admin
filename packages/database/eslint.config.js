import { createBaseConfig } from "@tenaro/eslint-config/base"
import { defineConfig } from "eslint/config"

export default defineConfig([
  ...createBaseConfig(import.meta.dirname),
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      // 根入口会启动 i18next；认证 adapter 只读协商与错误词条。
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@tenaro/i18n",
              message: "Import @tenaro/i18n/locale or @tenaro/i18n/catalog.",
            },
            {
              name: "@tenaro/i18n/react",
              message: "Database must not import the UI i18n runtime.",
            },
          ],
        },
      ],
    },
  },
])
