# Archived session delete

Adds one destructive action that the shipped sidebar does not offer: deleting an
archived Session for good instead of only hiding it.

## What it adds

- A trash hover button on every **archived** Session row, after the Archive and
  Pin buttons. It is absent on live rows, so a Session must be archived first.
- A confirmation dialog that names the Session and states that deletion cannot
  be undone.
- A struck-out icon after the time label of a row whose delete left the
  Session resident in the Host, with one explanation line on that row's hover
  card. Such a row keeps its archived styling, stays out of the default
  sidebar view, and no longer offers the delete button.

## What deletion removes

After confirmation the Host permanently removes:

- the Session's JSONL artifact directory under `$DSH_HOME/sessions/`;
- the Session's record in the projection cache under
  `$DSH_HOME/storages/session_projcache/sessions/`;
- the Session's id from the registry-global archive set, so no stale archived
  row remains — unless the Host still holds the Session in memory. A resident
  Session keeps its archive entry: the row stays listed, stays dimmed, and is
  marked as deleted until the Host restarts, because a plugin cannot dispose
  another owner's Agent.

A Session with no resident runtime disappears from the sidebar after the client
refreshes the Host Session list.

## Refusals

The Host refuses the deletion, and the dialog shows the reason, when the
Session is no longer archived, still reports running work through the
workspace activity providers, no longer exists in session
persistence, has no materialized artifact, exists only in memory (nothing
written to disk yet), or has a storage layout this bundle does not recognize. A refused deletion writes no archive change.

## Limitations

- Deletion is permanent: there is no recycle bin and no undo.
- The button lives in the row's hover strip, the same surface that carries
  Archive and Pin; hoverless layouts hide that strip.
- The action is user-only. It is deliberately not exposed as an agent tool,
  because it destroys data that cannot be reconstructed.
- A row left behind by a resident Session disappears only when `dsh web`
  restarts. The archive entry it keeps is inert from then on.
