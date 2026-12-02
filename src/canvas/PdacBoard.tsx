import TypewriterText from './TypewriterText'
import type { MdtBoardState, PdacResectTag } from './types'

interface PdacBoardProps {
  board: MdtBoardState
  activeIdx: number
  changedIds: Set<string>
  onCaseIdChange: (val: string) => void
}

const CORE_VESSEL_DEFS: { key: keyof NonNullable<MdtBoardState['pdac']>['vessels']; label: string }[] = [
  { key: 'ca', label: 'CA' },
  { key: 'cha', label: 'CHA' },
  { key: 'sma', label: 'SMA' },
  { key: 'mpv', label: 'MPV' },
  { key: 'smv', label: 'SMV' },
  { key: 'variant', label: 'Variant' }
]

const EXTRA_VESSEL_DEFS: { key: keyof NonNullable<MdtBoardState['pdac']>['vessels']; label: string }[] = [
  { key: 'aorta', label: 'Aorta' },
  { key: 'ivc', label: 'IVC' }
]

const META_DEFS: { key: keyof NonNullable<MdtBoardState['pdac']>['metastasis']; label: string }[] = [
  { key: 'regionalLn', label: 'Regional LN' },
  { key: 'distantLn', label: 'Distant LN' },
  { key: 'hematogenous', label: 'Hematogenous' },
  { key: 'peritoneal', label: 'Peritoneal' }
]

function tagClass(tag?: PdacResectTag): string {
  if (tag === 'LA') return 'pdac-tag-la'
  if (tag === 'BR') return 'pdac-tag-br'
  if (tag === 'R') return 'pdac-tag-r'
  return ''
}

function summaryTone(value?: string): string {
  const v = (value || '').toLowerCase()
  if (!v) return ''
  if (v.includes('locally') || v.includes('unresect') || v.includes('metastatic') || v.includes('positive')) {
    return 'tone-danger'
  }
  if (v.includes('borderline') || v.includes('indeterminate')) return 'tone-warn'
  if (v.includes('resectable') || v.includes('negative')) return 'tone-ok'
  return ''
}

function pillTone(val: string, override?: 'clear' | 'warn' | 'pos'): string {
  if (override === 'pos') return 'pill-pos'
  if (override === 'warn') return 'pill-warn'
  if (override === 'clear') return 'pill-clear'
  const v = val.toLowerCase()
  if (!v) return ''
  if (v.includes('no ') || v.includes('none') || v.includes('negative') || v.includes('−') || v === '-') {
    return 'pill-clear'
  }
  return 'pill-pos'
}

function metaCellTone(val?: string, override?: 'benign' | 'indeterminate' | 'positive'): string {
  if (override === 'positive') return 'pdac-meta-pos'
  if (override === 'indeterminate') return 'pdac-tag-br'
  if (override === 'benign') return ''
  if (!val) return ''
  const v = val.toLowerCase()
  if (/(negative|benign|reactive|clear|no\s+(met|seeding|peritoneal|evidence|suspicious)|unlikely|^none$|^-$|^−$)/i.test(v)) {
    return ''
  }
  if (/(indeterminate|equivocal|borderline|possible|r\/o|\?)/i.test(v)) {
    return 'pdac-tag-br'
  }
  if (/(metast|seeding|carcinomatosis|omental|positive|\(\+\)|suspicious|malignant)/i.test(v)) {
    return 'pdac-meta-pos'
  }
  return ''
}

