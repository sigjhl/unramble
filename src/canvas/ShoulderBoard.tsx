import TypewriterText from './TypewriterText'
import {
  createEmptyShoulderState,
  type MdtBoardState,
  type ShoulderState,
  type ShoulderTendonEntry
} from './types'

interface ShoulderBoardProps {
  board: MdtBoardState
  activeIdx: number
  changedIds: Set<string>
  onCaseIdChange: (val: string) => void
}

const TENDON_DEFS: { key: keyof ShoulderState['tendons']; label: string }[] = [
  { key: 'sspIsp', label: 'Supraspinatus / Infraspinatus' },
  { key: 'ssc', label: 'Subscapularis' },
  { key: 'tm', label: 'Teres Minor' }
]

const GOUT_DEFS: { key: keyof ShoulderState['goutallier']; label: string }[] = [
  { key: 'ssp', label: 'SSP' },
  { key: 'isp', label: 'ISP' },
  { key: 'ssc', label: 'SSC' },
  { key: 'tm', label: 'TM' }
]

const ASSOC_DEFS: { key: keyof ShoulderState['associated']; label: string; hint: string }[] = [
  { key: 'labrum', label: 'Labrum', hint: 'SLAP · Bankart · paralabral cyst' },
  { key: 'bursaJoint', label: 'Bursa / Joint', hint: 'SASD bursitis · effusion · loose body' },
  { key: 'boneCartilage', label: 'Bone / Cartilage', hint: 'GH cartilage · marrow edema' },
  { key: 'acAcromion', label: 'AC Joint / Acromion', hint: 'AC arthrosis · os acromiale · spur' }
]

function tendonTone(entry?: ShoulderTendonEntry): { cls: string; badge: string } {
  if (!entry) return { cls: '', badge: '' }
  if (entry.grade === 'full' || /full[-\s]?thick|complete/i.test(entry.status)) {
    return { cls: 'pdac-tag-la', badge: 'Full' }
  }
  if (entry.grade === 'partial' || /partial|articular|bursal|intrasubstance/i.test(entry.status)) {
    return { cls: 'pdac-tag-br', badge: 'Partial' }
  }
  if (entry.grade === 'intact' || /intact|normal/i.test(entry.status)) {
    return { cls: 'pdac-tag-r', badge: 'Intact' }
  }
  return { cls: '', badge: '' }
}

function goutTone(g?: number): string {
  if (g === undefined) return ''
  if (g >= 3) return 'pdac-tag-la'
  if (g === 2) return 'pdac-tag-br'
  return 'pdac-tag-r'
}

function tangentTone(val: string): string {
  if (!val) return ''
  if (/severe|moderate|positive/i.test(val)) return 'pdac-tag-la'
  if (/mild|even/i.test(val)) return 'pdac-tag-br'
  if (/normal|negative|convex/i.test(val)) return 'pdac-tag-r'
  return ''
}

function bicepsTone(val: string): string {
  if (!val) return ''
  if (/rupture|disloc|sublux/i.test(val)) return 'pdac-tag-la'
  if (/partial|tendinop/i.test(val)) return 'pdac-tag-br'
  if (/normal|intact/i.test(val)) return 'pdac-tag-r'
  return ''
}

