# Jobs

任务基础设施通过 `@workspace/jobs` 提供任务定义、配置和 BullMQ 运行时。根入口不注册具体业务任务。

项目导入导出的注册表由 `@workspace/jobs/project-exchange` 提供，HTTP 提交和 Worker 使用同一套输入、权限、资源授权及幂等规则。文件编解码与项目写入实现仅在任务执行时加载；动态导入仍处于 Worker 的原租户事务内。

业务 Worker 通过 `@workspace/jobs/business-task-runtime` 的 `startBusinessTaskRuntime({ pool, config, registry })` 接入持久业务任务。该 module 在消费前安装状态观察，并统一持有恢复派发、消费与状态结算的生命周期。调用返回的 `close()` 会依次等待派发停止、活动任务退出、最后一笔状态结算完成；进程入口在此后关闭数据库连接池和遥测。

通用任务仍使用 `startTaskWorker`；业务任务的观察和派发属于业务运行时内部实现，不由进程入口分别组装。
