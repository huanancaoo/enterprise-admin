import { createReactConfig } from "@tenaro/eslint-config/react-internal"

export default [
  { ignores: ["src/generated/**"] },
  ...createReactConfig(import.meta.dirname),
]
