// Shared MDT Whiteboard presets (used by both React UI and server/canvasEngine.mjs).

export const MDT_PRESETS = {
  colorectal: {
    id: 'colorectal',
    label: 'Colorectal MDT',
    headerHint: 'Case number/ID and primary diagnosis/site (rectal/sigmoid/colon/anal cancer). Put detailed surgery/CCRT/chemo history into the dedicated `treatment` slot.',
    slots: [
      {
        id: 'treatment',
        title: 'Treatment History',
        tone: 'violet',
        guidance: 'Chronological prior surgery (LAR/uLAR/Hartmann/hemicolectomy/metastasectomy/polypectomy), CCRT, and chemotherapy regimens/status.'
      },
      {
        id: 'primary',
        title: 'Primary / Anastomosis',
        tone: 'rose',
        guidance: 'Primary tumor size/trend, T-stage/EMVI/sphincter if mentioned, anastomosis recurrence, perforation/abscess.'
      },
      {
        id: 'nodes',
        title: 'Lymph Nodes',
        tone: 'amber',
        guidance: 'Mesorectal, pelvic sidewall, iliac, retroperitoneal (16a/16b), inguinal, or mediastinal LN trends and PET uptake.'
      },
      {
        id: 'liver',
        title: 'Liver',
        tone: 'emerald',
        guidance: 'Liver metastasis count/size change, new lesions, MRI/DWI correlation, or benign cysts / no liver met.'
      },
      {
        id: 'lung',
        title: 'Lung / Distant / Other',
        tone: 'sky',
        guidance: 'Pulmonary nodules (growth/PET/clear), peritoneal seeding, omental cake, ascites, bone/adnexal metastasis, or notable incidental findings.'
      },
      {
        id: 'impression',
        title: 'Impression / Next',
        tone: 'neutral',
        guidance: 'Overall judgment, differential (e.g., fibromatosis vs recurrence, sarcoidosis vs met), or recommended workup (MRI, f/u).'
      }
    ]
  },
  liver: {
    id: 'liver',
    label: 'Liver MDT',
    headerHint: 'Case number/ID, underlying liver disease (HBV/HCV/cirrhosis) & primary diagnosis (HCC/ICC). Put detailed treatment history into the dedicated `treatment` slot.',
    slots: [
      {
        id: 'treatment',
        title: 'Treatment History',
        tone: 'violet',
        guidance: 'Chronological prior treatments: resection/hepatectomy, TACE, RFA, RT, TARE, systemic therapy, and recent procedure outcomes.'
      },
      {
        id: 'index',
        title: 'Index Tumor',
        tone: 'rose',
        guidance: 'Primary mass segment, size + prior delta, APHE/washout/capsule/HBP, viable tumor post-TACE/RFA, LI-RADS if mentioned.'
      },
      {
        id: 'vascular',
        title: 'Vascular / Biliary',
        tone: 'amber',
        guidance: 'Portal vein or hepatic vein tumor thrombus (PVTT/HVTT), feeding vessels, bile duct invasion, or patent vessels.'
      },
      {
        id: 'intrahepatic',
        title: 'Satellites / Background',
        tone: 'emerald',
        guidance: 'Satellite or multifocal intrahepatic nodules, background cirrhosis, portal HTN (collaterals, splenomegaly), ascites, or benign cysts.'
      },
      {
        id: 'extrahepatic',
        title: 'Extrahepatic / Labs',
        tone: 'sky',
        guidance: 'Regional/distant lymph nodes, lung, adrenal, bone, AND key labs (AFP, PIVKA-II, HBV/HCV, Child-Pugh).'
      },
      {
        id: 'impression',
        title: 'Impression / Plan',
        tone: 'neutral',
        guidance: 'Key clinical takeaway, DDx, resectability, TARE vs TACE vs systemic therapy, or follow-up plan.'
      }
    ]
  },
  pdac: {
    id: 'pdac',
    label: 'PDAC MDT',
    headerHint: 'Case number/ID, clinical context (pancreatic mass / PDAC), neoadjuvant chemo/RT if any, modalities.',
    slots: []
  },
  ehd: {
    id: 'ehd',
    label: 'Bile Duct MDT',
    headerHint: 'Case number/ID, clinical context (perihilar / Klatskin / distal bile duct cancer / cholangiocarcinoma), prior drainage/chemo, modalities.',
    slots: []
  },
  knee: {
    id: 'knee',
    label: 'Knee MRI',
    headerHint: 'Case number/ID, clinical context (mechanism of injury, side, symptoms), modalities.',
    slots: []
  },
  pituitary: {
    id: 'pituitary',
    label: 'Pituitary MRI',
    headerHint: 'Case number/ID, clinical context (pituitary adenoma / sellar mass, visual symptoms, endocrine workup), modalities.',
    slots: []
  },
  shoulder: {
    id: 'shoulder',
    label: 'Shoulder MRI',
    headerHint: 'Case number/ID, clinical context (rotator cuff tear, shoulder pain/weakness, side, trauma), modalities.',
    slots: []
  },
  general: {
    id: 'general',
    label: 'General MDT',
    headerHint: 'Case number/ID if spoken, patient demographics, primary diagnosis or indication, prior surgery or therapy.',
    slots: [
      {
        id: 'primary',
        title: 'Primary Findings',
        tone: 'rose',
        guidance: 'Primary pathology, key active findings, injuries, or urgent abnormalities.'
      },
      {
        id: 'nodes',
        title: 'Associated / Secondary',
        tone: 'amber',
        guidance: 'Associated injuries, secondary involvement, lymphadenopathy, or local/vascular extension.'
      },
      {
        id: 'secondary',
        title: 'Pertinent Negatives / Other',
        tone: 'sky',
        guidance: 'Intact structures, stable/benign findings, and pertinent negatives.'
      },
      {
        id: 'impression',
        title: 'Impression / Plan',
        tone: 'neutral',
        guidance: 'Key takeaway, differential diagnosis, management plan, or open clinical questions.'
      }
    ]
  }
}

export const PRESET_LIST = Object.values(MDT_PRESETS)

export const ALL_SLOT_IDS = Array.from(
  new Set(PRESET_LIST.flatMap(p => p.slots.map(s => s.id)))
)

export function getPreset(id) {
  return id && MDT_PRESETS[id] ? MDT_PRESETS[id] : null
}
