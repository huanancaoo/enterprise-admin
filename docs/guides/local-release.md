# Docker Compose 源码部署与回退

部署包含 PostgreSQL 18.6/Alpine、Redis 7.4.5/Alpine、Mailpit、一次性 Migrator、API、独立 Worker、租户/平台 SPA、OTel Collector、Prometheus 与 Jaeger。Files 默认使用部署项目的专属持久卷，也支持显式配置已有的私有 S3 bucket。已有 Bookworm 实例先按[基础环境迁移](backup-restore.md#bookworm-到-alpine-的基础发行迁移)迁移到 Alpine 新卷。

## 构建与部署

在部署机上克隆仓库，检出包含二次开发改动的目标提交，并从仓库根目录构建。构建使用锁定的 Node、pnpm 和依赖版本。API 与 Worker 以 node 用户运行，两个 SPA 以 nginx 用户运行。部署凭据文件保存在构建上下文之外。

```sh
. ./infra/images.env
revision=$(git rev-parse HEAD)
(
  set -e
  for target in api worker tenant platform migrator; do
    docker build -f infra/release/Dockerfile --target "$target" \
      --build-arg "NODE_IMAGE=$NODE_IMAGE" --build-arg "NGINX_IMAGE=$NGINX_IMAGE" \
      --build-arg "RELEASE_REVISION=$revision" -t "tenaro-$target:$revision" .
  done
)
```

复制[部署环境模板](../../infra/release/.env.example)到私有环境文件，填写随机数据库密码、认证密钥、邮件加密密钥与五个实际镜像 ID。用 `docker image inspect --format '{{.Id}}' "tenaro-api:$revision"` 读取 API 镜像 ID，其余构建目标同样读取。迁移 URL 密码须对应 migrator 角色，URL 特殊字符需编码。GitHub OAuth、外部邮件和 S3 连接由部署方提供。Mailpit 用于本地邮件验收。

同一安装的升级和回退继续使用同一份数据库、认证及加密配置。空卷 bootstrap 创建角色，已有数据库不重设密码。CLI、Migrator、API 与 Worker 分别得到其运行所需凭据。

部署前拉取 `infra/images.env` 中锁定摘要的上游镜像。

```sh
docker compose --env-file infra/images.env --env-file /private/path/release.env \
  -f compose.release.yaml pull postgres redis mailpit otel-collector prometheus tracing

node infra/release/publish.mjs tenaro-local-release /private/path/release.env
```

发布持有该主机对应 Compose project 的排他锁。先校验全部镜像已存在并检查旧/目标 Worker 的任务目录，再启动基础设施，执行正式迁移链与 Files 卷初始化，依次等待 API、当前启动 Worker 的 `worker_ready`、双 SPA，最后核对两入口的登录页、Session 和 API 错误代理。镜像缺失时尚未进行数据操作；迁移失败不会替换已有应用容器；Worker 不就绪不会发布 SPA。

## 回退边界

回退替换已接受版本的 API、Worker 和双 SPA image ID，保留当前 Migrator、持久卷、认证密钥和邮件加密密钥，再经过相同发布入口。数据库只向前迁移。组织停用、成员移除和平台撤权是当前事实，旧镜像仍必须拒绝相应旧会话。

目标 Worker 必须支持当前已注册的每个任务类型；缺少类型时发布在迁移和替换容器之前停止。任务失败和未知类型不会执行旧处理器。历史 Worker 的真实源码、Dockerfile 与实际 image ID 参与回退断言，重新打 tag 不构成版本回退。

回退验收限定具体提交及镜像。`7fd7b5e` 的基础 Worker 目录为空，只能作为基础运行时的历史证据；它不能作为新增业务任务的完整安全回退目标。新增任务的可回退基线须先具备完整处理器并通过当轮正式验收。

## 可复现验收

```sh
RELEASE_ROLLBACK_REF=<已接受的真实提交> pnpm test:release
```

独立串行 release project 使用随机 project、端口、密码和专属数据卷；构建前先冻结不含 ignored 凭据/依赖的源码 tar，再从该快照构建候选镜像，历史镜像从明确 Git 提交及其 Dockerfile 构建。测试覆盖：

- 真实 SQL 迁移失败阻断首装，升级失败保留原容器及 ledger。
- 正式注册、邮件验证、登录、邀请、平台 CLI 任职、TOTP 与代理路由。
- 候选发布、停用/移除/撤权、实际旧镜像回退，以及同一旧 Cookie 的安全拒绝。
- Local 文件上传、发布、升级、回退及恢复后真实字节保留。
- 停写备份 PostgreSQL、Redis、Local Files；新专属卷恢复业务事实、旧 session 与原文件字节。
- S3 私有对象停写备份到新空 prefix，正式 HTTP 下载原字节。
- Worker 任务目录阻断、独立进程、真实 Redis 持久状态、正式遥测传输与本地告警规则。

证据保存在系统临时目录 `tenaro-release-*`。完整验收和资源清理成功后，`result.json` 标为 accepted。测试清理该轮创建的资源。备份目录含私有数据，按 [备份恢复指南](backup-restore.md)保存。

安装与升级见[升级指南](upgrade.md)，观测端口及规则见[观测指南](observability.md)。验收覆盖本机回环 HTTP 与 Compose。真实服务器、TLS、外部 OAuth、邮件和告警投递须在相应环境验收。
