// Shared pure MDT whiteboard state reducer (used by both server and client
// so overlapping in-flight Gemini responses merge cleanly onto the latest board
// and maintain a compact rolling history for "scratch that" / undo commands).

import { MDT_PRESETS, getPreset } from './presets.mjs'

function slugify(value, fallback = 'item') {
  const clean = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return clean || fallback
}

const VALID_TRENDS = new Set(['up', 'down', 'new', 'stable', 'clear', 'question', 'neutral'])
const ALLOWED_NON_NUMERIC_METRIC_RE = /^(?:PET\s*\([+-]\)|LR-[\w-]+|T\d[\w]*|N\d[\w]*|M\d[\w]*|BCLC\s*[A-D]|HBV\s*\([+-]\)|HCV\s*\([+-]\))$/i

function cleanMetric(value) {
  if (typeof value !== 'string') return ''
  const stripped = value
    .replace(/,\s*[↑↓=✓]+$/g, '')
    .replace(/^[↑↓=✓]+\s*,?\s*/g, '')
    .replace(/\s+[↑↓=✓]+$/g, '')
    .trim()
  if (!stripped) return ''
  // Only allow concrete numeric measurements/counts/labs or standardized short codes.
  // Reject qualitative filler tags ("large", "partial", "burned out", "option", "limited", "CT").
  if (/\d/.test(stripped) || ALLOWED_NON_NUMERIC_METRIC_RE.test(stripped)) {
    return stripped
  }
  return ''
}

const PDAC_VESSEL_KEYS = ['ca', 'cha', 'sma', 'aorta', 'mpv', 'smv', 'ivc', 'variant']
const PDAC_META_KEYS = ['regionalLn', 'distantLn', 'hematogenous', 'peritoneal']
const PDAC_PILL_KEYS = ['mpd', 'cbd', 'organInvasion']

const EHD_DUCT_KEYS = ['r2', 'rhd', 'rpd', 'rpdConf', 'primary', 'lhd', 'l2', 'chd', 'supraCbd', 'intraCbd']
const EHD_VESSEL_KEYS = ['rha', 'lha', 'pha', 'cha', 'rpv', 'lpv', 'mpv', 'smv', 'ca', 'sma']
const EHD_META_KEYS = ['regionalLn', 'liver', 'peritoneal', 'distant']
const EHD_PILL_KEYS = ['intervention', 'imageQuality']
const EHD_VARIANTS = ['classic', 'trifurcation', 'rpd_to_lhd', 'rpd_to_cbd', 'other']

const KNEE_LIG_KEYS = ['acl', 'pcl', 'mcl', 'lclPlc']
const KNEE_MEN_KEYS = ['medial', 'lateral', 'extensor', 'effusion']
const KNEE_COMP_KEYS = ['medial', 'lateral', 'patellofemoral', 'bone']

function normalizeKneeGroup(raw, keys) {
  const out = {}
  const src = raw && typeof raw === 'object' ? raw : {}
  for (const k of keys) {
    const v = src[k]
    if (v && typeof v === 'object' && typeof v.status === 'string' && v.status.trim()) {
      const tag = typeof v.tag === 'string' ? v.tag.trim() : ''
      const tone = ['ok', 'warn', 'pos'].includes(v.tone) ? v.tone : undefined
      out[k] = { status: v.status.trim(), ...(tag ? { tag } : {}), ...(tone ? { tone } : {}) }
    }
  }
  return out
}

function normalizeKnee(raw) {
  const k = raw && typeof raw === 'object' ? raw : {}
  return {
    ligaments: normalizeKneeGroup(k.ligaments, KNEE_LIG_KEYS),
    menisci: normalizeKneeGroup(k.menisci, KNEE_MEN_KEYS),
    compartments: normalizeKneeGroup(k.compartments, KNEE_COMP_KEYS),
    plan: typeof k.plan === 'string' ? k.plan : '',
    etc: typeof k.etc === 'string' ? k.etc : ''
  }
}

const VALID_KNOSP = new Set(['0', '1', '2', '3A', '3B', '4'])
function normKnosp(val) {
  if (val === null || val === undefined || val === '') return ''
  const s = String(val).trim().toUpperCase()
  return VALID_KNOSP.has(s) ? s : ''
}