export default function PdacBoard({ board, activeIdx, changedIds, onCaseIdChange }: PdacBoardProps) {
  const p = board.pdac || {
    location: '',
    size: '',
    mpd: '',
    cbd: '',
    organInvasion: '',
    morph: '',
    vessels: {},
    metastasis: {},
    resectability: {},
    plan: '',
    etc: ''
  }

  return (
    <main className="wb-board pdac-board">
      {/* Header */}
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

      {/* Tumor Block */}
      <section className="pdac-section">
        <div className="pdac-tumor-row">
          <div className="pdac-tumor-main">
            <span className={p.location ? 'pdac-tumor-val' : 'pdac-placeholder'}>
              {p.location ? (
                <TypewriterText text={p.location} animate={changedIds.has('pdac:location')} />
              ) : (
                'Location'
              )}
            </span>
            <span className="pdac-divider">|</span>
            <span className={p.size ? 'pdac-tumor-size' : 'pdac-placeholder'}>
              {p.size || 'Size'}
            </span>
          </div>

          <div className="pdac-pills">
            {p.mpd && <span className={`pdac-pill ${pillTone(p.mpd, p.pillTone?.mpd)}`}>{p.mpd}</span>}
            {p.cbd && <span className={`pdac-pill ${pillTone(p.cbd, p.pillTone?.cbd)}`}>{p.cbd}</span>}
            {p.organInvasion && (
              <span className={`pdac-pill ${pillTone(p.organInvasion, p.pillTone?.organInvasion)}`}>
                {p.organInvasion}
              </span>
            )}
          </div>
        </div>

        {p.morph && (
          <div className="pdac-morph">
            <TypewriterText text={p.morph} animate={changedIds.has('pdac:morph')} />
          </div>
        )}
      </section>

      {/* Vascular 3x2 Core Grid (+ Conditional Aorta / IVC only if mentioned) */}
      <section className="pdac-section">
        <h2 className="pdac-sec-label">Vascular</h2>
        <div className="pdac-grid-3">
          {CORE_VESSEL_DEFS.map(v => {
            const entry = p.vessels[v.key]
            const tag = entry?.tag || ''
            return (
              <div
                key={v.key}
                className={`pdac-cell ${entry ? 'filled' : ''} ${tagClass(tag)}`}
              >
                <div className="pdac-cell-top">
                  <span className="pdac-cell-name">{v.label}</span>
                  {tag && <span className={`pdac-resect-badge ${tagClass(tag)}`}>{tag}</span>}
                </div>
                <div className="pdac-cell-val">
                  {entry ? (
                    <TypewriterText text={entry.status} animate={changedIds.has(`pdac:vessel:${v.key}`)} />
                  ) : (
                    <span className="pdac-dash">—</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        {EXTRA_VESSEL_DEFS.some(v => Boolean(p.vessels[v.key])) && (
          <div className="ehd-extra-vessels">
            {EXTRA_VESSEL_DEFS.filter(v => Boolean(p.vessels[v.key])).map(v => {
              const entry = p.vessels[v.key]!
              const tag = entry.tag || ''
              return (
                <div key={v.key} className={`pdac-cell filled ${tagClass(tag)}`}>
                  <div className="pdac-cell-top">
                    <span className="pdac-cell-name">{v.label}</span>
                    {tag && <span className={`pdac-resect-badge ${tagClass(tag)}`}>{tag}</span>}
                  </div>
                  <div className="pdac-cell-val">
                    <TypewriterText text={entry.status} animate={changedIds.has(`pdac:vessel:${v.key}`)} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* LN & Metastasis 4x1 Grid */}
      <section className="pdac-section">
        <h2 className="pdac-sec-label">LN · Metastasis</h2>
        <div className="pdac-grid-4">
          {META_DEFS.map(m => {
            const val = p.metastasis[m.key]
            const tone = metaCellTone(val, p.metastasisTone?.[m.key])
            return (
              <div
                key={m.key}
                className={`pdac-cell ${val ? 'filled' : ''} ${tone}`}
              >
                <div className="pdac-cell-name">{m.label}</div>
                <div className="pdac-cell-val">
                  {val ? (
                    <TypewriterText text={val} animate={changedIds.has(`pdac:meta:${m.key}`)} />
                  ) : (
                    <span className="pdac-dash">—</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Resectability Summary Strip */}
      <section className="pdac-summary-grid">
        <div className={`pdac-sum-cell ${summaryTone(p.resectability.vascular)}`}>
          <div className="pdac-sum-label">Vascular</div>
          <div className="pdac-sum-val">{p.resectability.vascular || '—'}</div>
        </div>
        <div className={`pdac-sum-cell ${summaryTone(p.resectability.metastasis)}`}>
          <div className="pdac-sum-label">Metastasis</div>
          <div className="pdac-sum-val">{p.resectability.metastasis || '—'}</div>
        </div>
        <div className={`pdac-sum-cell overall ${summaryTone(p.resectability.overall)}`}>
          <div className="pdac-sum-label">Overall</div>
          <div className="pdac-sum-val">{p.resectability.overall || '—'}</div>
          {p.resectability.reason && (
            <div className="pdac-sum-reason">{p.resectability.reason}</div>
          )}
        </div>
      </section>

      {/* Impression / Plan + Etc. Row */}
      <section className="pdac-bottom-row">
        <div className={`pdac-plan-strip ${p.plan ? 'filled' : ''}`}>
          <span className="pdac-sum-label">Impression / Plan</span>
          <span className="pdac-plan-val">
            {p.plan ? (
              <TypewriterText text={p.plan} animate={changedIds.has('pdac:plan')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </span>
        </div>
        <div className={`pdac-plan-strip ${p.etc ? 'filled' : ''}`}>
          <span className="pdac-sum-label">Etc.</span>
          <span className="pdac-plan-val">
            {p.etc ? (
              <TypewriterText text={p.etc} animate={changedIds.has('pdac:etc')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </span>
        </div>
      </section>
    </main>
  )
}
