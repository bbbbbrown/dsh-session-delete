/**
 * Host half of the archived-session delete bundle.
 *
 * The Web client's hover button posts to an exact `/api` route owned by this
 * bundle (`POST /api/session-delete/delete`). The route permanently removes
 * one archived Session: its JSONL artifact directory, its projection-cache
 * record, and its entry in the Workspace archive set. It refuses every
 * Session that is not archived, still live, or still reporting activity.
 *
 * @module dsh-session-delete
 */
import { rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

/** Plugin name used in profile diagnostics. */
export const name = 'session-delete'

/** Host capabilities the delete route needs. */
export const inject = ['sessionPersistence', 'workspaceRegistry', 'connection', 'agents']

/** Exact authenticated Fetch route under the shared `/api` channel. */
const ROUTE = '/api/session-delete/delete'

/** Endpoint identity the Client posts, carried in the request envelope. */
const ENDPOINT = 'session-delete/delete'

/**
 * Build one Connection RPC failure result.
 * @param code - stable machine-readable failure code.
 * @param message - human-readable reason, shown by the Client when it has no localized line.
 * @param details - extra structured facts for diagnostics.
 * @returns the failed RPC result.
 */
function failure(code, message, details = {}) {
  return { ok: false, error: { code, message, details } }
}

/**
 * Answer one decoded Client request envelope with an RPC result envelope.
 * @param rpcId - the caller's correlation id, echoed unchanged.
 * @param result - success or failure payload.
 * @returns the JSON response the Client's generic RPC caller validates.
 */
function envelope(rpcId, result) {
  return Response.json({ type: 'server-response', rpcId, result })
}

/**
 * Register the delete route for the lifetime of this plugin.
 * @param ctx - Host plugin context carrying persistence, workspace, and connection.
 */
export function apply(ctx) {
  const storagesRoot = join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'storages')
  const projectionRecord = id => join(storagesRoot, 'session_projcache', 'sessions', `${id}.json`)

  /**
   * Permanently delete one archived Session after every guard passed.
   * @param payload - the Client payload; only `sessionId` is read.
   * @returns the RPC result for the response envelope.
   */
  async function deleteSession(payload) {
    const sessionId = typeof payload === 'object' && payload !== null && typeof payload.sessionId === 'string'
      ? payload.sessionId
      : undefined
    if (sessionId === undefined || !/^session-[0-9A-Za-z-]{1,128}$/.test(sessionId)) {
      return failure('plugin/bad-request', 'a session id is required')
    }

    // An archived Session may keep an idle Agent resident in this Host: archiving
    // stops its work but does not dispose the agent. Residency is therefore not
    // "running"; the activity providers below are the authority on that.
    if (!ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
      return failure('session/archived-required', 'only archived sessions can be deleted')
    }

    const snapshot = await ctx.sessionPersistence.stat(sessionId)
    if (snapshot === undefined) {
      // A live Session that never materialized (or whose artifact went away)
      // exists only in this Host's memory: its Agent keeps the row listed until
      // the process restarts, and a third-party plugin cannot dispose that Agent.
      if (ctx.agents.get(sessionId) !== undefined) {
        return failure('session/pending', 'the session only exists in memory and has no artifact to delete')
      }
      // Nothing on disk and nothing live: the archive entry is stale. Dropping it
      // removes the archived row without touching any other Session.
      await ctx.workspaceRegistry.unarchiveSession(sessionId)
      return { ok: true, value: { sessionId, deleted: true } }
    }
    const artifactPath = snapshot.location?.path
    if (artifactPath === undefined) {
      return failure('session/no-artifact', 'the session has no materialized artifact to delete')
    }

    const activity = await ctx.waterfall('workspace/session-activity', { sessionId }, () => Promise.resolve([]))
    if (activity.length > 0) {
      return failure('session/activity', 'the session still reports running work', { activity })
    }

    // Only delete the directory this persistence backend owns: the artifact's
    // parent is the Session-owned directory named after the id. Anything else
    // (an unexpected backend layout) is refused instead of guessed at.
    const sessionDir = dirname(artifactPath)
    if (basename(sessionDir) !== sessionId) {
      return failure('session/artifact-path', 'the session artifact does not live in its own directory')
    }

    await rm(sessionDir, { recursive: true, force: true })
    await rm(projectionRecord(sessionId), { force: true })
    // The archive set is registry-global; removing the id last keeps a failed
    // file deletion visible as "still archived" instead of hiding the Session.
    await ctx.workspaceRegistry.unarchiveSession(sessionId)

    return { ok: true, value: { sessionId, deleted: true } }
  }

  ctx.effect(() => {
    const dispose = ctx.connection.fetch.register({
      path: ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        let body
        try {
          body = await request.json()
        } catch {
          return new Response('body is not JSON', { status: 400 })
        }
        if (typeof body !== 'object' || body === null
          || body.type !== 'client-request' || typeof body.rpcId !== 'string' || body.method !== ENDPOINT) {
          return new Response('invalid client-request envelope', { status: 400 })
        }
        return envelope(body.rpcId, await deleteSession(body.payload))
      },
    })
    return () => { void dispose() }
  }, 'session-delete: delete route')
}
