export type PresetId = 'colorectal' | 'liver' | 'pdac' | 'ehd' | 'knee' | 'pituitary' | 'shoulder' | 'general'
export type ItemTrend = 'up' | 'down' | 'new' | 'stable' | 'clear' | 'question' | 'neutral'
export type PdacResectTag = 'R' | 'BR' | 'LA' | ''
export type EhdVesselTag = 'Clear' | 'Abut' | 'Inv' | ''
export type KneeTone = 'ok' | 'warn' | 'pos'

export interface KneeCellEntry {
  status: string
  tag?: string
  tone?: KneeTone
}

export interface KneeState {
  ligaments: {
    acl?: KneeCellEntry
    pcl?: KneeCellEntry
    mcl?: KneeCellEntry
    lclPlc?: KneeCellEntry
  }
  menisci: {
    medial?: KneeCellEntry
    lateral?: KneeCellEntry
    extensor?: KneeCellEntry
    effusion?: KneeCellEntry
  }
  compartments: {
    medial?: KneeCellEntry
    lateral?: KneeCellEntry
    patellofemoral?: KneeCellEntry
    bone?: KneeCellEntry
  }
  plan: string
  etc: string
}

export function createEmptyKneeState(): KneeState {
  return {
    ligaments: {},
    menisci: {},
    compartments: {},
    plan: '',
    etc: ''
  }
}

export type PituitaryKnosp = '0' | '1' | '2' | '3A' | '3B' | '4' | ''

export interface PituitaryState {
  hormoneFunction: string
  prolactinNgMl?: number
  prolactinDisplay: string
  prlCheckOverride: string
  prlCheckTone?: KneeTone
  sizeText: string
  maxDiameterMm?: number
  opticChiasm: string
  suprasellar: string
  infrasellar: string
  intervalGrowth: string
  growthMm?: number
  knospRt: PituitaryKnosp
  knospLt: PituitaryKnosp
  apoplexy: string
  hydrocephalus: string
  plan: string
  etc: string
}

export function createEmptyPituitaryState(): PituitaryState {
  return {
    hormoneFunction: '',
    prolactinDisplay: '',
    prlCheckOverride: '',
    sizeText: '',
    opticChiasm: '',
    suprasellar: '',
    infrasellar: '',
    intervalGrowth: '',
    knospRt: '',
    knospLt: '',
    apoplexy: '',
    hydrocephalus: '',
    plan: '',
    etc: ''
  }
}

export interface ShoulderTendonEntry {
  status: string
  grade?: 'intact' | 'partial' | 'full'
  size?: string
  retraction?: string
  delamination?: string
}

export interface ShoulderState {
  tendons: {
    sspIsp?: ShoulderTendonEntry
    ssc?: ShoulderTendonEntry
    tm?: ShoulderTendonEntry
  }
  goutallier: {
    ssp?: number
    isp?: number
    ssc?: number
    tm?: number
  }
  tangentSign: string
  biceps: string
  associated: {
    labrum?: string
    bursaJoint?: string
    boneCartilage?: string
    acAcromion?: string
  }
  plan: string
  etc: string
}

export function createEmptyShoulderState(): ShoulderState {
  return {
    tendons: {},
    goutallier: {},
    tangentSign: '',
    biceps: '',
    associated: {},
    plan: '',
    etc: ''
  }
}
export type EhdDuctTone = 'inv' | 'warn'
export type EhdBiliaryVariant = 'classic' | 'trifurcation' | 'rpd_to_lhd' | 'rpd_to_cbd' | 'other'

export interface EhdDuctEntry {
  fill: number
  tone?: EhdDuctTone
}

export interface EhdVesselEntry {
  status: string
  tag?: EhdVesselTag
}

export interface EhdState {
  location: string
  bismuth: string
  morphology: string
  intervention: string
  imageQuality: string
  pillTone?: {
    intervention?: PdacPillTone
    imageQuality?: PdacPillTone
  }
  biliaryVariant: EhdBiliaryVariant
  biliaryVariantNote: string
  ductNote: string
  ducts: {
    r2?: EhdDuctEntry
    rhd?: EhdDuctEntry
    rpd?: EhdDuctEntry
    rpdConf?: EhdDuctEntry
    primary?: EhdDuctEntry
    lhd?: EhdDuctEntry
    l2?: EhdDuctEntry
    chd?: EhdDuctEntry
    supraCbd?: EhdDuctEntry
    intraCbd?: EhdDuctEntry
  }
  vessels: {
    rha?: EhdVesselEntry
    lha?: EhdVesselEntry
    pha?: EhdVesselEntry
    cha?: EhdVesselEntry
    rpv?: EhdVesselEntry
    lpv?: EhdVesselEntry
    mpv?: EhdVesselEntry
    smv?: EhdVesselEntry
    ca?: EhdVesselEntry
    sma?: EhdVesselEntry
  }
  arteryVariant: string
  pvVariant: string
  metastasis: {
    regionalLn?: string
    liver?: string
    peritoneal?: string
    distant?: string
  }
  metastasisTone?: {
    regionalLn?: PdacMetaTone
    liver?: PdacMetaTone
    peritoneal?: PdacMetaTone
    distant?: PdacMetaTone
  }
  frl: string
  frlTone?: PdacPillTone
  resectability: string
  resectabilityTone?: PdacPillTone
  plan: string
  etc: string
}

