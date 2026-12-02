import type { MdtBoardState, PresetId } from './types'

export const MOCK_CASES: Record<PresetId, MdtBoardState> = {
  colorectal: {
    turn: 6,
    presetId: 'colorectal',
    caseId: 'Case 1',
    hx: '64M · Mid-rectal cancer, post-nCCRT & LAR',
    treatments: ['nCCRT', 'LAR (2025.06)', 'FOLFIRI ×6'],
    modalities: ['CT', 'Liver MRI', 'PET-CT'],
    slots: {
      treatment: [
        { id: 'tx-1', trend: 'neutral', text: 'nCCRT → LAR (ypT3N1b, CRM clear)' },
        { id: 'tx-2', trend: 'neutral', text: 'FOLFIRI + cetuximab ×6 (partial response)' }
      ],
      primary: [{ id: 'pri-1', trend: 'clear', text: 'Anastomosis site clean, no local recurrence' }],
      nodes: [
        { id: 'ln-1', trend: 'down', text: 'Left internal iliac LN decreased', metric: '14→8 mm' },
        { id: 'ln-2', trend: 'clear', text: 'No para-aortic or retroperitoneal LAP' }
      ],
      liver: [
        { id: 'liv-1', trend: 'down', text: 'S6/7 solitary met shrinking, peripheral rim', metric: '3.4→2.1 cm' },
        { id: 'liv-2', trend: 'new', text: 'New tiny S4a subcapsular DWI-bright focus', metric: '6 mm' }
      ],
      lung: [
        { id: 'lng-1', trend: 'stable', text: 'RLL 4 mm micronodule unchanged ×12m', metric: '4 mm' },
        { id: 'lng-2', trend: 'clear', text: 'No peritoneal seeding or ascites' }
      ],
      impression: [
        { id: 'imp-1', trend: 'neutral', text: 'Oligometastatic liver-only disease; resectable S6/7 + wedge/RFA S4a' },
        { id: 'imp-2', trend: 'question', text: 'Confirm S4a focus on intraoperative US' }
      ]
    },
    recentTurns: [],
    clarification: ''
  },
  liver: {
    turn: 5,
    presetId: 'liver',
    caseId: 'Case 2',
    hx: '59M · HBV cirrhosis (Child-Pugh A), multifocal HCC',
    treatments: ['cTACE S8 (2025.11)', 'RFA S5'],
    modalities: ['EOB-MRI', 'Dynamic CT'],
    slots: {
      treatment: [
        { id: 'tx-1', trend: 'neutral', text: 'cTACE to S8 index tumor (incomplete lipiodol)' },
        { id: 'tx-2', trend: 'clear', text: 'S5 RFA zone — no viable recurrence' }
      ],
      index: [
        { id: 'idx-1', trend: 'up', text: 'S8 dome marginal APHE + washout (viable)', metric: '2.6 cm' },
        { id: 'idx-2', trend: 'neutral', text: 'Capsule appearance + HBP hypointense', metric: 'LR-5' }
      ],
      vascular: [
        { id: 'vas-1', trend: 'clear', text: 'Main & branch portal veins patent (no PVTT)' },
        { id: 'vas-2', trend: 'neutral', text: 'A8 feeder + right inferior phrenic collateral' }
      ],
      intrahepatic: [
        { id: 'int-1', trend: 'new', text: 'New S4b satellite nodule with arterial blush', metric: '1.1 cm' },
        { id: 'int-2', trend: 'stable', text: 'Cirrhosis, mild splenomegaly, no ascites' }
      ],
      extrahepatic: [
        { id: 'ext-1', trend: 'up', text: 'AFP rising (prior 42)', metric: 'AFP 128' },
        { id: 'ext-2', trend: 'clear', text: 'No distant metastasis or suspicious LNs' }
      ],
      impression: [
        { id: 'imp-1', trend: 'neutral', text: 'Viable S8 HCC + new S4b satellite', metric: 'BCLC B' },
        { id: 'imp-2', trend: 'neutral', text: 'Candidate for selective TARE (S8) + RFA (S4b)' }
      ]
    },
    recentTurns: [],
    clarification: ''
  },
  pdac: {
    turn: 6,
    presetId: 'pdac',
    caseId: 'Case 3',
    hx: '67F · Pancreatic head mass, painless jaundice',
    treatments: ['mFOLFIRINOX ×4'],
    modalities: ['Pancreas CT', 'EOB-MRI'],
    slots: {},
    pdac: {
      location: 'Pancreatic head / uncinate',
      size: '3.1 cm',
      mpd: 'MPD + (7 mm)',
      cbd: 'CBD + (stent)',
      organInvasion: 'Duodenal abutment',
      pillTone: { mpd: 'pos', cbd: 'pos', organInvasion: 'warn' },
      morph: 'Hypoattenuating infiltrative mass with upstream parenchymal atrophy',
      vessels: {
        ca: { status: 'No contact', tag: 'R' },
        cha: { status: 'No contact', tag: 'R' },
        sma: { status: 'Abutment 120° (R lateral)', tag: 'BR' },
        mpv: { status: 'Patent, no contact', tag: 'R' },
        smv: { status: 'Contact 160°, focal narrowing', tag: 'BR' },
        variant: { status: 'Replaced RHA from SMA (clear)', tag: 'R' }
      },
      metastasis: {
        regionalLn: '1.1 cm peripancreatic',
        distantLn: 'Negative',
        hematogenous: 'Negative',
        peritoneal: 'Scanty pelvic ascites (reactive)'
      },
      metastasisTone: {
        regionalLn: 'indeterminate',
        distantLn: 'benign',
        hematogenous: 'benign',
        peritoneal: 'benign'
      },
      resectability: {
        vascular: 'Borderline',
        metastasis: 'Negative',
        overall: 'Borderline Resectable',
        reason: 'SMA 120° · SMV narrowing'
      },
      plan: 'Complete neoadjuvant mFOLFIRINOX (×4 more) → restaging CT for PPPD + SMV resection',
      etc: 'CA 19-9 385 → 142; incidental 1.2 cm left renal simple cyst'
    },
    recentTurns: [],
    clarification: ''
  },
  ehd: {
    turn: 6,
    presetId: 'ehd',
    caseId: 'Case 4',
    hx: '68M · Perihilar cholangiocarcinoma, painless jaundice',
    treatments: ['ENBD'],
    modalities: ['MDCT', 'MRI/MRCP'],
    slots: {},
    ehd: {
      location: 'Perihilar',
      bismuth: 'IIIb',
      morphology: 'Periductal-infiltrating (2.4 cm)',
      intervention: 'ENBD · eval OK',
      imageQuality: '',
      pillTone: { intervention: 'clear' },
      biliaryVariant: 'rpd_to_lhd',
      biliaryVariantNote: 'RPD → LHD',
      ductNote: 'Involves proximal RAD and RPD–LHD confluence; spares L 2° confluence',
      ducts: {
        r2: { fill: 30, tone: 'inv' },
        rpd: { fill: 80, tone: 'inv' },
        rpdConf: { fill: 100, tone: 'inv' },
        primary: { fill: 100, tone: 'inv' },
        lhd: { fill: 85, tone: 'inv' },
        l2: { fill: 0, tone: 'inv' },
        chd: { fill: 100, tone: 'inv' },
        supraCbd: { fill: 0, tone: 'inv' },
        intraCbd: { fill: 0, tone: 'inv' }
      },
      vessels: {
        rha: { status: 'Replaced from SMA, clear', tag: 'Clear' },
        lha: { status: 'Encased >180°', tag: 'Inv' },
        pha: { status: 'No contact', tag: 'Clear' },
        cha: { status: 'No contact', tag: 'Clear' },
        rpv: { status: 'Patent', tag: 'Clear' },
        lpv: { status: 'Abutment ≤50%', tag: 'Abut' },
        mpv: { status: 'Patent', tag: 'Clear' },
        smv: { status: 'Patent', tag: 'Clear' }
      },
      arteryVariant: 'Replaced RHA from SMA',
      pvVariant: '',
      metastasis: {
        regionalLn: '1.2 cm portocaval, round',
        liver: 'Absent',
        peritoneal: 'Absent',
        distant: 'Absent'
      },
      metastasisTone: {
        regionalLn: 'positive',
        liver: 'benign',
        peritoneal: 'benign',
        distant: 'benign'
      },
      frl: 'L mild atrophy; R adequate',
      frlTone: 'clear',
      resectability: 'Resectable — Left hemihepatectomy + S1 with RPD bilioenteric reconstruction',
      resectabilityTone: 'warn',
      plan: '',
      etc: 'Bilirubin 4.2→1.8; CA 19-9 412'
    },
    recentTurns: [],
    clarification: ''
  },
  knee: {
    turn: 5,
    presetId: 'knee',
    caseId: 'Case 5',
    hx: '32M · Right knee acute twisting injury (soccer), locking & instability',
    treatments: ['Knee immobilizer', 'Ortho pre-op'],
    modalities: ['Right Knee MRI (3T)'],
    slots: {},
    knee: {
      ligaments: {
        acl: { status: 'Full-thickness proximal tear, fiber discontinuity', tag: 'Tear', tone: 'pos' },
        pcl: { status: 'Continuous, normal low signal', tag: 'Intact', tone: 'ok' },
        mcl: { status: 'Grade 2 sprain (proximal superficial fibers)', tag: 'G2', tone: 'warn' },
        lclPlc: { status: 'LCL, popliteus & PLC intact', tag: 'Intact', tone: 'ok' }
      },
      menisci: {
        medial: { status: 'Bucket-handle tear (flipped fragment, double PCL)', tag: 'Tear', tone: 'pos' },
        lateral: { status: 'Normal morphology & signal', tag: 'Intact', tone: 'ok' },
        extensor: { status: 'Quadriceps & patellar tendons intact', tag: 'Intact', tone: 'ok' },
        effusion: { status: 'Moderate hemarthrosis, no loose body', tag: 'Mod', tone: 'warn' }
      },
      compartments: {
        medial: { status: 'Preserved articular cartilage', tag: 'Clear', tone: 'ok' },
        lateral: { status: '6 mm full-thickness chondral fissure (LFC)', tag: 'Focal', tone: 'warn' },
        patellofemoral: { status: 'Preserved cartilage, normal tracking', tag: 'Clear', tone: 'ok' },
        bone: { status: 'Pivot-shift BME (LFC & PL tibial plateau)', tag: 'BME', tone: 'warn' }
      },
      plan: 'Arthroscopic ACL reconstruction + medial meniscal repair; brace Grade 2 MCL',
      etc: 'No displaced osteochondral fracture; small Baker cyst'
    },
    recentTurns: [],
    clarification: ''
  },
  pituitary: {
    turn: 6,
    presetId: 'pituitary',
    caseId: 'Case 6',
    hx: '51M · Pituitary macroadenoma, bitemporal hemianopsia',
    treatments: ['Endocrine work-up', 'Pituitary MDT'],
    modalities: ['Sella MRI (3T)'],
    slots: {},
    pituitary: {
      hormoneFunction: 'NF (suspected)',
      prolactinNgMl: 68,
      prolactinDisplay: '68 ng/mL (1,442 mIU/L)',
      prlCheckOverride: '',
      sizeText: '32 × 24 × 28 mm',
      maxDiameterMm: 32,
      opticChiasm: 'Compression (superior displacement)',
      suprasellar: 'Dumbbell-shaped',
      infrasellar: 'Sphenoid sinus invasion',
      intervalGrowth: '+3.5 mm vs. 2025 MRI',
      growthMm: 3.5,
      knospRt: '3A',
      knospLt: '1',
      apoplexy: 'No',
      hydrocephalus: 'No',
      plan: 'Order 1:100 diluted PRL to R/O hook effect; if NF confirmed, endoscopic TSA resection',
      etc: 'Normal pituitary gland displaced leftward'
    },
    recentTurns: [],
    clarification: ''
  },
  shoulder: {
    turn: 6,
    presetId: 'shoulder',
    caseId: 'Case 7',
    hx: '62M · Right shoulder chronic pain & abduction weakness',
    treatments: ['PT failed ×6m', 'Ortho pre-op'],
    modalities: ['Right Shoulder MRI (3T)'],
    slots: {},
    shoulder: {
      tendons: {
        sspIsp: {
          status: 'Full-thickness tear (SSP + anterior ISP)',
          grade: 'full',
          size: '26 × 22 mm (AP × ML)',
          retraction: '24 mm from footprint',
          delamination: 'Yes'
        },
        ssc: {
          status: 'Partial tear (<50%, upper articular-sided)',
          grade: 'partial'
        },
        tm: {
          status: 'Intact',
          grade: 'intact'
        }
      },
      goutallier: { ssp: 2, isp: 1, ssc: 1, tm: 0 },
      tangentSign: 'Mild atrophy (even with line)',
      biceps: 'Tendinopathy + medial subluxation',
      associated: {
        labrum: 'Superior labral fraying (degenerative)',
        bursaJoint: 'Moderate SASD bursitis, mild effusion',
        boneCartilage: 'Greater tuberosity cystic change; GH cartilage preserved',
        acAcromion: 'Moderate AC arthrosis + subacromial spur'
      },
      plan: 'Arthroscopic double-row SSP/ISP repair + biceps tenodesis + subacromial decompression',
      etc: 'No os acromiale or paralabral cyst'
    },
    recentTurns: [],
    clarification: ''
  },
  general: {
    turn: 5,
    presetId: 'general',
    caseId: 'Case 5',
    hx: '32M · Right knee acute twisting injury (soccer), locking & instability',
    treatments: ['Knee immobilizer', 'Ortho pre-op conference'],
    modalities: ['Right Knee MRI (3T)'],
    slots: {
      primary: [
        { id: 'pri-1', trend: 'new', text: 'Complete full-thickness proximal ACL tear with fiber discontinuity' },
        { id: 'pri-2', trend: 'new', text: 'Medial meniscus bucket-handle tear (double PCL sign in notch)' },
        { id: 'pri-3', trend: 'neutral', text: 'Pivot-shift bone contusions (LFC & posterolateral tibial plateau)' }
      ],
      nodes: [
        { id: 'nod-1', trend: 'up', text: 'Grade 2 MCL sprain — proximal superficial fiber edema & laxity' },
        { id: 'nod-2', trend: 'neutral', text: 'Focal chondral fissure, weight-bearing LFC', metric: '6 mm' }
      ],
      secondary: [
        { id: 'sec-1', trend: 'clear', text: 'PCL, LCL, and posterolateral corner (PLC) intact' },
        { id: 'sec-2', trend: 'clear', text: 'Lateral meniscus & extensor mechanism (quad / patellar tendons) intact' },
        { id: 'sec-3', trend: 'clear', text: 'No displaced fracture; moderate hemarthrosis' }
      ],
      impression: [
        { id: 'imp-1', trend: 'neutral', text: 'Acute complete ACL tear + displaced medial bucket-handle tear + Grade 2 MCL sprain' },
        { id: 'imp-2', trend: 'neutral', text: 'Arthroscopic ACL reconstruction + medial meniscal repair (non-op MCL bracing)' }
      ]
    },
    recentTurns: [],
    clarification: ''
  }
}