function normalizePituitary(raw) {
  const p = raw && typeof raw === 'object' ? raw : {}
  return {
    hormoneFunction: typeof p.hormoneFunction === 'string' ? p.hormoneFunction : '',
    ...(Number.isFinite(Number(p.prolactinNgMl)) && p.prolactinNgMl !== '' && p.prolactinNgMl !== null
      ? { prolactinNgMl: Number(p.prolactinNgMl) }
      : {}),
    prolactinDisplay: typeof p.prolactinDisplay === 'string' ? p.prolactinDisplay : '',
    prlCheckOverride: typeof p.prlCheckOverride === 'string' ? p.prlCheckOverride : '',
    ...(['ok', 'warn', 'pos'].includes(p.prlCheckTone) ? { prlCheckTone: p.prlCheckTone } : {}),
    sizeText: typeof p.sizeText === 'string' ? p.sizeText : '',
    ...(Number.isFinite(Number(p.maxDiameterMm)) && p.maxDiameterMm !== '' && p.maxDiameterMm !== null
      ? { maxDiameterMm: Number(p.maxDiameterMm) }
      : {}),
    opticChiasm: typeof p.opticChiasm === 'string' ? p.opticChiasm : '',
    suprasellar: typeof p.suprasellar === 'string' ? p.suprasellar : '',
    infrasellar: typeof p.infrasellar === 'string' ? p.infrasellar : '',
    intervalGrowth: typeof p.intervalGrowth === 'string' ? p.intervalGrowth : '',
    ...(Number.isFinite(Number(p.growthMm)) && p.growthMm !== '' && p.growthMm !== null
      ? { growthMm: Number(p.growthMm) }
      : {}),
    knospRt: normKnosp(p.knospRt),
    knospLt: normKnosp(p.knospLt),
    apoplexy: typeof p.apoplexy === 'string' ? p.apoplexy : '',
    hydrocephalus: typeof p.hydrocephalus === 'string' ? p.hydrocephalus : '',
    plan: typeof p.plan === 'string' ? p.plan : '',
    etc: typeof p.etc === 'string' ? p.etc : ''
  }
}

const SHOULDER_TENDON_KEYS = ['sspIsp', 'ssc', 'tm']
const SHOULDER_GOUT_KEYS = ['ssp', 'isp', 'ssc', 'tm']
const SHOULDER_ASSOC_KEYS = ['labrum', 'bursaJoint', 'boneCartilage', 'acAcromion']

function normalizeShoulder(raw) {
  const s = raw && typeof raw === 'object' ? raw : {}
  const tendons = {}
  const rt = s.tendons && typeof s.tendons === 'object' ? s.tendons : {}
  for (const k of SHOULDER_TENDON_KEYS) {
    const v = rt[k]
    if (v && typeof v === 'object' && typeof v.status === 'string' && v.status.trim()) {
      const grade = ['intact', 'partial', 'full'].includes(v.grade) ? v.grade : undefined
      tendons[k] = {
        status: v.status.trim(),
        ...(grade ? { grade } : {}),
        ...(typeof v.size === 'string' && v.size.trim() ? { size: v.size.trim() } : {}),
        ...(typeof v.retraction === 'string' && v.retraction.trim() ? { retraction: v.retraction.trim() } : {}),
        ...(typeof v.delamination === 'string' && v.delamination.trim() ? { delamination: v.delamination.trim() } : {})
      }
    }
  }
  const goutallier = {}
  const rg = s.goutallier && typeof s.goutallier === 'object' ? s.goutallier : {}
  for (const k of SHOULDER_GOUT_KEYS) {
    const n = Number(rg[k])
    if (rg[k] !== '' && rg[k] !== null && rg[k] !== undefined && Number.isFinite(n) && n >= 0 && n <= 4) {
      goutallier[k] = Math.round(n)
    }
  }
  const associated = {}
  const ra = s.associated && typeof s.associated === 'object' ? s.associated : {}
  for (const k of SHOULDER_ASSOC_KEYS) {
    if (typeof ra[k] === 'string' && ra[k].trim()) associated[k] = ra[k].trim()
  }
  return {
    tendons,
    goutallier,
    tangentSign: typeof s.tangentSign === 'string' ? s.tangentSign : '',
    biceps: typeof s.biceps === 'string' ? s.biceps : '',
    associated,
    plan: typeof s.plan === 'string' ? s.plan : '',
    etc: typeof s.etc === 'string' ? s.etc : ''
  }
}

function normalizeDuctEntry(raw) {
  if (raw && typeof raw === 'object' && Number.isFinite(Number(raw.fill))) {
    const fill = Math.max(0, Math.min(100, Math.round(Number(raw.fill))))
    const tone = raw.tone === 'warn' ? 'warn' : 'inv'
    return { fill, tone }
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return { fill: Math.max(0, Math.min(100, Math.round(raw))), tone: 'inv' }
  }
  if (raw === 'inv') return { fill: 100, tone: 'inv' }
  if (raw === 'partial') return { fill: 35, tone: 'inv' }
  if (raw === 'warn') return { fill: 100, tone: 'warn' }
  if (raw === 'clear') return { fill: 0, tone: 'inv' }
  return null
}