export function createEmptyEhdState(): EhdState {
  return {
    location: '',
    bismuth: '',
    morphology: '',
    intervention: '',
    imageQuality: '',
    biliaryVariant: 'classic',
    biliaryVariantNote: '',
    ductNote: '',
    ducts: {},
    vessels: {},
    arteryVariant: '',
    pvVariant: '',
    metastasis: {},
    frl: '',
    resectability: '',
    plan: '',
    etc: ''
  }
}

export interface PdacVesselEntry {
  status: string
  tag?: PdacResectTag
}

export type PdacMetaTone = 'benign' | 'indeterminate' | 'positive'
export type PdacPillTone = 'clear' | 'warn' | 'pos'

export interface PdacState {
  location: string
  size: string
  mpd: string
  cbd: string
  organInvasion: string
  pillTone?: {
    mpd?: PdacPillTone
    cbd?: PdacPillTone
    organInvasion?: PdacPillTone
  }
  morph: string
  vessels: {
    ca?: PdacVesselEntry
    cha?: PdacVesselEntry
    sma?: PdacVesselEntry
    aorta?: PdacVesselEntry
    mpv?: PdacVesselEntry
    smv?: PdacVesselEntry
    ivc?: PdacVesselEntry
    variant?: PdacVesselEntry
  }
  metastasis: {
    regionalLn?: string
    distantLn?: string
    hematogenous?: string
    peritoneal?: string
  }
  metastasisTone?: {
    regionalLn?: PdacMetaTone
    distantLn?: PdacMetaTone
    hematogenous?: PdacMetaTone
    peritoneal?: PdacMetaTone
  }
  resectability: {
    vascular?: string
    metastasis?: string
    overall?: string
    reason?: string
  }
  plan: string
  etc: string
}

export function createEmptyPdacState(): PdacState {
  return {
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
}

export interface SlotItem {
  id: string
  trend: ItemTrend
  text: string
  metric?: string
}

export interface RecentTurn {
  turn: number
  actions: string[]
}

export interface MdtBoardState {
  turn: number
  presetId: PresetId | null
  patientId?: string
  patientDemographics?: string
  caseId: string
  hx: string
  treatments: string[]
  modalities: string[]
  slots: Record<string, SlotItem[]>
  pdac?: PdacState
  ehd?: EhdState
  knee?: KneeState
  pituitary?: PituitaryState
  shoulder?: ShoulderState
  recentTurns: RecentTurn[]
  clarification: string
}

export function createEmptyBoard(presetId: PresetId | null = null, caseId = ''): MdtBoardState {
  return {
    turn: 0,
    presetId,
    caseId,
    hx: '',
    treatments: [],
    modalities: [],
    slots: {},
    ...(presetId === 'pdac' ? { pdac: createEmptyPdacState() } : {}),
    ...(presetId === 'ehd' ? { ehd: createEmptyEhdState() } : {}),
    ...(presetId === 'knee' ? { knee: createEmptyKneeState() } : {}),
    ...(presetId === 'pituitary' ? { pituitary: createEmptyPituitaryState() } : {}),
    ...(presetId === 'shoulder' ? { shoulder: createEmptyShoulderState() } : {}),
    recentTurns: [],
    clarification: ''
  }
}

export interface SlideSummary {
  slideNumber: number
  caseId: string
  presetId: PresetId | null
  hx: string
  treatments: string[]
  modalities: string[]
  highlights: string[]
}

export interface NavigateAction {
  direction?: 'prev' | 'next' | 'new'
  slideNumber?: number
  caseId?: string
}

export interface CanvasUpdateRequest {
  canvas: MdtBoardState
  deckSummary?: SlideSummary[]
  advisorContext?: { role: string; text: string; pinText?: string }[]
  audioBase64?: string
  mimeType?: string
  textInput?: string
  model?: string
  thinkingLevel?: string
}

export interface CanvasUpdateResponse {
  canvas: MdtBoardState
  changedIds: string[]
  incomplete?: boolean
  heldTranscript?: string
  nextCase?: boolean
  navigate?: NavigateAction | null
  showOverview?: boolean
  advisorQuery?: string
  toolCalls?: { name: string; args?: Record<string, unknown> }[]
  summary: string
  model: string
  elapsedMs?: number
}

export interface AdvisorSource {
  title: string
  uri: string
}

export interface AdvisorMessage {
  id: string
  role: 'user' | 'advisor' | 'clarification'
  text: string
  pinText?: string
  sources?: AdvisorSource[]
  elapsedMs?: number
  loading?: boolean
}
