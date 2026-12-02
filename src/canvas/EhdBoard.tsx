import TypewriterText from './TypewriterText'
import {
  createEmptyEhdState,
  type EhdBiliaryVariant,
  type EhdDuctEntry,
  type EhdState,
  type EhdVesselTag,
  type MdtBoardState
} from './types'

interface EhdBoardProps {
  board: MdtBoardState
  activeIdx: number
  changedIds: Set<string>
  onCaseIdChange: (val: string) => void
}

const CORE_VESSELS: { key: keyof EhdState['vessels']; label: string }[] = [
  { key: 'rha', label: 'RHA' },
  { key: 'lha', label: 'LHA' },
  { key: 'pha', label: 'PHA' },
  { key: 'cha', label: 'CHA' },
  { key: 'rpv', label: 'RPV' },
  { key: 'lpv', label: 'LPV' },
  { key: 'mpv', label: 'MPV' },
  { key: 'smv', label: 'SMV' }
]

const EXTRA_VESSELS: { key: keyof EhdState['vessels']; label: string }[] = [
  { key: 'ca', label: 'CA' },
  { key: 'sma', label: 'SMA' }
]

const META_DEFS: { key: keyof EhdState['metastasis']; label: string }[] = [
  { key: 'regionalLn', label: 'Regional LN' },
  { key: 'liver', label: 'Liver' },
  { key: 'peritoneal', label: 'Peritoneal' },
  { key: 'distant', label: 'Distant LN / Other' }
]

function getDuctChipDefs(variant: EhdBiliaryVariant): { key: keyof EhdState['ducts']; label: string }[] {
  if (variant === 'rpd_to_lhd') {
    return [
      { key: 'r2', label: 'RAD' },
      { key: 'rpd', label: 'RPD' },
      { key: 'rpdConf', label: 'RPD–LHD' },
      { key: 'primary', label: '1° Conf' },
      { key: 'lhd', label: 'LHD' },
      { key: 'l2', label: 'L 2°' },
      { key: 'chd', label: 'CHD' },
      { key: 'supraCbd', label: 'Supra CBD' },
      { key: 'intraCbd', label: 'Intra CBD' }
    ]
  }
  if (variant === 'trifurcation' || variant === 'rpd_to_cbd') {
    return [
      { key: 'r2', label: 'RAD' },
      { key: 'rpd', label: 'RPD' },
      { key: 'primary', label: '1° Conf' },
      { key: 'lhd', label: 'LHD' },
      { key: 'l2', label: 'L 2°' },
      { key: 'chd', label: 'CHD' },
      { key: 'supraCbd', label: 'Supra CBD' },
      { key: 'intraCbd', label: 'Intra CBD' }
    ]
  }
  return [
    { key: 'r2', label: 'R 2°' },
    { key: 'rhd', label: 'RHD' },
    { key: 'primary', label: '1° Conf' },
    { key: 'lhd', label: 'LHD' },
    { key: 'l2', label: 'L 2°' },
    { key: 'chd', label: 'CHD' },
    { key: 'supraCbd', label: 'Supra CBD' },
    { key: 'intraCbd', label: 'Intra CBD' }
  ]
}

function variantBadgeLabel(variant: EhdBiliaryVariant, note?: string): string {
  if (note) return note
  if (variant === 'trifurcation') return 'Trifurcation'
  if (variant === 'rpd_to_lhd') return 'RPD → LHD'
  if (variant === 'rpd_to_cbd') return 'RPD → CBD'
  return ''
}

function vesselTagClass(tag?: EhdVesselTag): string {
  if (tag === 'Inv') return 'pdac-tag-la'
  if (tag === 'Abut') return 'pdac-tag-br'
  if (tag === 'Clear') return 'pdac-tag-r'
  return ''
}

function pillTone(val: string, override?: 'clear' | 'warn' | 'pos'): string {
  if (override === 'pos') return 'pill-pos'
  if (override === 'warn') return 'pill-warn'
  if (override === 'clear') return 'pill-clear'
  const v = val.toLowerCase()
  if (!v) return ''
  if (/(limit|disturb|suboptimal|hard|artifact|poor)/i.test(v)) return 'pill-warn'
  return 'pill-clear'
}

function metaCellTone(val?: string, override?: 'benign' | 'indeterminate' | 'positive'): string {
  if (override === 'positive') return 'pdac-meta-pos'
  if (override === 'indeterminate') return 'pdac-tag-br'
  if (override === 'benign') return ''
  if (!val) return ''
  const v = val.toLowerCase()
  if (/(absent|negative|benign|reactive|clear|no\s+(met|seeding|peritoneal|evidence|suspicious)|unlikely|^none$|^-$|^−$)/i.test(v)) {
    return ''
  }
  if (/(indeterminate|equivocal|borderline|possible|r\/o|\?)/i.test(v)) {
    return 'pdac-tag-br'
  }
  if (/(present|metast|seeding|carcinomatosis|omental|positive|\(\+\)|suspicious|malignant|necrotic|round)/i.test(v)) {
    return 'pdac-meta-pos'
  }
  return ''
}

