ARG NODE_IMAGE
FROM ${NODE_IMAGE}
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# 原生 CLI 安装不完整时 npm 仍可能成功退出，验证可执行后才缓存安装层。
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" && pnpm --version
COPY packages/database/package.json packages/database/package.json
COPY packages/i18n/package.json packages/i18n/package.json
COPY packages/permissions/package.json packages/permissions/package.json
COPY packages/eslint-config/package.json packages/eslint-config/package.json
COPY packages/typescript-config/package.json packages/typescript-config/package.json
RUN pnpm install --frozen-lockfile --filter @tenaro/database... --prod
COPY packages/database/src packages/database/src
COPY packages/database/migrations packages/database/migrations
USER node
WORKDIR /workspace/packages/database
CMD ["node", "src/migrate.ts"]
