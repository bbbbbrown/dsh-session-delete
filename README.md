# dsh-session-delete

English | [中文](README.zh.md)

A DeepSeek Harness profile bundle that adds a **permanent delete** action to
archived sessions in the Web sidebar.

![Delete button on an archived session](docs/screenshot.png)

## Why

In DSH, "Archive" only adds the session id to a durable archive set: the log
stays on disk and the row is hidden or greyed out. DSH ships no delete button
and no CLI command for a stored session. This bundle adds one, for archived
sessions only.

## Features

- A trash hover button on every archived session row, after Archive and Pin.
- A confirmation dialog that names the session and states that deletion is
  permanent.
- The row disappears from the sidebar after the client refreshes the session
  list.
- A row that a delete could not remove (the session is still resident in the
  Host) stays dimmed and archived, carries a struck-out icon, and shows one
  explanation line on its hover card instead of the delete button.

## What deletion removes

| Data | Path |
| --- | --- |
| Session log directory | `$DSH_HOME/sessions/<project>/<session-id>/` |
| Projection cache record | `$DSH_HOME/storages/session_projcache/sessions/<session-id>.json` |
| Archive record | the id in `$DSH_HOME/storages/workspace.json` → `archivedSessionIds` (kept while the session is still resident, so its leftover row stays dimmed and hidden by the default filter) |

`$DSH_HOME` defaults to `~/.dsh`.

**Deletion is permanent — there is no recycle bin and no undo.**

## Refusals

The Host refuses the deletion, and the dialog shows the reason, when the
session:

- is no longer archived;
- still reports running work through the workspace activity providers;
- no longer exists in session persistence;
- has no materialized artifact;
- exists only in memory (nothing is written to disk yet);
- has a storage layout this bundle does not recognize.

A refused deletion writes nothing, including the archive set.

## Install

`dsh plugin` and **Plugins → Add plugin** install bundles with pnpm, so pnpm
must be available on `PATH`.

### Plugin Manager

Open **Plugins → Add plugin**, choose the cloned directory, then reload the
page. Restart `dsh web` if the bundle row reports `restart-required`.

### dsh plugin

```bash
# from a local checkout
dsh plugin --profile web add /path/to/dsh-session-delete

# or straight from GitHub
dsh plugin --profile web add github:bbbbbrown/dsh-session-delete
```

Then restart `dsh web` and refresh the page.

## Usage

1. Archive the session, or switch the sidebar filter to
   **All conversations (show archived)**.
2. Hover the archived row and click the trash button.
3. Confirm **Delete permanently**.

## How it works

- `client.js` registers a hover button in the
  `sidebar.workspaces.session.row.action` slot, a struck-out icon in
  `sidebar.session.row.trailing`, one explanation line in
  `sidebar.session.row.hover`, and a confirmation dialog in `shell.overlay`.
  It posts with
  `ctx.connection.rpc.call('/api', 'session-delete/delete', { sessionId })` and
  asks `session-delete/residuals` which rows a delete left behind.
- `index.js` owns the exact route `POST /api/session-delete/delete` through
  `ctx.connection.fetch.register`, plus `POST /api/session-delete/residuals`
  for the leftover rows. It validates the session id, asks the
  archive set and the `workspace/session-activity` waterfall, removes the
  artifact directory and the projection-cache record, then drops the archive
  id last so a failed file deletion stays visible as still archived.

## Troubleshooting

### `spawn pnpm ENOENT`

Install pnpm and make it available on `PATH`, then retry. Only on an offline
machine where pnpm cannot be installed, wire the bundle by hand:

1. Make the package resolvable from the profile:

   ```bash
   mkdir -p "$DSH_HOME/profiles/web/node_modules"
   ln -s /absolute/path/to/dsh-session-delete \
     "$DSH_HOME/profiles/web/node_modules/dsh-session-delete"
   ```

2. Add the dependency and the bundle row to
   `$DSH_HOME/profiles/web/package.json`:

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

3. Restart `dsh web` and refresh the page.

This bypasses the plugin manager's checks; prefer a normal install whenever
pnpm is available.

### The button does not appear

Check the `dsh web` startup output for `entry did not activate`. The bundle
relies on Host and Client extension points; after a DSH upgrade, a renamed
seam is the first thing to inspect.

## Compatibility

Tested with DeepSeek Harness `0.2.2-rc.5`. The bundle uses the Host
Fetch-route seam (`ctx.connection.fetch.register`), the Client slot APIs, and
the workspace activity waterfall. Re-test after upgrading DSH.

## Limitations

- Deletion is permanent.
- The button lives in the row's hover strip, like Archive and Pin; hoverless
  layouts hide that strip.
- The action is user-only and deliberately not exposed as an agent tool.
- A Session that is still live in the Host keeps its row until `dsh web`
  restarts, because a plugin cannot dispose another owner's Agent. Its log and
  projection cache are removed immediately; the archive entry is kept so the
  leftover row stays dimmed, out of the default view, and marked with a
  struck-out icon. The leftover id is inert after the restart.
- Unarchiving a leftover row turns it back into an ordinary (still resident)
  row; archive it again to restore the marker.
- The artifact path must be the session's own directory (`<...>/<session-id>/`),
  or the delete is refused.

## Uninstall

```bash
dsh plugin --profile web remove dsh-session-delete
```

For a manual install, remove the dependency and the bundle entry from
`$DSH_HOME/profiles/web/package.json` and delete the symlink.

## Development

```
.
├── index.js            Host half: guards and the delete route
├── client.js           Client half: row button, dialog, locale, styles
├── cordis.patch.yml    Inserts the plugin row into the profile
├── package.json        Bundle manifest, client manifest, exports
├── icon.svg            Plugin Manager icon
├── locale/             Plugin Manager title, description, detail path
└── docs/               Plugin Manager detail page
```

The package name, the `id` in `client.js`, and the `name` in
`cordis.patch.yml` must stay identical. To test the Host route in isolation,
run a second DSH instance with a disposable home and post the RPC envelope:

```bash
curl -b cookies -H 'content-type: application/json' \
  -d '{"type":"client-request","rpcId":"11111111-1111-4111-8111-111111111111","method":"session-delete/delete","payload":{"sessionId":"session-..."}}' \
  http://127.0.0.1:<port>/api/session-delete/delete
```

## License

MIT