function summaryCellTone(val?: string, override?: 'clear' | 'warn' | 'pos'): string {
  if (override === 'pos') return 'tone-danger'
  if (override === 'warn') return 'tone-warn'
  if (override === 'clear') return 'tone-ok'
  if (!val) return ''
  const v = val.toLowerCase()
  if (/(unresect|locally advanced|metastatic|inoperable)/i.test(v)) return 'tone-danger'
  if (/(borderline|complex|indeterminate|equivocal|atrophy|cirrhosis)/i.test(v)) return 'tone-warn'
  if (/(resectable|adequate|normal|intact)/i.test(v)) return 'tone-ok'
  return ''
}

function nodeColor(entry?: EhdDuctEntry): string {
  if (!entry || entry.fill <= 0) return 'var(--border-strong)'
  return entry.tone === 'warn' ? 'var(--warn)' : 'var(--up)'
}

function DuctPath({
  d,
  entry,
  dashedIdle
}: {
  d: string
  entry?: EhdDuctEntry
  dashedIdle?: boolean
}) {
  const fill = entry ? Math.max(0, Math.min(100, entry.fill)) : 0
  const color = entry?.tone === 'warn' ? 'var(--warn)' : 'var(--up)'

  return (
    <>
      <path
        className="ehd-duct"
        d={d}
        stroke="var(--border-strong)"
        strokeWidth={3.5}
        strokeDasharray={dashedIdle && fill === 0 ? '4 2' : undefined}
      />
      {fill > 0 && (
        <path
          className="ehd-duct"
          d={d}
          pathLength={100}
          stroke={color}
          strokeWidth={entry?.tone === 'warn' ? 5 : 6}
          strokeDasharray={fill >= 100 ? undefined : `${fill} 100`}
        />
      )}
    </>
  )
}

function BiliarySchematic({ variant, ducts }: { variant: EhdBiliaryVariant; ducts: EhdState['ducts'] }) {
  const rpdEntry = ducts.rpd || (variant === 'classic' ? ducts.r2 : undefined)
  const rpdConfEntry =
    ducts.rpdConf ||
    (rpdEntry && rpdEntry.fill > 0 && ducts.lhd && ducts.lhd.fill > 0
      ? { fill: 100, tone: 'inv' as const }
      : ducts.lhd)

  return (
    <svg viewBox="0 0 300 148" className="ehd-svg" aria-label="Biliary tree schematic">
      {/* Left hepatic duct + L 2° (all paths start at confluence -> outward) */}
      <DuctPath d="M 150 66 L 200 46" entry={ducts.lhd} />
      <DuctPath d="M 200 46 L 242 24" entry={ducts.l2} />
      <DuctPath d="M 200 46 L 248 54" entry={ducts.l2} />

      {/* Right-sided topology (paths start at hilum/confluence -> outward so % fill grows peripherally) */}
      {variant === 'trifurcation' ? (
        <>
          <DuctPath d="M 150 66 L 62 24" entry={ducts.r2} />
          <DuctPath d="M 150 66 L 56 62" entry={rpdEntry} />
          <text x="32" y="26" className="ehd-svg-lbl">RAD</text>
          <text x="26" y="65" className="ehd-svg-lbl">RPD</text>
        </>
      ) : variant === 'rpd_to_lhd' ? (
        <>
          <DuctPath d="M 150 66 L 62 28" entry={ducts.r2 || ducts.rhd} />
          <DuctPath
            d="M 176 55 C 136 34, 100 58, 58 60"
            entry={rpdEntry}
            dashedIdle
          />
          <circle cx="176" cy="55" r="4.8" fill={nodeColor(rpdConfEntry)} stroke="var(--bg)" strokeWidth="1.5" />
          <text x="32" y="30" className="ehd-svg-lbl">RAD</text>
          <text x="24" y="63" className="ehd-svg-lbl">RPD</text>
        </>
      ) : variant === 'rpd_to_cbd' ? (
        <>
          <DuctPath d="M 150 66 L 62 28" entry={ducts.r2 || ducts.rhd} />
          <DuctPath d="M 150 92 Q 98 90, 56 62" entry={rpdEntry} />
          <circle cx="150" cy="92" r="4.2" fill={nodeColor(ducts.chd)} stroke="var(--bg)" strokeWidth="1.5" />
          <text x="32" y="30" className="ehd-svg-lbl">RAD</text>
          <text x="24" y="74" className="ehd-svg-lbl">RPD</text>
        </>
      ) : (
        <>
          <DuctPath d="M 104 46 L 60 24" entry={ducts.r2} />
          <DuctPath d="M 104 46 L 56 58" entry={ducts.r2} />
          <DuctPath d="M 150 66 L 104 46" entry={ducts.rhd} />
          <text x="30" y="26" className="ehd-svg-lbl">R 2°</text>
          <text x="108" y="40" className="ehd-svg-lbl">RHD</text>
        </>
      )}

      {/* CHD -> Supra CBD -> Intra CBD */}
      <DuctPath d="M 150 66 L 150 92" entry={ducts.chd} />
      <DuctPath d="M 150 92 L 150 116" entry={ducts.supraCbd} />
      <DuctPath d="M 150 116 L 150 138" entry={ducts.intraCbd} />

      {/* Cystic duct landmark */}
      <path d="M 150 92 L 126 100" stroke="var(--faint)" strokeWidth="1.6" strokeDasharray="2 2" fill="none" />
      <text x="82" y="103" className="ehd-svg-lbl faint">Cystic d.</text>

      {/* Primary confluence node */}
      <circle cx="150" cy="66" r="5" fill={nodeColor(ducts.primary)} stroke="var(--bg)" strokeWidth="1.5" />

      {/* Right-side labels */}
      <text x="168" y="40" className="ehd-svg-lbl">LHD</text>
      <text x="248" y="27" className="ehd-svg-lbl">L 2°</text>
      <text x="160" y="83" className="ehd-svg-lbl">CHD</text>
      <text x="160" y="108" className="ehd-svg-lbl">Supra CBD</text>
      <text x="160" y="132" className="ehd-svg-lbl">Intra CBD</text>
    </svg>
  )
}