function normalizeEhd(raw) {
  const e = raw && typeof raw === 'object' ? raw : {}
  const ducts = {}
  const rd = e.ducts && typeof e.ducts === 'object' ? e.ducts : {}
  for (const k of EHD_DUCT_KEYS) {
    const entry = normalizeDuctEntry(rd[k])
    if (entry) ducts[k] = entry
  }
  const vessels = {}
  const rv = e.vessels && typeof e.vessels === 'object' ? e.vessels : {}
  for (const k of EHD_VESSEL_KEYS) {
    if (rv[k] && typeof rv[k] === 'object' && typeof rv[k].status === 'string' && rv[k].status.trim()) {
      const tag = ['Clear', 'Abut', 'Inv'].includes(rv[k].tag) ? rv[k].tag : ''
      vessels[k] = { status: rv[k].status.trim(), ...(tag ? { tag } : {}) }
    }
  }
  const metastasis = {}
  const rm = e.metastasis && typeof e.metastasis === 'object' ? e.metastasis : {}
  for (const k of EHD_META_KEYS) {
    if (typeof rm[k] === 'string' && rm[k].trim()) metastasis[k] = rm[k].trim()
  }
  const metastasisTone = {}
  const rmt = e.metastasisTone && typeof e.metastasisTone === 'object' ? e.metastasisTone : {}
  for (const k of EHD_META_KEYS) {
    if (['benign', 'indeterminate', 'positive'].includes(rmt[k])) metastasisTone[k] = rmt[k]
  }
  const pillTone = {}
  const rpt = e.pillTone && typeof e.pillTone === 'object' ? e.pillTone : {}
  for (const k of EHD_PILL_KEYS) {
    if (['clear', 'warn', 'pos'].includes(rpt[k])) pillTone[k] = rpt[k]
  }
  return {
    location: typeof e.location === 'string' ? e.location : '',
    bismuth: typeof e.bismuth === 'string' ? e.bismuth : '',
    morphology: typeof e.morphology === 'string' ? e.morphology : '',
    intervention: typeof e.intervention === 'string' ? e.intervention : '',
    imageQuality: typeof e.imageQuality === 'string' ? e.imageQuality : '',
    pillTone,
    biliaryVariant: EHD_VARIANTS.includes(e.biliaryVariant) ? e.biliaryVariant : 'classic',
    biliaryVariantNote: typeof e.biliaryVariantNote === 'string' ? e.biliaryVariantNote : '',
    ductNote: typeof e.ductNote === 'string' ? e.ductNote : '',
    ducts,
    vessels,
    arteryVariant: typeof e.arteryVariant === 'string' ? e.arteryVariant : '',
    pvVariant: typeof e.pvVariant === 'string' ? e.pvVariant : '',
    metastasis,
    metastasisTone,
    frl: typeof e.frl === 'string' ? e.frl : '',
    ...( ['clear', 'warn', 'pos'].includes(e.frlTone) ? { frlTone: e.frlTone } : {} ),
    resectability: typeof e.resectability === 'string' ? e.resectability : '',
    ...( ['clear', 'warn', 'pos'].includes(e.resectabilityTone) ? { resectabilityTone: e.resectabilityTone } : {} ),
    plan: typeof e.plan === 'string' ? e.plan : '',
    etc: typeof e.etc === 'string' ? e.etc : ''
  }
}

function normalizePdac(raw) {
  const p = raw && typeof raw === 'object' ? raw : {}
  const vessels = {}
  const rv = p.vessels && typeof p.vessels === 'object' ? p.vessels : {}
  for (const k of PDAC_VESSEL_KEYS) {
    if (rv[k] && typeof rv[k] === 'object' && typeof rv[k].status === 'string' && rv[k].status.trim()) {
      const tag = ['R', 'BR', 'LA'].includes(rv[k].tag) ? rv[k].tag : ''
      vessels[k] = { status: rv[k].status.trim(), ...(tag ? { tag } : {}) }
    }
  }
  const metastasis = {}
  const rm = p.metastasis && typeof p.metastasis === 'object' ? p.metastasis : {}
  for (const k of PDAC_META_KEYS) {
    if (typeof rm[k] === 'string' && rm[k].trim()) metastasis[k] = rm[k].trim()
  }
  const metastasisTone = {}
  const rmt = p.metastasisTone && typeof p.metastasisTone === 'object' ? p.metastasisTone : {}
  for (const k of PDAC_META_KEYS) {
    if (['benign', 'indeterminate', 'positive'].includes(rmt[k])) metastasisTone[k] = rmt[k]
  }
  const pillTone = {}
  const rpt = p.pillTone && typeof p.pillTone === 'object' ? p.pillTone : {}
  for (const k of PDAC_PILL_KEYS) {
    if (['clear', 'warn', 'pos'].includes(rpt[k])) pillTone[k] = rpt[k]
  }
  const rr = p.resectability && typeof p.resectability === 'object' ? p.resectability : {}
  const resectability = {
    ...(typeof rr.vascular === 'string' && rr.vascular.trim() ? { vascular: rr.vascular.trim() } : {}),
    ...(typeof rr.metastasis === 'string' && rr.metastasis.trim() ? { metastasis: rr.metastasis.trim() } : {}),
    ...(typeof rr.overall === 'string' && rr.overall.trim() ? { overall: rr.overall.trim() } : {}),
    ...(typeof rr.reason === 'string' && rr.reason.trim() ? { reason: rr.reason.trim() } : {})
  }
  return {
    location: typeof p.location === 'string' ? p.location : '',
    size: typeof p.size === 'string' ? p.size : '',
    mpd: typeof p.mpd === 'string' ? p.mpd : '',
    cbd: typeof p.cbd === 'string' ? p.cbd : '',
    organInvasion: typeof p.organInvasion === 'string' ? p.organInvasion : '',
    pillTone,
    morph: typeof p.morph === 'string' ? p.morph : '',
    vessels,
    metastasis,
    metastasisTone,
    resectability,
    plan: typeof p.plan === 'string' ? p.plan : '',
    etc: typeof p.etc === 'string' ? p.etc : ''
  }
}

