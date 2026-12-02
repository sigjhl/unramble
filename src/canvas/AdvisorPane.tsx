import { useEffect, useRef, useState } from 'react'
import { LoaderIcon, SparklesIcon } from '../components/icons'
import type { AdvisorMessage } from './types'

interface AdvisorPaneProps {
  open: boolean
  unread: boolean
  messages: AdvisorMessage[]
  busy: boolean
  onToggle: () => void
  onAsk: (question: string) => void
  onPin: (text: string) => void
  onClear: () => void
}

function renderFormattedLine(line: string, key: string) {
  // Simple safe **bold** parser for crisp differential lists
  const parts = line.split(/(\*\*[^*]+\*\*)/g)
  return (
    <div key={key} className="adv-line">
      {parts.map((part, i) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={i}>{part.slice(2, -2)}</strong>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </div>
  )
}

export default function AdvisorPane({
  open,
  messages,
  busy,
  onToggle,
  onAsk,
  onPin,
  onClear
}: AdvisorPaneProps) {
  const [input, setInput] = useState('')
  const bodyRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (open && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight
    }
  }, [open, messages])

  const submit = () => {
    const q = input.trim()
    if (!q || busy) return
    setInput('')
    onAsk(q)
  }

  if (!open) return null

  return (
    <div className="adv-root">
      <section className="adv-drawer" role="dialog" aria-label="Clinical Advisor">
          <header className="adv-head">
            <div className="adv-head-left">
              <SparklesIcon size={14} />
              <span>Advisor</span>
              {busy && <span className="adv-searching">Searching…</span>}
            </div>
            <div className="adv-head-actions">
              {messages.length > 0 && (
                <button type="button" className="adv-head-btn" onClick={onClear} title="Clear advisor thread">
                  Clear
                </button>
              )}
              <button type="button" className="adv-head-btn" onClick={onToggle} title="Minimize">
                ×
              </button>
            </div>
          </header>

          <div className="adv-body" ref={bodyRef}>
            {messages.length === 0 ? (
              <div className="adv-empty">
                Ask for a grounded differential diagnosis or guideline check by voice (e.g., <em>"make a differential list"</em>) or type below. Clarifying questions from the board agent also appear here.
              </div>
            ) : (
              messages.map(m => (
                <div key={m.id} className={`adv-msg role-${m.role}`}>
                  {m.role === 'clarification' && (
                    <div className="adv-msg-tag">Clarification</div>
                  )}
                  {m.loading ? (
                    <div className="adv-loading">
                      <span className="dock-spinner">
                        <LoaderIcon size={13} />
                      </span>
                      <span>Searching literature…</span>
                    </div>
                  ) : (
                    <div className="adv-msg-text">
                      {m.text
                        .split(/\n\s*\n/)
                        .map(block => block.trim())
                        .filter(Boolean)
                        .map((block, bIdx) => (
                          <div
                            key={`${m.id}-b-${bIdx}`}
                            className={`adv-block ${bIdx > 0 ? 'adv-rationale' : 'adv-list'}`}
                          >
                            {block
                              .split('\n')
                              .map(l => l.trim())
                              .filter(Boolean)
                              .map((ln, lIdx) => renderFormattedLine(ln, `${m.id}-${bIdx}-${lIdx}`))}
                          </div>
                        ))}
                    </div>
                  )}

                  {!m.loading && m.sources && m.sources.length > 0 && (
                    <div className="adv-sources">
                      {m.sources.map((s, i) => (
                        <a
                          key={`${m.id}-s-${i}`}
                          href={s.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="adv-source-pill"
                          title={s.title}
                        >
                          {s.title.length > 32 ? `${s.title.slice(0, 32)}…` : s.title}
                        </a>
                      ))}
                    </div>
                  )}

                  {!m.loading && m.role === 'advisor' && (m.pinText || m.text) && (
                    <div className="adv-msg-foot">
                      <button
                        type="button"
                        className="adv-pin-btn"
                        onClick={() => onPin(m.pinText || m.text.split('\n')[0])}
                      >
                        + Pin to Board
                      </button>
                      {typeof m.elapsedMs === 'number' && (
                        <span className="adv-ms">{(m.elapsedMs / 1000).toFixed(1)}s</span>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="adv-input-row">
            <input
              type="text"
              className="adv-input"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                }
              }}
              placeholder="Ask Advisor (DDx, NCCN, KSAR…)"
              disabled={busy}
            />
            <button type="button" className="adv-send-btn" onClick={submit} disabled={!input.trim() || busy}>
              Ask
            </button>
          </div>
      </section>
    </div>
  )
}
