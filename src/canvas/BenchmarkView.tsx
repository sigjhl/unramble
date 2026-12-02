import { getPreset } from './presets.mjs'
import type { ItemTrend, MdtBoardState } from './types'

export interface BenchTarget {
  key: string
  modelId: string
  thinkingLevel: string
  label: string
}

export const BENCH_TARGETS: BenchTarget[] = [
  { key: 'gemini-3.5-flash@minimal', modelId: 'gemini-3.5-flash', thinkingLevel: 'minimal', label: '3.5 Flash' },
  { key: 'gemini-3.5-flash@low', modelId: 'gemini-3.5-flash', thinkingLevel: 'low', label: '3.5 Flash' },
  { key: 'gemini-4-hydrogen@low', modelId: 'gemini-4-hydrogen', thinkingLevel: 'low', label: '4 Hydrogen' }
]

export interface BenchModelRun {
  key: string
  board: MdtBoardState
  inFlight: boolean
  startedAt: number | null
  lastMs: number | null
  serverMs: number | null
  latencies: number[]
  incomplete: boolean
  error: string | null
}

interface BenchmarkViewProps {
  selectedKeys: string[]
  onToggleKey: (key: string) => void
  runs: Record<string, BenchModelRun>
  nowMs: number
  onResetAll: () => void
  onExit: () => void
}

const TREND_SYMBOL: Record<ItemTrend, string> = {
  up: '↑',
  down: '↓',
  new: '+',
  stable: '=',
  clear: '✓',
  question: '?',
  neutral: '·'
}

function formatMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—'
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`
  return `${Math.round(ms)}ms`
}

export default function BenchmarkView({
  selectedKeys,
  onToggleKey,
  runs,
  nowMs,
  onResetAll,
  onExit
}: BenchmarkViewProps) {
  return (
    <div className="bench-shell">
      <header className="bench-bar">
        <div className="bench-models">
          {BENCH_TARGETS.map(t => {
            const active = selectedKeys.includes(t.key)
            return (
              <button
                key={t.key}
                type="button"
                className={`bench-pill ${active ? 'active' : ''}`}
                onClick={() => onToggleKey(t.key)}
              >
                {t.label}
                <span className="bench-pill-lvl">{t.thinkingLevel}</span>
              </button>
            )
          })}
        </div>

        <div className="bench-actions">
          <button type="button" className="dock-btn" onClick={onResetAll}>
            Reset
          </button>
          <button type="button" className="dock-btn" onClick={onExit}>
            Done
          </button>
        </div>
      </header>

      <div
        className="bench-grid"
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, Math.min(4, selectedKeys.length))}, minmax(0, 1fr))`
        }}
      >
        {selectedKeys.map(key => {
          const target = BENCH_TARGETS.find(t => t.key === key)
          const run = runs[key]
          const board = run?.board
          const preset = getPreset(board?.presetId)
          const liveMs = run?.inFlight && run.startedAt ? Math.max(0, nowMs - run.startedAt) : null
          const avgMs =
            run && run.latencies.length > 0
              ? run.latencies.reduce((a, b) => a + b, 0) / run.latencies.length
              : null

          return (
            <section key={key} className="bench-col">
              <div className="bench-col-head">
                <div>
                  <div className="bench-col-name">
                    {target ? `${target.label} (${target.thinkingLevel})` : key}
                  </div>
                  <div className="bench-col-meta">
                    {preset ? preset.label.replace(' MDT', '') : 'Auto'} · {run?.latencies.length || 0} turns
                  </div>
                </div>
                <div className="bench-timing">
                  <div className={`bench-ms ${run?.inFlight ? 'live' : ''}`}>
                    {liveMs !== null ? formatMs(liveMs) : formatMs(run?.lastMs ?? null)}
                  </div>
                  <div className="bench-avg">
                    {run?.incomplete
                      ? 'incomplete'
                      : avgMs !== null
                        ? `avg ${formatMs(avgMs)}`
                        : run?.serverMs != null
                          ? `api ${formatMs(run.serverMs)}`
                          : 'ready'}
                  </div>
                </div>
              </div>

              {run?.error && <div className="bench-err">{run.error}</div>}

              {board && (board.hx || board.caseId || board.treatments.length > 0) && (
                <div className="bench-hx-block">
                  <div className="bench-hx-line">
                    {board.caseId && <span className="bench-case">{board.caseId}</span>}
                    <span>{board.hx}</span>
                  </div>
                  {board.treatments.length > 0 && (
                    <div className="bench-tx">{board.treatments.join(' → ')}</div>
                  )}
                  {board.modalities.length > 0 && (
                    <div className="bench-mods">{board.modalities.join(' · ')}</div>
                  )}
                </div>
              )}

              <div className="bench-slots">
                {preset ? (
                  preset.slots.map(slot => {
                    const items = board?.slots[slot.id] || []
                    if (items.length === 0) return null
                    return (
                      <div key={slot.id} className={`bench-slot tone-${slot.tone}`}>
                        <div className="bench-slot-title">{slot.title}</div>
                        {items.map(it => (
                          <div key={it.id} className="bench-item">
                            <span className={`wb-sym sym-${it.trend}`}>{TREND_SYMBOL[it.trend]}</span>
                            <span className="bench-item-text">{it.text}</span>
                            {it.metric && <span className="bench-metric">{it.metric}</span>}
                          </div>
                        ))}
                      </div>
                    )
                  })
                ) : (
                  <div className="bench-empty">—</div>
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