export function normalizeMdtBoard(raw) {
  const base = raw && typeof raw === 'object' ? raw : {}
  const preset = getPreset(base.presetId)
  const slots = {}
  const rawSlots = base.slots && typeof base.slots === 'object' ? base.slots : {}
  const slotDefs = preset ? preset.slots : []

  for (const s of slotDefs) {
    const arr = Array.isArray(rawSlots[s.id]) ? rawSlots[s.id] : []
    slots[s.id] = arr
      .filter(it => it && typeof it.text === 'string' && it.text.trim())
      .map(it => ({
        id: slugify(it.id || it.text),
        trend: VALID_TRENDS.has(it.trend) ? it.trend : 'neutral',
        text: it.text.trim(),
        ...(typeof it.metric === 'string' && it.metric.trim() ? { metric: it.metric.trim() } : {})
      }))
  }

  const recentTurns = Array.isArray(base.recentTurns)
    ? base.recentTurns
        .filter(t => t && Array.isArray(t.actions))
        .map(t => ({
          turn: Number(t.turn) || 0,
          actions: t.actions.map(String).filter(Boolean)
        }))
        .slice(-8)
    : []

  return {
    turn: Number.isFinite(Number(base.turn)) ? Number(base.turn) : 0,
    presetId: preset ? preset.id : null,
    ...(typeof base.patientId === 'string' && base.patientId.trim() ? { patientId: base.patientId.trim() } : {}),
    ...(typeof base.patientDemographics === 'string' && base.patientDemographics.trim()
      ? { patientDemographics: base.patientDemographics.trim() }
      : {}),
    caseId: typeof base.caseId === 'string' ? base.caseId : '',
    hx: typeof base.hx === 'string' ? base.hx : '',
    treatments: Array.isArray(base.treatments) ? base.treatments.map(String).filter(Boolean) : [],
    modalities: Array.isArray(base.modalities) ? base.modalities.map(String).filter(Boolean) : [],
    slots,
    ...(preset?.id === 'pdac' || base.pdac ? { pdac: normalizePdac(base.pdac) } : {}),
    ...(preset?.id === 'ehd' || base.ehd ? { ehd: normalizeEhd(base.ehd) } : {}),
    ...(preset?.id === 'knee' || base.knee ? { knee: normalizeKnee(base.knee) } : {}),
    ...(preset?.id === 'pituitary' || base.pituitary ? { pituitary: normalizePituitary(base.pituitary) } : {}),
    ...(preset?.id === 'shoulder' || base.shoulder ? { shoulder: normalizeShoulder(base.shoulder) } : {}),
    recentTurns,
    clarification: typeof base.clarification === 'string' ? base.clarification : ''
  }
}