export default function ShoulderBoard({ board, activeIdx, changedIds, onCaseIdChange }: ShoulderBoardProps) {
  const s = board.shoulder || createEmptyShoulderState()

  return (
    <main className="wb-board pdac-board">
      <header className="wb-top">
        <div className="wb-top-left">
          <input
            type="text"
            className="wb-case-id"
            value={board.caseId}
            onChange={e => onCaseIdChange(e.target.value)}
            placeholder={`Case ${activeIdx + 1}`}
            aria-label="Case ID"
          />
          {board.patientId && (
            <span className="wb-pid-badge">
              PID {board.patientId}
              {board.patientDemographics ? ` · ${board.patientDemographics}` : ''}
            </span>
          )}
          <div className="wb-hx-group">
            {board.hx && (
              <div className="wb-hx-text">
                <TypewriterText text={board.hx} animate={changedIds.has('header:hx')} />
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Section 1: ROTATOR CUFF TENDONS (3-col; inline full-thickness details only when present) */}
      <section className="pdac-section">
        <h2 className="pdac-sec-label">Rotator Cuff Tendons</h2>
        <div className="sh-tendon-grid">
          {TENDON_DEFS.map(t => {
            const entry = s.tendons[t.key]
            const { cls, badge } = tendonTone(entry)
            const hasFullDetails = Boolean(entry && (entry.size || entry.retraction || entry.delamination))
            return (
              <div key={t.key} className={`pdac-cell sh-tendon-cell ${entry ? `filled ${cls}` : ''}`}>
                <div className="pdac-cell-top">
                  <span className="pdac-cell-name">{t.label}</span>
                  {badge && <span className={`pdac-resect-badge ${cls}`}>{badge}</span>}
                </div>
                <div className="pdac-cell-val">
                  {entry ? (
                    <TypewriterText text={entry.status} animate={changedIds.has(`sh:tendon:${t.key}`)} />
                  ) : (
                    <span className="pdac-dash">—</span>
                  )}
                </div>
                {hasFullDetails && (
                  <div className="sh-ft-metrics">
                    {entry?.size && (
                      <div className="sh-ft-row">
                        <span>Size</span>
                        <strong>{entry.size}</strong>
                      </div>
                    )}
                    {entry?.retraction && (
                      <div className="sh-ft-row">
                        <span>Retraction</span>
                        <strong>{entry.retraction}</strong>
                      </div>
                    )}
                    {entry?.delamination && (
                      <div className="sh-ft-row">
                        <span>Delamination</span>
                        <strong>{entry.delamination}</strong>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* Section 2: MUSCLE QUALITY & BICEPS (2-col; Tangent Sign folded into Muscle Quality) */}
      <section className="pdac-section">
        <h2 className="pdac-sec-label">Muscle Quality · Biceps</h2>
        <div className="sh-muscle-grid">
          <div className={`pdac-cell pit-cell ${Object.keys(s.goutallier).length > 0 || s.tangentSign ? 'filled' : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">Goutallier (0–4)</span>
              {s.tangentSign ? (
                <span className={`pdac-resect-badge ${tangentTone(s.tangentSign)}`}>
                  Tangent: {s.tangentSign.replace(/\s*\([^)]*\)/g, '').trim()}
                </span>
              ) : (
                <span className="cell-hint">Tangent: —</span>
              )}
            </div>
            <div className="sub-pill-row">
              {GOUT_DEFS.map(g => {
                const val = s.goutallier[g.key]
                return (
                  <span key={g.key} className={`sub-pill ${goutTone(val)}`}>
                    <span className="sub-pill-k">{g.label}</span>
                    <span className="sub-pill-v">{val !== undefined ? val : '—'}</span>
                  </span>
                )
              })}
            </div>
          </div>

          <div className={`pdac-cell pit-cell ${s.biceps ? `filled ${bicepsTone(s.biceps)}` : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">Long Head Biceps</span>
            </div>
            <div className="pdac-cell-val">
              {s.biceps ? (
                <TypewriterText text={s.biceps} animate={changedIds.has('sh:biceps')} />
              ) : (
                <span className="pdac-dash">—</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: ASSOCIATED COMPARTMENTS (4x1) */}
      <section className="pdac-section">
        <h2 className="pdac-sec-label">Associated Compartments</h2>
        <div className="pdac-grid-4">
          {ASSOC_DEFS.map(a => {
            const val = s.associated[a.key]
            return (
              <div key={a.key} className={`pdac-cell pit-cell ${val ? 'filled' : ''}`}>
                <div className="pdac-cell-name">{a.label}</div>
                <div className="pdac-cell-val">
                  {val ? (
                    <TypewriterText text={val} animate={changedIds.has(`sh:assoc:${a.key}`)} />
                  ) : (
                    <span className="pdac-dash">—</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Bottom Row: Impression / Plan + Etc. */}
      <section className="pdac-bottom-row">
        <div className={`pdac-plan-strip ${s.plan ? 'filled' : ''}`}>
          <span className="pdac-sum-label">Impression / Plan</span>
          <span className="pdac-plan-val">
            {s.plan ? (
              <TypewriterText text={s.plan} animate={changedIds.has('sh:plan')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </span>
        </div>
        <div className={`pdac-plan-strip ${s.etc ? 'filled' : ''}`}>
          <span className="pdac-sum-label">Etc.</span>
          <span className="pdac-plan-val">
            {s.etc ? (
              <TypewriterText text={s.etc} animate={changedIds.has('sh:etc')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </span>
        </div>
      </section>
    </main>
  )
}
