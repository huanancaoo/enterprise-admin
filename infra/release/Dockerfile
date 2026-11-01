ARG NODE_IMAGE
ARG NGINX_IMAGE
FROM ${NODE_IMAGE} AS build
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# 原生 CLI 安装不完整时 npm 仍可能成功退出，验证可执行后才缓存安装层。
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" && pnpm --version
COPY apps/api apps/api
COPY apps/tenant apps/tenant
COPY apps/platform apps/platform
COPY apps/worker apps/worker
COPY packages packages
RUN --mount=type=cache,id=tenaro-pnpm,target=/pnpm/store,sharing=locked pnpm install --store-dir=/pnpm/store --frozen-lockfile --filter api... --filter tenant... --filter platform... --filter worker...
RUN pnpm -r --filter api... --filter tenant... --filter platform... --filter worker... build
RUN --mount=type=cache,id=tenaro-pnpm,target=/pnpm/store,sharing=locked pnpm --filter api deploy --prod --store-dir=/pnpm/store /runtime-api
RUN --mount=type=cache,id=tenaro-pnpm,target=/pnpm/store,sharing=locked pnpm --filter @tenaro/database deploy --prod --store-dir=/pnpm/store /runtime-database

FROM ${NODE_IMAGE} AS runtime
# 运行镜像无需安装工具；系统库随上游镜像统一升级。
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
ENV NODE_ENV=production

FROM runtime AS api
WORKDIR /workspace/apps/api
COPY --from=build /runtime-api ./
ARG RELEASE_REVISION
LABEL org.opencontainers.image.revision=$RELEASE_REVISION
ENV NODE_ENV=production
RUN mkdir -p /data/files && chown node:node /data/files && chmod 0700 /data/files
USER node
WORKDIR /workspace/apps/api
CMD ["node", "dist/main.js"]

FROM runtime AS migrator
WORKDIR /workspace/packages/database
COPY --from=build /runtime-database ./
ARG RELEASE_REVISION
LABEL org.opencontainers.image.revision=$RELEASE_REVISION
USER node
CMD ["node", "src/migrate.ts"]

FROM ${NGINX_IMAGE} AS web
COPY infra/release/nginx.conf /etc/nginx/nginx.conf
ARG RELEASE_REVISION
LABEL org.opencontainers.image.revision=$RELEASE_REVISION
USER nginx
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]

FROM web AS tenant
COPY --from=build /workspace/apps/tenant/dist /usr/share/nginx/html

FROM web AS platform
COPY --from=build /workspace/apps/platform/dist /usr/share/nginx/html

FROM ${NODE_IMAGE} AS worker-build
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" && pnpm --version
COPY apps/worker apps/worker
COPY packages packages
RUN --mount=type=cache,id=tenaro-pnpm,target=/pnpm/store,sharing=locked pnpm install --store-dir=/pnpm/store --frozen-lockfile --filter worker...
RUN pnpm -r --filter worker... build
RUN --mount=type=cache,id=tenaro-pnpm,target=/pnpm/store,sharing=locked pnpm --filter worker deploy --prod --store-dir=/pnpm/store /runtime-worker

FROM runtime AS worker
WORKDIR /workspace/apps/worker
COPY --from=worker-build /runtime-worker ./
ARG RELEASE_REVISION
LABEL org.opencontainers.image.revision=$RELEASE_REVISION
ENV NODE_ENV=production
USER node
WORKDIR /workspace/apps/worker
CMD ["node", "dist/main.js"]