export function applyMdtToolCalls(prevState, functionCalls) {
  const calls = Array.isArray(functionCalls) ? functionCalls : []

  // Check for navigation / overview / advisor commands
  const showOverview = calls.some(fc => fc?.name === 'showSlideOverview')
  const advisorCall = calls.find(fc => fc?.name === 'consultAdvisor')
  const advisorQuery =
    typeof advisorCall?.args?.question === 'string' && advisorCall.args.question.trim()
      ? advisorCall.args.question.trim()
      : ''
  const nextCaseCall = calls.find(fc => fc?.name === 'nextCase')
  const navCall = calls.find(fc => fc?.name === 'navigateSlide')

  let navigate = null
  if (navCall?.args && typeof navCall.args === 'object') {
    const a = navCall.args
    navigate = {
      ...(typeof a.direction === 'string' ? { direction: a.direction } : {}),
      ...(Number.isFinite(Number(a.slideNumber)) ? { slideNumber: Math.floor(Number(a.slideNumber)) } : {}),
      ...(typeof a.caseId === 'string' && a.caseId.trim() ? { caseId: a.caseId.trim() } : {})
    }
  } else if (nextCaseCall) {
    navigate = { direction: 'next' }
  }

  const hasBoardMutations = calls.some(
    fc =>
      fc?.name &&
      fc.name !== 'incompleteUtterance' &&
      fc.name !== 'nextCase' &&
      fc.name !== 'navigateSlide' &&
      fc.name !== 'listSlides' &&
      fc.name !== 'queryFhir' &&
      fc.name !== 'consultAdvisor' &&
      fc.name !== 'showSlideOverview'
  )

  if ((navigate || showOverview || advisorQuery) && !hasBoardMutations) {
    return {
      canvas: normalizeMdtBoard(prevState),
      changedIds: [],
      incomplete: false,
      heldTranscript: '',
      nextCase: Boolean(nextCaseCall),
      navigate,
      showOverview,
      advisorQuery
    }
  }

  // Check if the model flagged this chunk as an incomplete mid-sentence utterance
  const incompleteCall = calls.find(fc => fc?.name === 'incompleteUtterance')

  if (incompleteCall && !hasBoardMutations) {
    return {
      canvas: normalizeMdtBoard(prevState),
      changedIds: [],
      incomplete: true,
      heldTranscript: typeof incompleteCall?.args?.transcript === 'string'
        ? incompleteCall.args.transcript.trim()
        : '',
      nextCase: false,
      navigate: null,
      showOverview: false
    }
  }

  const next = normalizeMdtBoard(prevState)
  next.turn += 1
  const changedIds = new Set()
  const actionLog = []
  let askedNewClarification = false

  // Pass 1: selectPreset first — preserve existing items if already populated
  for (const fc of calls) {
    if (fc?.name === 'selectPreset') {
      const chosen = fc?.args?.preset
      if (chosen && MDT_PRESETS[chosen]) {
        if (next.presetId !== chosen) {
          const prevSlots = next.slots || {}
          next.presetId = chosen
          const migrated = {}
          for (const s of MDT_PRESETS[chosen].slots) {
            migrated[s.id] = Array.isArray(prevSlots[s.id]) ? prevSlots[s.id] : []
          }
          next.slots = migrated
          changedIds.add('preset')
          actionLog.push(`selectPreset(${chosen})`)
        }
      }
    }
  }

  if (!next.presetId && hasBoardMutations) {
    const hasPdacCall = calls.some(c => c?.name === 'updatePdac')
    const hasEhdCall = calls.some(c => c?.name === 'updateEhd')
    const hasKneeCall = calls.some(c => c?.name === 'updateKnee')
    const hasPituitaryCall = calls.some(c => c?.name === 'updatePituitary')
    const hasShoulderCall = calls.some(c => c?.name === 'updateShoulder')
    const itemSlots = calls.filter(c => c?.name === 'upsertItem').map(c => c?.args?.slot)
    if (hasPituitaryCall) {
      next.presetId = 'pituitary'
      next.pituitary = normalizePituitary(next.pituitary)
    } else if (hasShoulderCall) {
      next.presetId = 'shoulder'
      next.shoulder = normalizeShoulder(next.shoulder)
    } else if (hasKneeCall) {
      next.presetId = 'knee'
      next.knee = normalizeKnee(next.knee)
    } else if (hasEhdCall) {
      next.presetId = 'ehd'
      next.ehd = normalizeEhd(next.ehd)
    } else if (hasPdacCall) {
      next.presetId = 'pdac'
      next.pdac = normalizePdac(next.pdac)
    } else if (itemSlots.some(s => s === 'index' || s === 'vascular' || s === 'intrahepatic' || s === 'extrahepatic')) {
      next.presetId = 'liver'
    } else if (itemSlots.some(s => s === 'liver' || s === 'lung')) {
      next.presetId = 'colorectal'
    } else {
      next.presetId = 'general'
    }
    for (const s of MDT_PRESETS[next.presetId].slots) {
      next.slots[s.id] = next.slots[s.id] || []
    }
    changedIds.add('preset')
  }

  const activePreset = getPreset(next.presetId)
  const validSlots = new Set(activePreset ? activePreset.slots.map(s => s.id) : [])

  // Pass 2: apply header and slot item updates
  for (const fc of calls) {
    const name = fc?.name
    const args = fc?.args && typeof fc.args === 'object' ? fc.args : {}

    if (name === 'setHeader') {
      if (typeof args.caseId === 'string' && args.caseId.trim()) {
        next.caseId = args.caseId.trim()
        changedIds.add('header:caseId')
        actionLog.push(`setCaseId("${next.caseId}")`)
      }
      if (typeof args.patientId === 'string' && args.patientId.trim()) {
        next.patientId = args.patientId.replace(/^(?:pid|patient|mrn)\s*#?:?\s*/i, '').trim()
        changedIds.add('header:patientId')
        actionLog.push(`setPatientId("${next.patientId}")`)
      }
      if (typeof args.hx === 'string' && args.hx.trim()) {
        next.hx = args.hx.trim()
        changedIds.add('header:hx')
        actionLog.push(`setHx("${next.hx}")`)
      }
      if (Array.isArray(args.treatments) && args.treatments.length > 0) {
        next.treatments = args.treatments.map(String).map(s => s.trim()).filter(Boolean)
        changedIds.add('header:treatments')
        actionLog.push(`setTreatments([${next.treatments.join(', ')}])`)
      }
      if (Array.isArray(args.modalities) && args.modalities.length > 0) {
        next.modalities = args.modalities.map(String).map(s => s.trim()).filter(Boolean)
        changedIds.add('header:modalities')
        actionLog.push(`setModalities([${next.modalities.join(', ')}])`)
      }
    } else if (name === 'upsertItem' && activePreset) {
      const slot = validSlots.has(args.slot) ? args.slot : activePreset.slots[0].id
      const id = slugify(args.id || args.text, `item-${next.turn}`)
      const trend = VALID_TRENDS.has(args.trend) ? args.trend : 'neutral'
      const text = String(args.text || '').trim()
      if (!text) continue
      const metric = cleanMetric(args.metric)
      const item = {
        id,
        trend,
        text,
        ...(metric ? { metric } : {})
      }
      const list = next.slots[slot] || []
      const idx = list.findIndex(it => it.id === id)
      const verb = idx >= 0 ? 'updated' : 'added'
      if (idx >= 0) list[idx] = item
      else list.push(item)
      next.slots[slot] = list
      changedIds.add(`item:${slot}:${id}`)
      actionLog.push(`${verb} ${slot}/${id}: "${text}"${item.metric ? ` (${item.metric})` : ''}`)
    } else if (name === 'removeItem' && activePreset) {
      const slot = validSlots.has(args.slot) ? args.slot : null
      const id = slugify(args.id)
      if (slot && Array.isArray(next.slots[slot])) {
        next.slots[slot] = next.slots[slot].filter(it => it.id !== id && it.id !== args.id)
        actionLog.push(`removed ${slot}/${id}`)
      }
    } else if (name === 'updatePdac') {
      if (next.presetId !== 'pdac') next.presetId = 'pdac'
      const p = normalizePdac(next.pdac)
      const scalarFields = ['location', 'size', 'mpd', 'cbd', 'organInvasion', 'morph', 'plan', 'etc']
      for (const f of scalarFields) {
        if (typeof args[f] === 'string') {
          p[f] = args[f].trim()
          changedIds.add(`pdac:${f}`)
          actionLog.push(`pdac.${f}="${p[f]}"`)
        }
      }
      if (args.vessels && typeof args.vessels === 'object') {
        for (const k of PDAC_VESSEL_KEYS) {
          const v = args.vessels[k]
          if (v === null || v === '') {
            delete p.vessels[k]
            changedIds.add(`pdac:vessel:${k}`)
          } else if (v && typeof v === 'object' && typeof v.status === 'string') {
            const st = v.status.trim()
            if (!st) {
              delete p.vessels[k]
            } else {
              const tag = ['R', 'BR', 'LA'].includes(v.tag) ? v.tag : ''
              p.vessels[k] = { status: st, ...(tag ? { tag } : {}) }
            }
            changedIds.add(`pdac:vessel:${k}`)
            actionLog.push(`pdac.vessel.${k}=${st}${v.tag ? `(${v.tag})` : ''}`)
          }
        }
      }
      if (args.metastasis && typeof args.metastasis === 'object') {
        for (const k of PDAC_META_KEYS) {
          if (typeof args.metastasis[k] === 'string') {
            const val = args.metastasis[k].trim()
            if (!val) delete p.metastasis[k]
            else p.metastasis[k] = val
            changedIds.add(`pdac:meta:${k}`)
            actionLog.push(`pdac.meta.${k}="${val}"`)
          }
        }
      }
      if (args.pillTone && typeof args.pillTone === 'object') {
        for (const k of PDAC_PILL_KEYS) {
          const t = args.pillTone[k]
          if (['clear', 'warn', 'pos'].includes(t)) {
            p.pillTone[k] = t
            changedIds.add(`pdac:${k}`)
          }
        }
      }
      if (args.metastasisTone && typeof args.metastasisTone === 'object') {
        for (const k of PDAC_META_KEYS) {
          const t = args.metastasisTone[k]
          if (['benign', 'indeterminate', 'positive'].includes(t)) {
            p.metastasisTone[k] = t
            changedIds.add(`pdac:meta:${k}`)
          }
        }
      }
      if (args.resectability && typeof args.resectability === 'object') {
        for (const k of ['vascular', 'metastasis', 'overall', 'reason']) {
          if (typeof args.resectability[k] === 'string') {
            const val = args.resectability[k].trim()
            if (!val) delete p.resectability[k]
            else p.resectability[k] = val
            changedIds.add(`pdac:resect:${k}`)
          }
        }
        actionLog.push(`pdac.resect=${p.resectability.overall || ''}`)
      }
      next.pdac = p
    } else if (name === 'updateEhd') {
      if (next.presetId !== 'ehd') next.presetId = 'ehd'
      const e = normalizeEhd(next.ehd)
      const scalarFields = [
        'location',
        'bismuth',
        'morphology',
        'intervention',
        'imageQuality',
        'biliaryVariantNote',
        'ductNote',
        'arteryVariant',
        'pvVariant',
        'frl',
        'resectability',
        'plan',
        'etc'
      ]
      for (const f of scalarFields) {
        if (typeof args[f] === 'string') {
          e[f] = args[f].trim()
          changedIds.add(`ehd:${f}`)
          actionLog.push(`ehd.${f}="${e[f]}"`)
        }
      }
      if (typeof args.biliaryVariant === 'string' && EHD_VARIANTS.includes(args.biliaryVariant)) {
        e.biliaryVariant = args.biliaryVariant
        changedIds.add('ehd:biliaryVariant')
        actionLog.push(`ehd.biliaryVariant=${e.biliaryVariant}`)
      }
      if (['clear', 'warn', 'pos'].includes(args.frlTone)) {
        e.frlTone = args.frlTone
        changedIds.add('ehd:frl')
      }
      if (['clear', 'warn', 'pos'].includes(args.resectabilityTone)) {
        e.resectabilityTone = args.resectabilityTone
        changedIds.add('ehd:resectability')
      }
      if (args.pillTone && typeof args.pillTone === 'object') {
        for (const k of EHD_PILL_KEYS) {
          const t = args.pillTone[k]
          if (['clear', 'warn', 'pos'].includes(t)) {
            e.pillTone[k] = t
            changedIds.add(`ehd:${k}`)
          }
        }
      }
      if (args.ducts && typeof args.ducts === 'object') {
        const rawDucts = { ...args.ducts }
        if (rawDucts.rad !== undefined && rawDucts.r2 === undefined) {
          rawDucts.r2 = rawDucts.rad
        }
        for (const k of EHD_DUCT_KEYS) {
          const st = rawDucts[k]
          if (st === null || st === '') {
            delete e.ducts[k]
            changedIds.add(`ehd:duct:${k}`)
          } else {
            const entry = normalizeDuctEntry(st)
            if (entry) {
              e.ducts[k] = entry
              changedIds.add(`ehd:duct:${k}`)
              actionLog.push(`ehd.duct.${k}=${entry.fill}%${entry.tone === 'warn' ? '(warn)' : ''}`)
            }
          }
        }
      }
      if (args.vessels && typeof args.vessels === 'object') {
        for (const k of EHD_VESSEL_KEYS) {
          const v = args.vessels[k]
          if (v === null || v === '') {
            delete e.vessels[k]
            changedIds.add(`ehd:vessel:${k}`)
          } else if (v && typeof v === 'object' && typeof v.status === 'string') {
            const st = v.status.trim()
            if (!st) {
              delete e.vessels[k]
            } else {
              const tag = ['Clear', 'Abut', 'Inv'].includes(v.tag) ? v.tag : ''
              e.vessels[k] = { status: st, ...(tag ? { tag } : {}) }
            }
            changedIds.add(`ehd:vessel:${k}`)
            actionLog.push(`ehd.vessel.${k}=${st}${v.tag ? `(${v.tag})` : ''}`)
          }
        }
      }
      if (args.metastasis && typeof args.metastasis === 'object') {
        for (const k of EHD_META_KEYS) {
          if (typeof args.metastasis[k] === 'string') {
            const val = args.metastasis[k].trim()
            if (!val) delete e.metastasis[k]
            else e.metastasis[k] = val
            changedIds.add(`ehd:meta:${k}`)
            actionLog.push(`ehd.meta.${k}="${val}"`)
          }
        }
      }
      if (args.metastasisTone && typeof args.metastasisTone === 'object') {
        for (const k of EHD_META_KEYS) {
          const t = args.metastasisTone[k]
          if (['benign', 'indeterminate', 'positive'].includes(t)) {
            e.metastasisTone[k] = t
            changedIds.add(`ehd:meta:${k}`)
          }
        }
      }
      next.ehd = e
    } else if (name === 'updateKnee') {
      if (next.presetId !== 'knee') next.presetId = 'knee'
      const kn = normalizeKnee(next.knee)
      const groups = [
        ['ligaments', KNEE_LIG_KEYS],
        ['menisci', KNEE_MEN_KEYS],
        ['compartments', KNEE_COMP_KEYS]
      ]
      for (const [grp, keys] of groups) {
        if (args[grp] && typeof args[grp] === 'object') {
          for (const k of keys) {
            const v = args[grp][k]
            if (v === null || v === '') {
              delete kn[grp][k]
              changedIds.add(`knee:${grp}:${k}`)
            } else if (v && typeof v === 'object' && typeof v.status === 'string') {
              const st = v.status.trim()
              if (!st) {
                delete kn[grp][k]
              } else {
                const tag = typeof v.tag === 'string' ? v.tag.trim() : ''
                const tone = ['ok', 'warn', 'pos'].includes(v.tone) ? v.tone : undefined
                kn[grp][k] = { status: st, ...(tag ? { tag } : {}), ...(tone ? { tone } : {}) }
              }
              changedIds.add(`knee:${grp}:${k}`)
              actionLog.push(`knee.${grp}.${k}=${st}`)
            }
          }
        }
      }
      for (const f of ['plan', 'etc']) {
        if (typeof args[f] === 'string') {
          kn[f] = args[f].trim()
          changedIds.add(`knee:${f}`)
          actionLog.push(`knee.${f}="${kn[f]}"`)
        }
      }
      next.knee = kn
    } else if (name === 'updatePituitary') {
      if (next.presetId !== 'pituitary') next.presetId = 'pituitary'
      const p = normalizePituitary(next.pituitary)
      const strFields = [
        'hormoneFunction',
        'prolactinDisplay',
        'prlCheckOverride',
        'sizeText',
        'opticChiasm',
        'suprasellar',
        'infrasellar',
        'intervalGrowth',
        'apoplexy',
        'hydrocephalus',
        'plan',
        'etc'
      ]
      for (const f of strFields) {
        if (typeof args[f] === 'string') {
          p[f] = args[f].trim()
          changedIds.add(`pit:${f}`)
          actionLog.push(`pit.${f}="${p[f]}"`)
        }
      }
      if (Number.isFinite(Number(args.prolactinNgMl))) {
        p.prolactinNgMl = Number(args.prolactinNgMl)
        if (!p.prolactinDisplay) p.prolactinDisplay = `${p.prolactinNgMl} ng/mL`
        changedIds.add('pit:prolactin')
        actionLog.push(`pit.prl=${p.prolactinNgMl}`)
      }
      if (Number.isFinite(Number(args.prolactinMiuL)) && !Number.isFinite(Number(args.prolactinNgMl))) {
        const miu = Number(args.prolactinMiuL)
        const ng = Math.round((miu / 21.2) * 10) / 10
        p.prolactinNgMl = ng
        p.prolactinDisplay = `${ng} ng/mL (${Math.round(miu)} mIU/L)`
        changedIds.add('pit:prolactin')
        actionLog.push(`pit.prl=${ng}ng/mL`)
      }
      if (Number.isFinite(Number(args.maxDiameterMm))) {
        p.maxDiameterMm = Number(args.maxDiameterMm)
        if (!p.sizeText) p.sizeText = `${p.maxDiameterMm} mm`
        changedIds.add('pit:sizeText')
      }
      if (Number.isFinite(Number(args.growthMm))) {
        p.growthMm = Number(args.growthMm)
        if (!p.intervalGrowth) p.intervalGrowth = `+${p.growthMm} mm vs. baseline`
        changedIds.add('pit:intervalGrowth')
      }
      if (['ok', 'warn', 'pos'].includes(args.prlCheckTone)) {
        p.prlCheckTone = args.prlCheckTone
      }
      if (args.knospRt !== undefined) {
        p.knospRt = normKnosp(args.knospRt)
        changedIds.add('pit:knosp')
        actionLog.push(`pit.knospRt=${p.knospRt}`)
      }
      if (args.knospLt !== undefined) {
        p.knospLt = normKnosp(args.knospLt)
        changedIds.add('pit:knosp')
        actionLog.push(`pit.knospLt=${p.knospLt}`)
      }
      next.pituitary = p
    } else if (name === 'updateShoulder') {
      if (next.presetId !== 'shoulder') next.presetId = 'shoulder'
      const sh = normalizeShoulder(next.shoulder)
      if (args.tendons && typeof args.tendons === 'object') {
        for (const k of SHOULDER_TENDON_KEYS) {
          const v = args.tendons[k]
          if (v === null || v === '') {
            delete sh.tendons[k]
            changedIds.add(`sh:tendon:${k}`)
          } else if (v && typeof v === 'object') {
            const prev = sh.tendons[k] || { status: '' }
            const status = typeof v.status === 'string' ? v.status.trim() : prev.status
            if (!status) {
              delete sh.tendons[k]
            } else {
              const grade = ['intact', 'partial', 'full'].includes(v.grade) ? v.grade : prev.grade
              sh.tendons[k] = {
                status,
                ...(grade ? { grade } : {}),
                ...(typeof v.size === 'string' ? (v.size.trim() ? { size: v.size.trim() } : {}) : prev.size ? { size: prev.size } : {}),
                ...(typeof v.retraction === 'string' ? (v.retraction.trim() ? { retraction: v.retraction.trim() } : {}) : prev.retraction ? { retraction: prev.retraction } : {}),
                ...(typeof v.delamination === 'string' ? (v.delamination.trim() ? { delamination: v.delamination.trim() } : {}) : prev.delamination ? { delamination: prev.delamination } : {})
              }
            }
            changedIds.add(`sh:tendon:${k}`)
            actionLog.push(`sh.tendon.${k}=${status}`)
          }
        }
      }
      if (args.goutallier && typeof args.goutallier === 'object') {
        for (const k of SHOULDER_GOUT_KEYS) {
          const n = Number(args.goutallier[k])
          if (args.goutallier[k] === null || args.goutallier[k] === '') {
            delete sh.goutallier[k]
            changedIds.add(`sh:gout:${k}`)
          } else if (Number.isFinite(n) && n >= 0 && n <= 4) {
            sh.goutallier[k] = Math.round(n)
            changedIds.add(`sh:gout:${k}`)
            actionLog.push(`sh.gout.${k}=${Math.round(n)}`)
          }
        }
      }
      if (args.associated && typeof args.associated === 'object') {
        for (const k of SHOULDER_ASSOC_KEYS) {
          if (typeof args.associated[k] === 'string') {
            const val = args.associated[k].trim()
            if (!val) delete sh.associated[k]
            else sh.associated[k] = val
            changedIds.add(`sh:assoc:${k}`)
            actionLog.push(`sh.assoc.${k}="${val}"`)
          }
        }
      }
      for (const f of ['tangentSign', 'biceps', 'plan', 'etc']) {
        if (typeof args[f] === 'string') {
          sh[f] = args[f].trim()
          changedIds.add(`sh:${f}`)
          actionLog.push(`sh.${f}="${sh[f]}"`)
        }
      }
      next.shoulder = sh
    } else if (name === 'askClarification') {
      const q = typeof args.question === 'string' ? args.question.trim() : ''
      if (q) {
        next.clarification = q
        askedNewClarification = true
        changedIds.add('clarification')
        actionLog.push(`asked: "${q}"`)
      }
    }
  }

  // Clear previous clarification once the attending responds and updates the board
  if (!askedNewClarification && actionLog.length > 0 && next.clarification) {
    next.clarification = ''
  }

  if (actionLog.length > 0) {
    next.recentTurns = [...next.recentTurns, { turn: next.turn, actions: actionLog }].slice(-8)
  }

  return {
    canvas: next,
    changedIds: Array.from(changedIds),
    incomplete: false,
    heldTranscript: '',
    nextCase: Boolean(nextCaseCall),
    navigate,
    showOverview,
    advisorQuery
  }
}
