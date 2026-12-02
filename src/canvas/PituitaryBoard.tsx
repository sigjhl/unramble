import TypewriterText from './TypewriterText'
import {
  createEmptyPituitaryState,
  type KneeTone,
  type MdtBoardState,
  type PituitaryKnosp,
  type PituitaryState
} from './types'

interface PituitaryBoardProps {
  board: MdtBoardState
  activeIdx: number
  changedIds: Set<string>
  onCaseIdChange: (val: string) => void
}

function toneClass(tone?: KneeTone): string {
  if (tone === 'pos') return 'pdac-tag-la'
  if (tone === 'warn') return 'pdac-tag-br'
  if (tone === 'ok') return 'pdac-tag-r'
  return ''
}

function parseMaxMm(p: PituitaryState): number | null {
  if (typeof p.maxDiameterMm === 'number' && Number.isFinite(p.maxDiameterMm)) return p.maxDiameterMm
  const nums = (p.sizeText || '').match(/\d+(?:\.\d+)?/g)?.map(Number).filter(Number.isFinite) || []
  return nums.length > 0 ? Math.max(...nums) : null
}

function parseGrowthMm(p: PituitaryState): number | null {
  if (typeof p.growthMm === 'number' && Number.isFinite(p.growthMm)) return p.growthMm
  if (/no\s+prior/i.test(p.intervalGrowth || '')) return null
  const m = (p.intervalGrowth || '').match(/[+]?\s*(\d+(?:\.\d+)?)\s*mm/i)
  return m ? Number(m[1]) : null
}

function computeSizeClass(maxMm: number | null): { label: string; tone?: KneeTone } | null {
  if (maxMm === null) return null
  if (maxMm >= 40) return { label: 'Giant', tone: 'pos' }
  if (maxMm >= 10) return { label: 'Macro', tone: 'warn' }
  return { label: 'Micro', tone: 'ok' }
}

function computePrlCheck(p: PituitaryState, maxMm: number | null): { text: string; badge: string; tone?: KneeTone } | null {
  if (p.prlCheckOverride) {
    return { text: p.prlCheckOverride, badge: 'PRL', tone: p.prlCheckTone || 'warn' }
  }
  const prl = typeof p.prolactinNgMl === 'number' && Number.isFinite(p.prolactinNgMl) ? p.prolactinNgMl : null
  if (prl === null) return null
  const isMacro = maxMm !== null && maxMm >= 10
  const isLarge30 = maxMm !== null && maxMm >= 30

  if (prl > 235) {
    return {
      badge: 'Prolactinoma',
      text: 'Prolactinoma likely (>235 ng/mL) — dopamine agonist therapy first',
      tone: 'pos'
    }
  }
  if (prl >= 94) {
    return {
      badge: 'Gray Zone',
      text: isLarge30
        ? 'Gray zone (94–235 ng/mL) · ≥30 mm: R/O hook effect (1:100 diluted PRL)'
        : 'Gray zone (94–235 ng/mL) — stalk effect vs. prolactinoma',
      tone: 'warn'
    }
  }
  if (isLarge30) {
    return {
      badge: 'R/O Hook',
      text: 'Stalk effect likely (<94 ng/mL) · ≥30 mm: R/O hook effect (order 1:100 diluted PRL)',
      tone: 'warn'
    }
  }
  if (isMacro) {
    return {
      badge: 'Stalk Effect',
      text: 'Macroadenoma + PRL <94 ng/mL — stalk effect likely',
      tone: 'ok'
    }
  }
  return {
    badge: 'Low / Normal',
    text: `PRL ${prl} ng/mL (<94 ng/mL)`,
    tone: 'ok'
  }
}

const KNOSP_RANK: Record<PituitaryKnosp, number> = {
  '': -1,
  '0': 0,
  '1': 1,
  '2': 2,
  '3A': 3,
  '3B': 4,
  '4': 5
}

function computeKnospGtr(rt: PituitaryKnosp, lt: PituitaryKnosp): { label: string; tone: KneeTone } | null {
  const worst = Math.max(KNOSP_RANK[rt] ?? -1, KNOSP_RANK[lt] ?? -1)
  if (worst < 0) return null
  if (worst <= 1) return { label: 'GTR High', tone: 'ok' }
  if (worst <= 3) return { label: 'GTR Mod', tone: 'warn' }
  return { label: 'GTR Low', tone: 'pos' }
}