export default function EhdBoard({ board, activeIdx, changedIds, onCaseIdChange }: EhdBoardProps) {
  const e = board.ehd || createEmptyEhdState()
  const ductChips = getDuctChipDefs(e.biliaryVariant)
  const varLabel = variantBadgeLabel(e.biliaryVariant, e.biliaryVariantNote)
  const activeExtras = EXTRA_VESSELS.filter(v => Boolean(e.vessels[v.key]))

  return (
    <main className="wb-board pdac-board">
      {/* Header */}
      <header className="wb-top">
        <div className="wb-top-left">
          <input
            type="text"
            className="wb-case-id"
            value={board.caseId}
            onChange={ev => onCaseIdChange(ev.target.value)}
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

      {/* Tumor Header Row */}
      <section className="pdac-section">
        <div className="pdac-tumor-row">
          <div className="pdac-tumor-main">
            <span className={e.location ? 'pdac-tumor-val' : 'pdac-placeholder'}>
              {e.location ? (
                <TypewriterText text={e.location} animate={changedIds.has('ehd:location')} />
              ) : (
                'Location'
              )}
            </span>
            {e.bismuth && (
              <span className="pdac-pill pill-pos">
                {/^bismuth/i.test(e.bismuth) ? e.bismuth : `Bismuth ${e.bismuth}`}
              </span>
            )}
            {e.morphology && (
              <>
                <span className="pdac-divider">|</span>
                <span className="ehd-morph-val">
                  <TypewriterText text={e.morphology} animate={changedIds.has('ehd:morphology')} />
                </span>
              </>
            )}
          </div>

          <div className="pdac-pills">
            {e.intervention && (
              <span className={`pdac-pill ${pillTone(e.intervention, e.pillTone?.intervention)}`}>
                {e.intervention}
              </span>
            )}
            {e.imageQuality && (
              <span className={`pdac-pill ${pillTone(e.imageQuality, e.pillTone?.imageQuality)}`}>
                {e.imageQuality}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Biliary Tree Schematic + Adaptive Segment Chips */}
      <section className="pdac-section">
        <div className="ehd-sec-head">
          <h2 className="pdac-sec-label">Biliary Tree</h2>
          {varLabel && <span className="pdac-pill pill-warn">{varLabel}</span>}
        </div>
        <div className="ehd-biliary-box">
          <div className="ehd-svg-wrap">
            <BiliarySchematic variant={e.biliaryVariant} ducts={e.ducts} />
          </div>
          <div className="ehd-biliary-right">
            <div className="ehd-duct-chips">
              {ductChips.map(seg => {
                const entry = e.ducts[seg.key]
                const fill = entry?.fill ?? 0
                const isWarn = fill > 0 && entry?.tone === 'warn'
                const isInv = fill > 0 && !isWarn
                const cls = isInv ? 'is-inv' : isWarn ? 'is-warn' : ''
                const stLabel = isWarn
                  ? 'Equiv'
                  : fill >= 70
                    ? 'Inv'
                    : fill > 0
                      ? 'Prox'
                      : '—'
                return (
                  <div key={seg.key} className={`ehd-duct-chip ${cls}`}>
                    <span className="ehd-duct-name">{seg.label}</span>
                    <span className="ehd-duct-st">{stLabel}</span>
                  </div>
                )
              })}
            </div>
            {e.ductNote && (
              <div className="ehd-duct-note">
                <TypewriterText text={e.ductNote} animate={changedIds.has('ehd:ductNote')} />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Vascular 4x2 Core Grid (+ Conditional CA/SMA) */}
      <section className="pdac-section">
        <div className="ehd-sec-head">
          <h2 className="pdac-sec-label">Vascular</h2>
          <div className="pdac-pills">
            {e.arteryVariant && (
              <span className={`pdac-pill ${/^(no|none|standard)/i.test(e.arteryVariant) ? 'pill-clear' : 'pill-warn'}`}>
                {e.arteryVariant}
              </span>
            )}
            {e.pvVariant && (
              <span className={`pdac-pill ${/^(no|none|standard)/i.test(e.pvVariant) ? 'pill-clear' : 'pill-warn'}`}>
                {e.pvVariant}
              </span>
            )}
          </div>
        </div>
        <div className="pdac-grid-4">
          {CORE_VESSELS.map(v => {
            const entry = e.vessels[v.key]
            const tag = entry?.tag || ''
            return (
              <div key={v.key} className={`pdac-cell ${entry ? 'filled' : ''} ${vesselTagClass(tag)}`}>
                <div className="pdac-cell-top">
                  <span className="pdac-cell-name">{v.label}</span>
                  {tag && <span className={`pdac-resect-badge ${vesselTagClass(tag)}`}>{tag}</span>}
                </div>
                <div className="pdac-cell-val">
                  {entry ? (
                    <TypewriterText text={entry.status} animate={changedIds.has(`ehd:vessel:${v.key}`)} />
                  ) : (
                    <span className="pdac-dash">—</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        {activeExtras.length > 0 && (
          <div className="ehd-extra-vessels">
            {activeExtras.map(v => {
              const entry = e.vessels[v.key]!
              const tag = entry.tag || ''
              return (
                <div key={v.key} className={`pdac-cell filled ${vesselTagClass(tag)}`}>
                  <div className="pdac-cell-top">
                    <span className="pdac-cell-name">{v.label}</span>
                    {tag && <span className={`pdac-resect-badge ${vesselTagClass(tag)}`}>{tag}</span>}
                  </div>
                  <div className="pdac-cell-val">
                    <TypewriterText text={entry.status} animate={changedIds.has(`ehd:vessel:${v.key}`)} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* LN & Distant Metastasis 4x1 Grid */}
      <section className="pdac-section">
        <h2 className="pdac-sec-label">LN · Distant Metastasis</h2>
        <div className="pdac-grid-4">
          {META_DEFS.map(m => {
            const val = e.metastasis[m.key]
            const tone = metaCellTone(val, e.metastasisTone?.[m.key])
            return (
              <div key={m.key} className={`pdac-cell ${val ? 'filled' : ''} ${tone}`}>
                <div className="pdac-cell-name">{m.label}</div>
                <div className="pdac-cell-val">
                  {val ? (
                    <TypewriterText text={val} animate={changedIds.has(`ehd:meta:${m.key}`)} />
                  ) : (
                    <span className="pdac-dash">—</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Bottom 3-Tile Row: FRL (1/4) | Resectability (2/4) | Etc. (1/4) */}
      <section className="ehd-bottom-3">
        <div className={`pdac-sum-cell ${summaryCellTone(e.frl, e.frlTone)}`}>
          <div className="pdac-sum-label">FRL / Atrophy</div>
          <div className="ehd-sum-val">
            {e.frl ? (
              <TypewriterText text={e.frl} animate={changedIds.has('ehd:frl')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </div>
        </div>
        <div className={`pdac-sum-cell ${summaryCellTone(e.resectability, e.resectabilityTone)}`}>
          <div className="pdac-sum-label">Resectability / Plan</div>
          <div className="ehd-sum-val">
            {e.resectability || e.plan ? (
              <TypewriterText
                text={e.resectability || e.plan}
                animate={changedIds.has('ehd:resectability') || changedIds.has('ehd:plan')}
              />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </div>
        </div>
        <div className={`pdac-sum-cell ${e.etc ? 'filled' : ''}`}>
          <div className="pdac-sum-label">Etc.</div>
          <div className="ehd-sum-val">
            {e.etc ? (
              <TypewriterText text={e.etc} animate={changedIds.has('ehd:etc')} />
            ) : (
              <span className="pdac-dash">—</span>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
