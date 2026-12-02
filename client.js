/**
 * Client half of the archived-session delete bundle.
 *
 * Adds one hover button (after Archive and Pin) to every archived Session row
 * in the sidebar and owns the confirmation dialog. The button calls the
 * bundle's Host RPC channel, which permanently deletes the Session.
 */
window.__ModuleLoader__.load({
  id: 'dsh-session-delete',
  factory(require) {
    const React = require('react')
    const { useEffect, useRef, useState } = React

    /** Client locale namespace owned by this bundle. */
    const NS = 'session-delete'
    /** Shared Host RPC channel and the endpoint owned by the Host half. */
    const CHANNEL = '/api'
    const ENDPOINT = 'session-delete/delete'

    const zh = {
      'action.delete': '删除归档会话',
      'dialog.title': '永久删除此会话？',
      'dialog.desc': '“{title}”的全部对话记录将被永久删除，无法恢复。会话日志、投影缓存和归档记录会一并清理。',
      'dialog.cancel': '取消',
      'dialog.confirm': '永久删除',
      'dialog.pending': '正在删除…',
      'error.notArchived': '只能删除已归档的会话，请先归档。',
      'error.activity': '会话仍有进行中的工作，无法删除。',
      'error.notFound': '会话已不存在。',
      'error.pending': '该会话只存在于内存中（尚未写入磁盘），重启 dsh web 后会自动消失，当前无法永久删除。',
      'error.noArtifact': '会话没有可删除的日志文件。',
      'error.artifactPath': '会话的存储布局无法识别，已取消删除。',
      'error.fallback': '删除失败：{message}',
    }

    const en = {
      'action.delete': 'Delete archived session',
      'dialog.title': 'Permanently delete this session?',
      'dialog.desc': 'All conversation history of “{title}” is deleted permanently and cannot be restored. The session log, projection cache, and archive record are removed together.',
      'dialog.cancel': 'Cancel',
      'dialog.confirm': 'Delete permanently',
      'dialog.pending': 'Deleting…',
      'error.notArchived': 'Only archived sessions can be deleted. Archive it first.',
      'error.activity': 'The session still has work in progress and cannot be deleted.',
      'error.notFound': 'The session no longer exists.',
      'error.pending': 'The session exists only in memory (nothing is written to disk yet). It disappears when dsh web restarts and cannot be deleted now.',
      'error.noArtifact': 'The session has no log file to delete.',
      'error.artifactPath': 'The session storage layout is not recognized; nothing was deleted.',
      'error.fallback': 'Delete failed: {message}',
    }

    const styles = `
.dsd-row-action {
  display: inline-flex;
  flex: none;
  margin: -4px;
}
.dsd-row-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-xs, 4px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #81858c);
  cursor: pointer;
}
.dsd-row-button:focus-visible {
  outline-offset: -2px;
}
@media (hover: hover) {
  .dsd-row-button:hover {
    color: var(--dsw-alias-label-primary, #111827);
  }
}
.dsd-tooltip {
  position: fixed;
  z-index: 1100;
  display: none;
  align-items: center;
  gap: 8px;
  width: max-content;
  max-width: min(50vw, calc(100vw - 24px));
  box-sizing: border-box;
  padding: 3px 7px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-tooltip-bg, #23262b);
  color: var(--dsw-alias-tooltip-label, #f5f6f7);
  font-size: 13px;
  line-height: 20px;
  white-space: pre-line;
  overflow-wrap: break-word;
  pointer-events: none;
}
.dsd-tooltip[data-open="true"] {
  display: inline-flex;
  animation: dsd-tooltip-in 0.15s ease;
}
@keyframes dsd-tooltip-in {
  0% { opacity: 0; }
}
.dsd-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.35);
}
.dsd-dialog {
  width: min(440px, 100%);
  box-sizing: border-box;
  padding: 20px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(127, 127, 127, 0.28));
  border-radius: 12px;
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #111827);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.24);
}
.dsd-title {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 600;
}
.dsd-desc {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--dsw-alias-label-secondary, #4b5563);
}
.dsd-error {
  margin: 0 0 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-danger, #c62828);
}
.dsd-status {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #4b5563);
}
.dsd-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.dsd-button {
  min-width: 72px;
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-secondary, rgba(127, 127, 127, 0.28));
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-primary, #111827);
  font-size: 13px;
  cursor: pointer;
}
.dsd-button:hover {
  background: var(--dsw-alias-bg-hover, rgba(127, 127, 127, 0.12));
}
.dsd-button:disabled {
  opacity: 0.6;
  cursor: default;
}
.dsd-button-danger {
  border-color: var(--dsw-alias-label-danger, #c62828);
  color: var(--dsw-alias-label-danger, #c62828);
}
`

    /** Trash outline used by the row button. */
    function TrashIcon({ size }) {
      return React.createElement('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        'aria-hidden': true,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
      React.createElement('path', { d: 'M2.5 4.5h11' }),
      React.createElement('path', { d: 'M6 4.5V3.2c0-.4.3-.7.7-.7h2.6c.4 0 .7.3.7.7v1.3' }),
      React.createElement('path', { d: 'M4.2 4.5l.7 8.1c0 .5.4.9.9.9h4.4c.5 0 .9-.4.9-.9l.7-8.1' }),
      React.createElement('path', { d: 'M6.7 7v4' }),
      React.createElement('path', { d: 'M9.3 7v4' }))
    }

    /**
     * Hover button for one archived Session row; renders nothing otherwise.
     * @param props - the row identity, the archived hook, the locale seat, and the request callback.
     * @returns the delete button or null.
     */
    function DeleteRowButton({ sessionId, displayTitle, useArchived, requestDelete, t }) {
      const archived = useArchived(set => set.has(sessionId))
      const buttonRef = useRef(null)
      const tooltipRef = useRef(null)
      const timerRef = useRef(null)

      useEffect(() => () => {
        if (timerRef.current !== null) clearTimeout(timerRef.current)
      }, [])

      if (!archived) return null

      const hideTooltip = () => {
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current)
          timerRef.current = null
        }
        const tooltip = tooltipRef.current
        if (tooltip !== null) delete tooltip.dataset.open
      }

      // The host row buttons show their themed tooltip after 500ms on the
      // bottom side, end-aligned to the button; match that timing and
      // placement with the same theme tokens.
      const showTooltip = () => {
        if (timerRef.current !== null) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          const button = buttonRef.current
          const tooltip = tooltipRef.current
          if (button === null || tooltip === null) return
          tooltip.dataset.open = 'true'
          tooltip.style.visibility = 'hidden'
          const rect = button.getBoundingClientRect()
          const width = tooltip.offsetWidth
          const height = tooltip.offsetHeight
          const margin = 12
          const gap = 6
          const left = Math.max(margin, Math.min(rect.right - width, window.innerWidth - margin - width))
          let top = rect.bottom + gap
          if (top + height > window.innerHeight - margin) {
            top = Math.max(margin, rect.top - gap - height)
          }
          tooltip.style.left = `${left}px`
          tooltip.style.top = `${top}px`
          tooltip.style.visibility = ''
        }, 500)
      }

      return React.createElement('span', {
        className: 'dsd-row-action',
        onMouseEnter: showTooltip,
        onMouseLeave: hideTooltip,
      },
      React.createElement('button', {
        ref: buttonRef,
        type: 'button',
        className: 'dsd-row-button',
        'aria-label': t('action.delete'),
        'aria-describedby': `dsd-tooltip-${sessionId}`,
        onFocus: showTooltip,
        onBlur: hideTooltip,
        onClick: event => {
          event.stopPropagation()
          hideTooltip()
          requestDelete({ sessionId, displayTitle })
        },
      }, React.createElement(TrashIcon, { size: 14 })),
      React.createElement('span', {
        ref: tooltipRef,
        id: `dsd-tooltip-${sessionId}`,
        className: 'dsd-tooltip',
        role: 'tooltip',
      }, t('action.delete')))
    }

    /**
     * Overlay seat: one confirmation form per pending request.
     * @param props - the request hook, its settlement, the Host call, and the locale seat.
     * @returns the dialog or null.
     */
    function DeleteDialog({ useRequest, settleDelete, confirmDelete, t }) {
      const request = useRequest(value => value)
      if (request === null) return null
      return React.createElement(DeleteForm, {
        key: request.sessionId,
        request,
        settleDelete,
        confirmDelete,
        t,
      })
    }

    /** One request's form: pending and error state die with the dialog. */
    function DeleteForm({ request, settleDelete, confirmDelete, t }) {
      const [pending, setPending] = useState(false)
      const [error, setError] = useState(null)

      const close = () => {
        if (!pending) settleDelete()
      }

      useEffect(() => {
        const onKeyDown = event => {
          if (event.key === 'Escape' && !pending) settleDelete()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [pending, settleDelete])

      const confirm = () => {
        setPending(true)
        setError(null)
        confirmDelete(request.sessionId).then(
          () => { settleDelete() },
          reason => {
            setPending(false)
            setError(describeFailure(reason, t))
          },
        )
      }

      return React.createElement('div', {
        className: 'dsd-overlay',
        onMouseDown: event => { if (event.target === event.currentTarget) close() },
      },
      React.createElement('div', {
        className: 'dsd-dialog',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'dsd-dialog-title',
        'aria-describedby': 'dsd-dialog-desc',
      },
      React.createElement('h2', { id: 'dsd-dialog-title', className: 'dsd-title' }, t('dialog.title')),
      React.createElement('p', { id: 'dsd-dialog-desc', className: 'dsd-desc' }, t('dialog.desc', { title: request.displayTitle })),
      error !== null && React.createElement('p', { className: 'dsd-error', role: 'alert' }, error),
      pending && React.createElement('p', { className: 'dsd-status', role: 'status' }, t('dialog.pending')),
      React.createElement('div', { className: 'dsd-actions' },
        React.createElement('button', {
          type: 'button',
          className: 'dsd-button',
          disabled: pending,
          onClick: close,
        }, t('dialog.cancel')),
        React.createElement('button', {
          type: 'button',
          className: 'dsd-button dsd-button-danger',
          disabled: pending,
          onClick: confirm,
        }, t('dialog.confirm')))))
    }

    /**
     * Localize one failed Host result; unknown codes fall back to its message.
     * @param reason - the thrown Error carrying an optional `code`.
     * @param t - locale lookup.
     * @returns the line shown inside the dialog.
     */
    function describeFailure(reason, t) {
      const code = reason !== null && typeof reason === 'object' ? reason.code : undefined
      switch (code) {
        case 'session/archived-required': return t('error.notArchived')
        case 'session/activity': return t('error.activity')
        case 'session/not-found': return t('error.notFound')
        case 'session/pending': return t('error.pending')
        case 'session/no-artifact': return t('error.noArtifact')
        case 'session/artifact-path': return t('error.artifactPath')
        default: return t('error.fallback', { message: reason instanceof Error ? reason.message : String(reason) })
      }
    }

    return {
      inject: ['slots', 'locale', 'connection', 'sessions', 'workspaces'],
      apply(ctx) {
        const sessions = ctx.get('sessions')
        const workspaces = ctx.get('workspaces')

        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-delete: dictionaries')

        ctx.effect(() => {
          const element = document.createElement('style')
          element.dataset.dshPlugin = NS
          element.textContent = styles
          document.head.append(element)
          return () => { element.remove() }
        }, 'session-delete: styles')

        // Archived membership, recomputed only when the Workspace model changes.
        let cachedState
        let cachedSet = new Set()
        const archived = {
          getSnapshot() {
            const state = workspaces.list.getSnapshot()
            if (state !== cachedState) {
              cachedState = state
              cachedSet = new Set(state.archivedSessionIds ?? [])
            }
            return cachedSet
          },
          subscribe(listener) {
            return workspaces.list.subscribe(listener)
          },
        }

        // One pending confirmation; the dialog is the only reader.
        let pendingRequest = null
        const requestListeners = new Set()
        const requestStore = {
          getSnapshot: () => pendingRequest,
          subscribe(listener) {
            requestListeners.add(listener)
            return () => { requestListeners.delete(listener) }
          },
        }
        const publish = value => {
          pendingRequest = value
          for (const listener of [...requestListeners]) listener()
        }

        const requestDelete = request => publish(request)
        const settleDelete = () => publish(null)

        const confirmDelete = async sessionId => {
          const result = await ctx.connection.rpc.call(CHANNEL, ENDPOINT, { sessionId })
          if (!result.ok) {
            const error = new Error(result.error.message)
            error.code = result.error.code
            throw error
          }
          sessions.refresh().catch(reason => {
            console.warn('session-delete: session list refresh failed', reason)
          })
        }

        ctx.slots.inject('sidebar.workspaces.session.row.action', () => ctx.slots.register({
          name: 'sidebar.workspaces.session.row.action',
          id: 'delete',
          order: 300,
          locale: NS,
          inject: () => ({ hooks: { archived }, requestDelete }),
        }, DeleteRowButton))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'session-delete-confirm',
          locale: NS,
          inject: () => ({
            hooks: { request: requestStore },
            settleDelete,
            confirmDelete,
          }),
        }, DeleteDialog))
      },
    }
  },
})