function yesNoTone(val: string): KneeTone | undefined {
  if (!val) return undefined
  if (/^(y|yes|present|positive|\+)/i.test(val.trim())) return 'pos'
  if (/^(n|no|absent|negative|-)/i.test(val.trim())) return 'ok'
  return 'warn'
}

function chiasmTone(val: string): KneeTone | undefined {
  if (!val) return undefined
  if (/compress/i.test(val)) return 'pos'
  if (/abut/i.test(val)) return 'warn'
  if (/no\s+contact|clear|spared|none/i.test(val)) return 'ok'
  return undefined
}

function extTone(val: string): KneeTone | undefined {
  if (!val) return undefined
  if (/^(none|no|absent|-)/i.test(val.trim())) return 'ok'
  if (/clivus|multilob|dumbbell/i.test(val)) return 'warn'
  return undefined
}

export default function PituitaryBoard({ board, activeIdx, changedIds, onCaseIdChange }: PituitaryBoardProps) {
  const p = board.pituitary || createEmptyPituitaryState()
  const maxMm = parseMaxMm(p)
  const sizeClass = computeSizeClass(maxMm)
  const prlCheck = computePrlCheck(p, maxMm)
  const growthMm = parseGrowthMm(p)
  const growthTrigger = growthMm !== null && growthMm >= 2
  const knospGtr = computeKnospGtr(p.knospRt, p.knospLt)

  const prlValueText = p.prolactinDisplay || (typeof p.prolactinNgMl === 'number' ? `${p.prolactinNgMl} ng/mL` : '')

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

      {/* Section 1: FUNCTION (2-col: Endocrine + PRL Check) */}
      <section className="pdac-section">
        <h2 className="pdac-sec-label">Function</h2>
        <div className="pit-func-grid">
          <div className={`pdac-cell pit-cell ${p.hormoneFunction || prlValueText ? 'filled' : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">Endocrine · Prolactin</span>
            </div>
            <div className="pdac-cell-val">
              {p.hormoneFunction || prlValueText ? (
                <div className="pit-endo-line">
                  {p.hormoneFunction && (
                    <TypewriterText text={p.hormoneFunction} animate={changedIds.has('pit:hormoneFunction')} />
                  )}
                  {p.hormoneFunction && prlValueText && <span className="pdac-divider">·</span>}
                  {prlValueText && (
                    <span className="pit-prl-val">
                      PRL <TypewriterText text={prlValueText} animate={changedIds.has('pit:prolactin')} />
                    </span>
                  )}
                </div>
              ) : (
                <span className="pdac-dash">—</span>
              )}
            </div>
          </div>

          <div className={`pdac-cell pit-cell ${prlCheck ? `filled ${toneClass(prlCheck.tone)}` : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">PRL Check</span>
              {prlCheck && (
                <span className={`pdac-resect-badge ${toneClass(prlCheck.tone)}`}>{prlCheck.badge}</span>
              )}
            </div>
            <div className="pdac-cell-val">
              {prlCheck ? (
                prlCheck.text
              ) : (
                <span className="pdac-dash">—</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: TUMOR (3x2 Grid + Apoplexy/Hydrocephalus status pills in header) */}
      <section className="pdac-section">
        <div className="ehd-sec-head">
          <h2 className="pdac-sec-label">Tumor</h2>
          <div className="pdac-pills">
            {p.apoplexy && (
              <span className={`pdac-pill ${yesNoTone(p.apoplexy) === 'pos' ? 'pill-pos' : 'pill-clear'}`}>
                Apoplexy: {p.apoplexy}
              </span>
            )}
            {p.hydrocephalus && (
              <span className={`pdac-pill ${yesNoTone(p.hydrocephalus) === 'pos' ? 'pill-pos' : 'pill-clear'}`}>
                Hydrocephalus: {p.hydrocephalus}
              </span>
            )}
          </div>
        </div>
        <div className="pdac-grid-3">
          {/* Size */}
          <div className={`pdac-cell pit-cell ${p.sizeText ? `filled ${toneClass(sizeClass?.tone)}` : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">Size</span>
              {sizeClass && (
                <span className={`pdac-resect-badge ${toneClass(sizeClass.tone)}`}>{sizeClass.label}</span>
              )}
            </div>
            <div className="pdac-cell-val">
              {p.sizeText ? (
                <TypewriterText text={p.sizeText} animate={changedIds.has('pit:sizeText')} />
              ) : (
                <span className="pdac-dash">—</span>
              )}
            </div>
          </div>

          {/* Optic chiasm */}
          <div className={`pdac-cell pit-cell ${p.opticChiasm ? `filled ${toneClass(chiasmTone(p.opticChiasm))}` : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">Optic Chiasm</span>
            </div>
            <div className="pdac-cell-val">
              {p.opticChiasm ? (
                <TypewriterText text={p.opticChiasm} animate={changedIds.has('pit:opticChiasm')} />
              ) : (
                <span className="pdac-dash">—</span>
              )}
            </div>
          </div>

          {/* Interval growth */}
          <div className={`pdac-cell pit-cell ${p.intervalGrowth ? `filled ${growthTrigger ? 'pdac-tag-la' : ''}` : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">Interval Growth</span>
              {growthTrigger && <span className="pdac-resect-badge pdac-tag-la">≥2mm Surg</span>}
            </div>
            <div className="pdac-cell-val">
              {p.intervalGrowth ? (
                <TypewriterText text={p.intervalGrowth} animate={changedIds.has('pit:intervalGrowth')} />
              ) : (
                <span className="pdac-dash">—</span>
              )}
            </div>
          </div>

          {/* Suprasellar extension */}
          <div className={`pdac-cell pit-cell ${p.suprasellar ? `filled ${toneClass(extTone(p.suprasellar))}` : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">Suprasellar</span>
            </div>
            <div className="pdac-cell-val">
              {p.suprasellar ? (
                <TypewriterText text={p.suprasellar} animate={changedIds.has('pit:suprasellar')} />
              ) : (
                <span className="pdac-dash">—</span>
              )}
            </div>
          </div>

          {/* Infrasellar invasion */}
          <div className={`pdac-cell pit-cell ${p.infrasellar ? `filled ${toneClass(extTone(p.infrasellar))}` : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">Infrasellar</span>
            </div>
            <div className="pdac-cell-val">
              {p.infrasellar ? (
                <TypewriterText text={p.infrasellar} animate={changedIds.has('pit:infrasellar')} />
              ) : (
                <span className="pdac-dash">—</span>
              )}
            </div>
          </div>

          {/* Knosp classification */}
          <div className={`pdac-cell pit-cell ${knospGtr ? `filled ${toneClass(knospGtr.tone)}` : ''}`}>
            <div className="pdac-cell-top">
              <span className="pdac-cell-name">Knosp</span>
              {knospGtr && (
                <span className={`pdac-resect-badge ${toneClass(knospGtr.tone)}`}>{knospGtr.label}</span>
              )}
            </div>
            <div className="sub-pill-row">
              <span className="sub-pill">
                <span className="sub-pill-k">Rt</span>
                <span className="sub-pill-v">{p.knospRt || '—'}</span>
              </span>
              <span className="sub-pill">
                <span className="sub-pill-k">Lt</span>
                <span className="sub-pill-v">{p.knospLt || '—'}</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Row: Impression / Plan + Etc. */}
      <section className="pdac-bottom-row">
        <div className={`pdac-plan-strip ${p.plan ? 'filled' : ''}`}>
          <span className="pdac-sum-label">Impression / Plan</span>
          <span className="pdac-plan-val">
            {p.plan ? (
              <TypewriterText text={p.plan} animate={changedIds.has('pit:plan')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </span>
        </div>
        <div className={`pdac-plan-strip ${p.etc ? 'filled' : ''}`}>
          <span className="pdac-sum-label">Etc.</span>
          <span className="pdac-plan-val">
            {p.etc ? (
              <TypewriterText text={p.etc} animate={changedIds.has('pit:etc')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </span>
        </div>
      </section>
    </main>
  )
}
