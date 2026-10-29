# Docker Compose 不可变发行包

发行由同一套实际镜像完成安装、升级、安全事实回退、Files 字节保留与维护恢复，再进行镜像扫描、SBOM 和最终 manifest 生成。发行包不携带环境文件、密钥或测试数据库备份。

## 生成

```sh
RELEASE_ROLLBACK_REF=<已接受的真实提交> node infra/release/verify.mjs <version> <new-release-directory>
```

`result.json` 只在完整恢复和本轮资源清理完成后标为 accepted。它绑定实际运行镜像及构建前取得的源码 tar/SHA-256；源码快照不包含 ignored 环境文件与依赖目录。Git 基线与源码快照共同描述有本地修改的测试来源，不把基线提交误称为快照的全部内容。

本地 gate 先执行完整 verify 和 release，再由生成器接收该轮记录。生成器拒绝未完成必要验收或源码校验不符的记录，对同一批 image ID 保存 Docker archive、生成 CycloneDX SBOM，并记录 HIGH/CRITICAL 漏洞。扫描采用 `report-only` 策略：发现漏洞不阻断发行，扫描工具执行失败或报告缺失仍停止打包；缺最终 `manifest.json` 的目录不能作为发行包。`security-review.json` 记录扫描器、策略、每个镜像的发现数量和有修复版本数量。扫描工具版本与 DB 时间保留在原报告中。manifest 包含镜像平台、全部源码/镜像/报告文件 SHA-256；安装目标须使用对应平台。

组件自身的配置、许可证、NOTICE、开发/升级/恢复指南保留于 `source`；`source.tar` 对应被验收的源码快照。包内 Compose 和 `source/infra/images.env` 把基础服务固定到验收时实际运行的 image ID，以便从 Docker archive 离线加载；这些固定输出也纳入 manifest 哈希。源码和包内发行 Compose 均不包含在线构建定义。`release.env.example` 填入该批应用/Worker/Migrator 的不可变 image ID，其他部署配置由安装方提供。

仓库内部文件和目录符号链接在 `source` 中展开为实体文件并纳入逐文件校验；链接目标须位于规范化后的源码目录内。原 `source.tar` 保留验收时的链接与源码快照，不以展开后的部署副本改写验收哈希。

开发、测试和发行共用 `infra/images.env` 中锁定版本与摘要的上游标准镜像；Node 与 nginx 构建参数也从该清单提供，pnpm 版本由根 `package.json` 的 `packageManager` 决定。不再维护第三方源码、Go 工具链或系统库补丁，也不再执行基础镜像准备构建。镜像和扫描器取自已验收源码快照中的清单，不使用打包时工作区的其他版本。

PostgreSQL 18.6/Alpine 与 Redis 7.4.5/Alpine 保持现有发行基线。已有 Bookworm 数据经[专用基础迁移](backup-restore.md#bookworm-到-alpine-的基础发行迁移)停写、逻辑恢复到新卷并重建索引，明确采用目标排序；不挂载旧 PostgreSQL 卷。Redis 用旧 RDB 验证键值、待处理顺序与延迟分数。标准 Collector、Prometheus、Jaeger 与 Mailpit 仍须通过实际观测链路和告警规则验收。

报告的 `FixedVersion` 为空只表示该扫描数据库未列出修复版本。报告模式不代表已修复漏洞；保留原始发现，后续通过升级上游镜像处理。

## 使用

先用正式入口校验全部文件和目标平台，再加载每个不可变镜像并核对实际 ID：

```sh
node <release-directory>/source/infra/release/load.mjs <release-directory>
```

环境文件保存在发行包目录以外。进入 `source` 目录，按 [安装升级指南](upgrade.md)配置环境并执行正式发布入口。保留上一已接受版本的发行包，回退目标需要对应实际验收，不能只依据版本号推断。

本地日志、SBOM、扫描与验收证据不表示已经在真实服务器、TLS 或外部邮件/OAuth 环境部署成功。本项目本次交付目标是 Docker Compose 包与本地安装升级回退恢复验收。
