# dsh-session-delete

[English](README.md) | 中文

一个 DeepSeek Harness 的 profile bundle：给 Web 侧栏里**已归档**的会话加上
**永久删除**按钮。

![归档会话上的删除按钮](docs/screenshot.png)

## 为什么需要它

在 DSH 里，“归档”只是把会话 id 写进全局归档集合：日志仍然留在磁盘上，侧栏
只是把它隐藏或灰显。DSH 本身既没有删除按钮，也没有删除会话的 CLI 命令。这个
bundle 补上这个入口，且只对已归档会话开放。

## 功能

- 每个已归档会话行末尾（归档、置顶按钮之后）多一个垃圾桶悬停按钮。
- 一个确认对话框，显示会话名称，并说明删除不可撤销。
- 确认后刷新会话列表，该行从侧栏消失。
- 删不掉的行（会话仍驻留在 Host 内存里）会保持灰色和归档状态，尾部显示一个圈叉图标，悬停卡片上写明原因，删除按钮不再出现。

## 删除会清掉什么

| 数据 | 路径 |
| --- | --- |
| 会话日志目录 | `$DSH_HOME/sessions/<项目目录>/<session-id>/` |
| 投影缓存记录 | `$DSH_HOME/storages/session_projcache/sessions/<session-id>.json` |
| 归档记录 | `$DSH_HOME/storages/workspace.json` → `archivedSessionIds` 中的 id（会话仍驻留时保留，让残留行保持灰色、默认视图不显示） |

`$DSH_HOME` 默认是 `~/.dsh`。

**删除不可恢复，没有回收站，也没有撤销。**

## 拒绝条件

以下情况 Host 会拒绝删除，对话框会显示原因：

- 会话已不再归档；
- 仍通过 workspace 活动提供者报告进行中的工作；
- 在会话持久化中已不存在；
- 没有已落盘的日志文件；
- 只存在于内存中（尚未写入磁盘）；
- 存储布局无法识别。

被拒绝的删除不会写入任何东西，包括归档集合。

## 安装

`dsh plugin` 和 **Plugins → Add plugin** 都用 pnpm 安装 bundle，因此 `PATH`
上需要有 pnpm。

### Plugin Manager

打开 **Plugins → Add plugin**，选择克隆下来的目录，然后刷新页面。如果插件行
显示 `restart-required`，重启 `dsh web`。

### dsh plugin

```bash
# 本地目录
dsh plugin --profile web add /path/to/dsh-session-delete

# 或直接从 GitHub 安装
dsh plugin --profile web add github:bbbbbrown/dsh-session-delete
```

然后重启 `dsh web` 并刷新页面。

## 用法

1. 先归档会话，或把侧栏筛选切到 **全部对话（显示已归档）**。
2. 悬停归档行，点击垃圾桶按钮。
3. 确认 **永久删除**。

## 工作原理

- `client.js` 在 `sidebar.workspaces.session.row.action` 槽注册悬停按钮，在
  `sidebar.session.row.trailing` 注册圈叉图标，在 `sidebar.session.row.hover`
  注册说明行，在 `shell.overlay` 注册确认对话框；通过
  `ctx.connection.rpc.call('/api', 'session-delete/delete', { sessionId })`
  发给 Host，并用 `session-delete/residuals` 查询删除后留下的残留行。
- `index.js` 用 `ctx.connection.fetch.register` 注册精确路由
  `POST /api/session-delete/delete` 与 `POST /api/session-delete/residuals`：
  校验会话 id，检查归档集合与 `workspace/session-activity` waterfall，删除日志
  目录和投影缓存；会话已不再驻留时才移除归档 id——这样文件删除失败时会话仍以
  “已归档”可见，不会出现隐藏的孤儿；仍驻留的会话保留归档记录，由残留接口告诉
  Client 该行已删除。

## 常见问题

### `spawn pnpm ENOENT`

先安装 pnpm 并确保它在 `PATH` 上后重试。只有在完全离线、装不了 pnpm 的机器
上，才手工接线：

1. 让 profile 能解析到包：

   ```bash
   mkdir -p "$DSH_HOME/profiles/web/node_modules"
   ln -s /absolute/path/to/dsh-session-delete \
     "$DSH_HOME/profiles/web/node_modules/dsh-session-delete"
   ```

2. 在 `$DSH_HOME/profiles/web/package.json` 里加依赖和 bundle 条目：

   ```json
   {
     "dependencies": {
       "dsh-session-delete": "link:/absolute/path/to/dsh-session-delete"
     },
     "dsh": {
       "profile": {
         "bundles": ["...", "dsh-session-delete"]
       }
     }
   }
   ```

3. 重启 `dsh web` 并刷新页面。

这会绕过插件管理器的检查；只要 pnpm 可用，优先用正常安装方式。

### 按钮不出现

看 `dsh web` 启动输出里有没有 `entry did not activate`。bundle 依赖 Host 和
Client 的扩展点，DSH 升级后若某个 seam 改名，这里会最先报错。

## 兼容性

在 DeepSeek Harness `0.2.2-rc.5` 上验证。bundle 用到 Host 的 Fetch 路由
seam（`ctx.connection.fetch.register`）、Client 槽 API，以及 workspace 活动
waterfall。升级 DSH 后请重新验证。

## 限制

- 删除不可恢复。
- 按钮位于行尾悬停条，与归档、置顶同一区域；无悬停的布局会隐藏该区域。
- 该操作仅限用户执行，刻意没有暴露成 agent 工具。
- 仍驻留在 Host 内存中的会话，删除后行要等 `dsh web` 重启才消失（插件无权销毁别人的 Agent）。日志与投影缓存会立即清掉；归档记录保留，使残留行保持灰色、默认视图不显示，并用圈叉图标替代删除按钮。重启后该归档 id 不再被使用。
- 对残留行点“取消归档”会让它变回普通行（仍驻留内存）；再次归档即可恢复标记。
- 日志路径必须正好是会话自己的目录（`<...>/<session-id>/`），否则拒绝删除。

## 卸载

```bash
dsh plugin --profile web remove dsh-session-delete
```

手工安装的话，从 `$DSH_HOME/profiles/web/package.json` 删掉依赖和 bundle
条目，再删除软链。

## 开发

```
.
├── index.js            Host 半：检查与删除路由
├── client.js           Client 半：行按钮、对话框、locale、样式
├── cordis.patch.yml    把插件行插入 profile
├── package.json        bundle 清单、client 清单、exports
├── icon.svg            Plugin Manager 图标
├── locale/             Plugin Manager 标题、描述、详情路径
└── docs/               Plugin Manager 详情页
```

`package.json` 的包名、`client.js` 里的模块 `id`、`cordis.patch.yml` 里的
`name` 必须保持一致。单独验证 Host 路由时，用一次性的 `DSH_HOME` 起第二个
实例，然后直接发 RPC 信封：

```bash
curl -b cookies -H 'content-type: application/json' \
  -d '{"type":"client-request","rpcId":"11111111-1111-4111-8111-111111111111","method":"session-delete/delete","payload":{"sessionId":"session-..."}}' \
  http://127.0.0.1:<port>/api/session-delete/delete
```

## 许可证

MIT
