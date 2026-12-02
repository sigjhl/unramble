import TypewriterText from './TypewriterText'
import {
  createEmptyKneeState,
  type KneeCellEntry,
  type KneeState,
  type MdtBoardState
} from './types'

interface KneeBoardProps {
  board: MdtBoardState
  activeIdx: number
  changedIds: Set<string>
  onCaseIdChange: (val: string) => void
}

const LIG_DEFS: { key: keyof KneeState['ligaments']; label: string }[] = [
  { key: 'acl', label: 'ACL' },
  { key: 'pcl', label: 'PCL' },
  { key: 'mcl', label: 'MCL' },
  { key: 'lclPlc', label: 'LCL / PLC' }
]

const MEN_DEFS: { key: keyof KneeState['menisci']; label: string }[] = [
  { key: 'medial', label: 'Medial Meniscus' },
  { key: 'lateral', label: 'Lateral Meniscus' },
  { key: 'extensor', label: 'Extensor Mech.' },
  { key: 'effusion', label: 'Joint / Effusion' }
]

const COMP_DEFS: { key: keyof KneeState['compartments']; label: string }[] = [
  { key: 'medial', label: 'Medial Cartilage' },
  { key: 'lateral', label: 'Lateral Cartilage' },
  { key: 'patellofemoral', label: 'Patellofemoral' },
  { key: 'bone', label: 'Bone / Marrow' }
]

function cellToneClass(entry?: KneeCellEntry): string {
  if (!entry) return ''
  if (entry.tone === 'pos') return 'pdac-tag-la'
  if (entry.tone === 'warn') return 'pdac-tag-br'
  if (entry.tone === 'ok') return 'pdac-tag-r'
  const text = `${entry.tag || ''} ${entry.status}`.toLowerCase()
  if (/(complete|full-thick|bucket|displac|rupture|fracture|tear)/i.test(text)) return 'pdac-tag-la'
  if (/(sprain|partial|fissure|contusion|edema|effusion|hemarthrosis|chondral|grade\s*[12]|degen)/i.test(text)) {
    return 'pdac-tag-br'
  }
  if (/(intact|normal|preserved|clear|absent|no\s+)/i.test(text)) return 'pdac-tag-r'
  return ''
}

export default function KneeBoard({ board, activeIdx, changedIds, onCaseIdChange }: KneeBoardProps) {
  const k = board.knee || createEmptyKneeState()

  const renderGrid = <T extends Record<string, KneeCellEntry | undefined>>(
    groupName: string,
    defs: { key: keyof T & string; label: string }[],
    data: T
  ) => (
    <div className="pdac-grid-4">
      {defs.map(d => {
        const entry = data[d.key]
        const toneCls = cellToneClass(entry)
        return (
          <div key={d.key} className={`pdac-cell knee-cell ${entry ? 'filled' : ''} ${toneCls}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">{d.label}</span>
              {entry?.tag && <span className={`pdac-resect-badge ${toneCls}`}>{entry.tag}</span>}
            </div>
            <div className="pdac-cell-val">
              {entry ? (
                <TypewriterText text={entry.status} animate={changedIds.has(`knee:${groupName}:${d.key}`)} />
              ) : (
                <span className="pdac-dash">—</span>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )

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

      <section className="pdac-section">
        <h2 className="pdac-sec-label">Cruciates · Collaterals</h2>
        {renderGrid('ligaments', LIG_DEFS, k.ligaments)}
      </section>

      <section className="pdac-section">
        <h2 className="pdac-sec-label">Menisci · Extensor · Joint</h2>
        {renderGrid('menisci', MEN_DEFS, k.menisci)}
      </section>

      <section className="pdac-section">
        <h2 className="pdac-sec-label">Cartilage · Bone Marrow</h2>
        {renderGrid('compartments', COMP_DEFS, k.compartments)}
      </section>

      <section className="pdac-bottom-row">
        <div className={`pdac-plan-strip ${k.plan ? 'filled' : ''}`}>
          <span className="pdac-sum-label">Impression / Plan</span>
          <span className="pdac-plan-val">
            {k.plan ? (
              <TypewriterText text={k.plan} animate={changedIds.has('knee:plan')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </span>
        </div>
        <div className={`pdac-plan-strip ${k.etc ? 'filled' : ''}`}>
          <span className="pdac-sum-label">Etc.</span>
          <span className="pdac-plan-val">
            {k.etc ? (
              <TypewriterText text={k.etc} animate={changedIds.has('knee:etc')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </span>
        </div>
      </section>
    </main>
  )
}
