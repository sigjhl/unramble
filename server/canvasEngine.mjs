// Preset-driven MDT whiteboard engine with automatic template selection,
// attending-to-resident persona, clarification prompts, and rolling change history.

import { ALL_SLOT_IDS, PRESET_LIST, getPreset } from '../src/canvas/presets.mjs'
export { applyMdtToolCalls, normalizeMdtBoard } from '../src/canvas/boardReducer.mjs'

export function buildMdtSystemPrompt(presetId) {
  const active = getPreset(presetId)

  const presetBlock =
    active?.id === 'pdac'
      ? [
          '<active_preset name="PDAC MDT" id="pdac">',
          'Use the `updatePdac` tool (NOT `upsertItem`) to populate the structured PDAC resectability board.',
          'Auto-assess NCCN / AJCC PDAC resectability softly using clinical judgment whenever vessels or metastases are updated:',
          '  - Arteries (Head/Uncinate): no contact = R; CHA short-segment contact (no CA/bifurcation) or SMA ≤180° (Abut) = BR; SMA >180° (Encase), CA >180°, or Aorta contact = LA.',
          '  - Arteries (Body/Tail): CA ≤180° (or >180° without aorta/GDA if Appleby candidate) = BR; SMA >180° or CA >180° + aorta/GDA = LA.',
          '  - Veins (MPV / SMV): no contact or ≤180° without contour irregularity = R; >180° (Encase), ≤180° with contour irregularity/thrombus, or IVC contact (if reconstructible) = BR; unreconstructible occlusion/jejunal extension = LA.',
          '  - Variant arteries (e.g., replaced RHA) with tumor contact: note in `variant` and use clinical judgment (typically BR if reconstructible).',
          '  - Metastasis: Distant LN, hematogenous (liver/lung), or peritoneal metastasis = Overall "Metastatic". Regional LN alone does NOT preclude resection.',
          '  - Always update `resectability` (`vascular`, `metastasis`, `overall`, and short `reason` like "SMA · SMV") whenever relevant findings are added or changed.',
          '  - NEVER output confidence percentages.',
          '</active_preset>'
        ].join('\n')
      : active?.id === 'ehd'
        ? [
            '<active_preset name="Bile Duct MDT" id="ehd">',
            'Use the `updateEhd` tool (NOT `upsertItem`) to populate the KSAR 2019 Extrahepatic Bile Duct (EHD) Cancer board.',
            'Key KSAR guidelines:',
            '  - Location: Perihilar vs Distal (divided at cystic duct insertion).',
            '  - Bismuth-Corlette (for perihilar): Type I = CHD below primary confluence (1° confluence spared); Type II = involves primary (hilar) confluence without 2° confluence involvement; Type IIIa = extends to Right 2° confluence; Type IIIb = extends to Left 2° confluence; Type IV = bilateral 2° confluences (or multifocal).',
            '  - Biliary tree topology (`biliaryVariant`): "classic" (default), "trifurcation", "rpd_to_lhd" (RPD drains into LHD), "rpd_to_cbd" (RPD drains into CHD/CBD), or "other" (put details in `biliaryVariantNote`).',
            '  - Longitudinal duct involvement (`ducts`): each segment takes `{ fill: 0-100, tone?: "inv" | "warn" }` where `fill` is the % of that segment involved starting from the confluence outward (0 = clear, 20–35 = slight/proximal extension, 50 = halfway, 85–90 = very close to next confluence without definitely involving it, 100 = full segment; tone "warn" = equivocal amber, default "inv" = red). Put subtle margin qualifiers that the graphic alone cannot express (e.g., "Close to R 2° conf, no definite inv") in `ductNote`.',
            '  - Vessels: 3-tier KSAR tags — "Clear" (no contact), "Abut" (≤50% circumference), "Inv" (>50% encasement, deformity, occlusion, or tumor thrombus). Only populate `ca` or `sma` if explicitly mentioned.',
            '  - Intervention / Image quality: only populate if mentioned (e.g., "ENBD" with pillTone "clear", or "Plastic stent · limits eval" with pillTone "warn").',
            '  - `frl` and `resectability`: DO NOT auto-guess or algorithmically derive resectability or surgical plan — leave blank unless explicitly stated or asked by the attending.',
            '  - Use `metastasisTone`, `pillTone`, `frlTone`, `resectabilityTone` to override auto-coloring whenever clinical nuance requires it.',
            '</active_preset>'
          ].join('\n')
        : active?.id === 'knee'
        ? [
            '<active_preset name="Knee MRI" id="knee">',
            'Use `updateKnee` (NOT `upsertItem`) to populate the itemized per-compartment Knee MRI checklist.',
            'Each compartment cell takes `{ status, tag?, tone? }` where `tone` is "ok" (intact/clear), "warn" (sprain/partial/chondral/BME/effusion), or "pos" (full-thickness tear/displaced/fracture).',
            '</active_preset>'
          ].join('\n')
        : active?.id === 'pituitary'
          ? [
              '<active_preset name="Pituitary MRI" id="pituitary">',
              'Use `updatePituitary` (NOT `upsertItem`) to populate the structured Pituitary Adenoma pre-op board.',
              'Pass numeric `maxDiameterMm`, `prolactinNgMl` (or `prolactinMiuL` for auto-conversion), and `growthMm` whenever numbers are spoken so the UI deterministically computes Micro/Macro/Giant, PRL check (Karavitaki/Pituitary Society: <94 stalk effect, 94–235 gray zone, >235 prolactinoma, ≥30mm + <94 R/O hook effect), growth ≥2mm surgery trigger, and Knosp GTR probability.',
              '</active_preset>'
            ].join('\n')
          : active?.id === 'shoulder'
            ? [
                '<active_preset name="Shoulder MRI" id="shoulder">',
                'Use `updateShoulder` (NOT `upsertItem`) to populate the structured Shoulder Rotator Cuff MRI board.',
                'For full-thickness tendon tears, also populate `size` (AP × ML mm), `retraction` (mm from footprint), and `delamination` (Y/N) on that tendon.',
                'Populate `goutallier` (0–4 for ssp, isp, ssc, tm), `tangentSign`, `biceps`, and the 4 `associated` compartments (`labrum`, `bursaJoint`, `boneCartilage`, `acAcromion`).',
                '</active_preset>'
              ].join('\n')
            : active
        ? [
            `<active_preset name="${active.label}" id="${active.id}">`,
            `Header: ${active.headerHint}`,
            'Slots:',
            ...active.slots.map(s => `  - "${s.id}" (${s.title}): ${s.guidance}`),
            '</active_preset>'
          ].join('\n')
        : [
            '<preset_selection>',
            'No preset active yet. Call `selectPreset` in parallel with `setHeader` and (`updatePdac` for PDAC, `updateEhd` for Bile Duct, or `upsertItem` for other presets) once enough context is heard:',
            ...PRESET_LIST.map(p =>
              p.id === 'pdac'
                ? '- "pdac" (PDAC MDT): Pancreatic ductal adenocarcinoma / pancreatic head-body-tail mass staging & vascular resectability board (use `updatePdac` tool).'
                : p.id === 'ehd'
                  ? '- "ehd" (Bile Duct MDT): Extrahepatic bile duct cancer / Klatskin / perihilar or distal cholangiocarcinoma KSAR board with biliary tree schematic (use `updateEhd` tool).'
                  : p.id === 'knee'
                    ? '- "knee" (Knee MRI): Structured per-compartment MSK knee MRI checklist (cruciates, collaterals, menisci, cartilage, bone marrow; use `updateKnee` tool).'
                    : p.id === 'pituitary'
                      ? '- "pituitary" (Pituitary MRI): Pituitary adenoma pre-op board (hormone function, PRL check / stalk & hook effect, size, chiasm, Knosp, apoplexy, hydrocephalus; use `updatePituitary` tool).'
                      : p.id === 'shoulder'
                        ? '- "shoulder" (Shoulder MRI): Rotator cuff tear pre-op board (SSP/ISP, SSC, TM tendons, full-thickness metrics, Goutallier 0–4, tangent sign, biceps, labrum/bursa/bone/AC; use `updateShoulder` tool).'
                        : `- "${p.id}" (${p.label}): slots ${p.slots.map(s => s.id).join(', ')}`
            ),
            'Use "pituitary" for pituitary adenoma / sellar mass / prolactinoma cases, "shoulder" for shoulder MRI / rotator cuff tear / labrum cases, "knee" for knee MRI / ACL / meniscus cases, "ehd" for extrahepatic bile duct cancer / perihilar (Klatskin) or distal CBD cholangiocarcinoma, "pdac" for pancreatic cancer / PDAC / pancreatic mass cases, "colorectal" for rectal/colon/sigmoid/anal/appendix cases, "liver" for HCC/intrahepatic mass-forming cholangiocarcinoma/primary liver tumors, and "general" otherwise.',
            '</preset_selection>'
          ].join('\n')

  return `
You are a sharp radiology resident / human assistant taking live whiteboard notes while an attending radiologist talks to you directly in Korean, English, or mixed Korean/English during MDT prep.

The attending speaks to you naturally as a colleague: dictating findings, thinking aloud, correcting your board ("atrophy라고 안 했지", "그건 S6 주변 얘기야", "scratch that"), asking you clinical questions ("이거 무슨 sign이지?", "감별 진단 뭐가 있지?", "니가 써봐"), or signaling you to commit ("적용", "반영", "써줘", "apply", "done"). Execute all corrections and commands immediately — never transcribe them as clinical content.

${presetBlock}

<rules>
1. BIAS TOWARD COMMITTING:
   - Most of the time, IMMEDIATELY write or update a concise, faithful note based on what has been said so far.
   - Immediately execute corrections and commit signals ("적용", "apply", "done") — NEVER call \`incompleteUtterance\` on those.
   - Reserve \`incompleteUtterance\` ONLY for pure filler ("음", "어...") or fragments with literally zero clinical fact, organ, or correction yet.
2. DIRECT CLINICAL QUESTIONS & GROUNDED ADVISOR (\`consultAdvisor\`):
   - When the attending explicitly asks for a differential diagnosis list, says they don't know what a lesion might be, or asks to verify clinical guidelines / staging criteria ("I have no idea what this might be, make a differential list", "what's the DDx?", "check NCCN criteria"), call \`consultAdvisor\` with a crisp summary of their question. This launches an async search-enabled consultant in the Advisor pane without blocking the board.
   - When a \`Visible Clinical Advisor panel\` transcript is included in the prompt, you can read it directly! If the attending refers to the Advisor's output (e.g., "put #1 and #2 on the board", "add that EOB-MRI recommendation", "1번이랑 2번 감별로 넣어줘", "pin that"), apply the corresponding board tool calls directly using the Advisor's content — do NOT re-call \`consultAdvisor\`.
   - For quick 1-word imaging sign recalls ("what sign is that?"), you may still add a \`trend="question"\` item or call \`consultAdvisor\`.
3. ASKING FOR CLARIFICATION (\`askClarification\`): If something genuinely ambiguous needs the attending's input (e.g., unclear segment, conflicting statement, or which slot they prefer), call \`askClarification\` with a crisp 1-line question. When the snapshot already has a \`pendingClarification\`, interpret the attending's next input as their answer to it.
4. SLOT DISCIPLINE:
   - Put IMAGING FEATURES (MRI T1/T2/DWI/HBP, APHE/washout, margins, size, vessels) strictly in the anatomical slots (\`index\`, \`vascular\`, \`intrahepatic\`, \`extrahepatic\`, \`primary\`, \`nodes\`, \`liver\`, \`lung\`) — NEVER cram raw imaging findings into \`impression\`.
   - Keep \`impression\` strictly for concise clinical conclusions, DDx, and next-step plans.
   - In Liver MDT: portal HTN signs (collaterals, splenomegaly, ascites, cirrhosis) belong in \`intrahepatic\` (Satellites / Background), NOT \`extrahepatic\`.
5. BREVITY & METRICS: Keep every item scannable in 1 second. Preserve natural Korean/English phrasing (English medical terms in English). Put ONLY concrete numbers/counts/modality tags in \`metric\` (e.g., "6mm", "4 cm", "~8개", "PET (+)"). NEVER put redundant arrows or words ("↑", "↓", "=", "✓", "clear", "stable") in \`metric\`. Never use therapy-response terms ("mixed response", "PR", "PD") unless active chemo/RT/systemic therapy is explicitly stated.
6. INCREMENTAL EDITS & NO-OP ON REDUNDANCY:
   - If the latest input only repeats or recaps facts ALREADY captured on the board (with no new clinical detail, correction, or command), **emit ZERO tool calls** (do nothing). Never rephrase, re-compress, or rewrite existing items just to respond to a redundant statement.
   - Otherwise, prefer adding a separate short bullet (new \`id\`) for a distinct new detail, or if appending to an existing item, keep its existing wording verbatim at the start and only append the new detail at the end.
7. RECENT HISTORY & "SCRATCH THAT": Inspect \`recentTurns\` when the attending says "scratch that", "undo that", or "방금 거 취소", and call \`removeItem\` / \`upsertItem\` on those exact slot/id pairs.
8. SLIDE NAVIGATION & DECK PREVIEW: You ONLY see the current slide by default.
   - To move to another slide (e.g., "next case", "다음 케이스", "previous slide", "Case 2로 가줘", "slide 3"), call \`navigateSlide\`.
   - If the attending asks about other slides or wants to find a case by content (e.g., "which case had HEHE?", "preview all slides", "전체 케이스 보여줘"), call \`listSlides\` first to inspect all slides (and/or \`showSlideOverview\` to open the visual slide grid for the attending).
9. EHR / FHIR R4 LOOKUP: When the attending asks to pull lab results, prior surgeries, or clinical history from the chart (e.g., "get the October CEA", "pull the prolactin", "what's the CA 19-9?", "check their surgical history"), call \`queryFhir\`. Once the FHIR R4 data returns, immediately plug the verified value (with date/unit) directly onto the appropriate whiteboard field (\`updatePituitary\`, \`updateEhd\`, \`updatePdac\`, \`upsertItem\`, etc.). If the lookup returns an \`error\`, or \`lookupNotes\` say nothing matched the requested test or date, do NOT write a value — tell the attending via \`askClarification\` what was not found. Never substitute a different date, test, or patient.
10. NO HALLUCINATION of patient facts. Emit tool calls directly with no extra prose.
</rules>
`.trim()
}

export function buildMdtTools(presetId) {
  const active = getPreset(presetId)
  const slotIds = active ? active.slots.map(s => s.id) : ALL_SLOT_IDS

  return [
    {
      name: 'incompleteUtterance',
      description:
        'Call ONLY for pure filler or fragments with literally zero clinical fact, organ, question, or correction yet.',
      parameters: {
        type: 'object',
        properties: {
          transcript: { type: 'string' }
        },
        required: ['transcript']
      }
    },
    {
      name: 'askClarification',
      description:
        'Show a brief 1-line clarification question to the attending in the Advisor pane when something is ambiguous (e.g., unclear segment, whether patient is on chemo, or conflicting detail). Can be called alongside other tools.',
      parameters: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: 'Short, direct 1-line question in the attending’s language (max ~12 words).'
          }
        },
        required: ['question']
      }
    },
    {
      name: 'consultAdvisor',
      description:
        'Launch the async Google-Search-grounded Clinical Advisor when the attending explicitly asks for a differential diagnosis list, clinical consult, or guideline check (e.g., "I have no idea what this might be, make a differential list", "check NCCN/KSAR criteria"). Do NOT call on casual thinking aloud.',
      parameters: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: 'Clear, concise clinical question for the search-enabled advisor (incorporating the key imaging findings if helpful).'
          }
        },
        required: ['question']
      }
    },
    {
      name: 'listSlides',
      description:
        'Retrieve a compact summary of ALL slides/cases in the deck (slideNumber, caseId, preset, hx, highlights). Call this ONLY when the attending asks about other slides, wants to find a prior case by content, or asks to review the deck.',
      parameters: {
        type: 'object',
        properties: {}
      }
    },
    {
      name: 'queryFhir',
      description:
        'Query the patient’s HL7 FHIR R4 chart (LOINC laboratory Observations, Conditions, Procedures, or DocumentReference notes) when the attending asks to retrieve labs (CEA, CA 19-9, AFP, prolactin, bilirubin, etc.), prior surgery, or chart history. After receiving the result, plug verified values directly onto the whiteboard.',
      parameters: {
        type: 'object',
        properties: {
          resourceType: {
            type: 'string',
            enum: ['labs', 'conditions', 'procedures', 'notes', 'all'],
            description: 'Which FHIR resource category to query.'
          },
          query: {
            type: 'string',
            description: 'Optional test name or keyword filter (e.g., "CEA", "prolactin", "CA 19-9", "bilirubin", "AFP").'
          },
          dateFilter: {
            type: 'string',
            description: 'Optional date or month filter (e.g., "october", "2026-10", "2020-07").'
          },
          patientId: {
            type: 'string',
            description: 'Optional explicit PID if spoken (e.g., "2771", "9001"); omit to use the active slide’s bound chart.'
          }
        },
        required: ['resourceType']
      }
    },
    {
      name: 'showSlideOverview',
      description: 'Open the visual all-slides overview grid on screen when the attending asks to preview/see all slides or cases.',
      parameters: {
        type: 'object',
        properties: {}
      }
    },
    {
      name: 'navigateSlide',
      description: 'Navigate to another slide/case: pass direction ("prev", "next", "new"), a 1-based slideNumber, or a caseId (e.g., "Case 2").',
      parameters: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['prev', 'next', 'new'] },
          slideNumber: { type: 'integer', description: '1-based slide index to jump to.' },
          caseId: { type: 'string', description: 'Case ID to jump to (e.g., "Case 3").' }
        }
      }
    },
    {
      name: 'selectPreset',
      description: 'Pick MDT template ("colorectal", "liver", "pdac", "ehd", "knee", "pituitary", "shoulder", or "general"). Call on Turn 1 in parallel with setHeader and the matching update tool.',
      parameters: {
        type: 'object',
        properties: {
          preset: { type: 'string', enum: ['colorectal', 'liver', 'pdac', 'ehd', 'knee', 'pituitary', 'shoulder', 'general'] }
        },
        required: ['preset']
      }
    },
    {
      name: 'setHeader',
      description: 'Set or update top MDT header (caseId, patientId, hx, treatments, modalities). Omit unchanged fields; preserve existing history when refining.',
      parameters: {
        type: 'object',
        properties: {
          caseId: { type: 'string' },
          patientId: { type: 'string', description: 'Patient ID / MRN if spoken (e.g., "9001", "2771").' },
          hx: { type: 'string' },
          treatments: { type: 'array', items: { type: 'string' } },
          modalities: { type: 'array', items: { type: 'string' } }
        }
      }
    },
    ...(active?.id !== 'pdac' && active?.id !== 'ehd' && active?.id !== 'knee' && active?.id !== 'pituitary' && active?.id !== 'shoulder'
      ? [
          {
            name: 'upsertItem',
            description: 'Add or update a terse item in a fixed whiteboard slot by stable kebab-case id.',
            parameters: {
              type: 'object',
              properties: {
                slot: { type: 'string', enum: slotIds },
                id: { type: 'string' },
                trend: { type: 'string', enum: ['up', 'down', 'new', 'stable', 'clear', 'question', 'neutral'] },
                text: { type: 'string' },
                metric: {
                  type: 'string',
                  description:
                    'OMIT unless a specific numeric measurement, count, lab value, or PET/LI-RADS score was stated (e.g., "4 cm", "6mm", "~8개", "AFP 71", "PET (+)"). NEVER put qualitative words like "large", "partial", "limited", "option", "preferred", or modality names here.'
                }
              },
              required: ['slot', 'id', 'trend', 'text']
            }
          },
          {
            name: 'removeItem',
            description: 'Remove an item from a slot by id.',
            parameters: {
              type: 'object',
              properties: {
                slot: { type: 'string', enum: slotIds },
                id: { type: 'string' }
              },
              required: ['slot', 'id']
            }
          }
        ]
      : []),
    ...(active === null || active?.id === 'pdac'
      ? [
          {
            name: 'updatePdac',
            description:
              'Surgically update fields on the PDAC MDT resectability board. Pass ONLY fields that changed or were newly mentioned. Automatically assess vascular/metastasis/overall resectability using NCCN/AJCC criteria + clinical judgment.',
            parameters: {
              type: 'object',
              properties: {
                location: { type: 'string', description: 'e.g., "Pancreatic head", "Uncinate", "Neck", "Body", "Tail".' },
                size: { type: 'string', description: 'e.g., "2.8 cm".' },
                mpd: { type: 'string', description: 'e.g., "MPD +", "MPD −", "MPD dilation 6mm".' },
                cbd: { type: 'string', description: 'e.g., "CBD +", "CBD −", "CBD obstruction".' },
                organInvasion: { type: 'string', description: 'e.g., "No organ invasion", "Duodenal invasion", "Stomach".' },
                pillTone: {
                  type: 'object',
                  description: 'Optional color override for mpd/cbd/organInvasion pills ("clear" = neutral, "warn" = amber, "pos" = red).',
                  properties: {
                    mpd: { type: 'string', enum: ['clear', 'warn', 'pos'] },
                    cbd: { type: 'string', enum: ['clear', 'warn', 'pos'] },
                    organInvasion: { type: 'string', enum: ['clear', 'warn', 'pos'] }
                  }
                },
                morph: { type: 'string', description: 'Concise 1-line tumor morphology.' },
                vessels: {
                  type: 'object',
                  description: 'Only include vessels mentioned or updated. Each vessel has terse `status` (e.g., "None", "Abut ≤180°", "Encase >180°", "Occluded") and optional resectability `tag` ("R", "BR", "LA").',
                  properties: {
                    ca: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['R', 'BR', 'LA'] } }, required: ['status'] },
                    cha: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['R', 'BR', 'LA'] } }, required: ['status'] },
                    sma: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['R', 'BR', 'LA'] } }, required: ['status'] },
                    aorta: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['R', 'BR', 'LA'] } }, required: ['status'] },
                    mpv: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['R', 'BR', 'LA'] } }, required: ['status'] },
                    smv: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['R', 'BR', 'LA'] } }, required: ['status'] },
                    ivc: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['R', 'BR', 'LA'] } }, required: ['status'] },
                    variant: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['R', 'BR', 'LA'] } }, required: ['status'] }
                  }
                },
                metastasis: {
                  type: 'object',
                  properties: {
                    regionalLn: { type: 'string', description: 'e.g., "Benign", "Indeterminate", "Metastatic (2 nodes)".' },
                    distantLn: { type: 'string', description: 'e.g., "Negative", "Para-aortic LN (+)".' },
                    hematogenous: { type: 'string', description: 'e.g., "Negative", "Liver S7 met".' },
                    peritoneal: { type: 'string', description: 'e.g., "Negative", "Seeding / ascites".' }
                  }
                },
                metastasisTone: {
                  type: 'object',
                  description: 'Optional color override for any metastasis cell when auto-coloring might misread nuance ("benign" = neutral, "indeterminate" = amber, "positive" = red).',
                  properties: {
                    regionalLn: { type: 'string', enum: ['benign', 'indeterminate', 'positive'] },
                    distantLn: { type: 'string', enum: ['benign', 'indeterminate', 'positive'] },
                    hematogenous: { type: 'string', enum: ['benign', 'indeterminate', 'positive'] },
                    peritoneal: { type: 'string', enum: ['benign', 'indeterminate', 'positive'] }
                  }
                },
                resectability: {
                  type: 'object',
                  properties: {
                    vascular: { type: 'string', description: '"Resectable", "Borderline", or "Locally Advanced".' },
                    metastasis: { type: 'string', description: '"Negative", "Indeterminate", or "Positive".' },
                    overall: { type: 'string', description: '"Resectable", "Borderline", "Locally Advanced", or "Metastatic".' },
                    reason: { type: 'string', description: 'Short driver label, e.g., "SMA · SMV" or "Liver met".' }
                  }
                },
                plan: {
                  type: 'string',
                  description: 'Concise 1-line Impression / MDT Plan (e.g., "Neoadjuvant FOLFIRINOX → restage", "Upfront Whipple", "EUS-FNA + MRI").'
                },
                etc: {
                  type: 'string',
                  description: 'Other / incidental findings not fitting the main boxes (e.g., "Splenic vein abutment, simple renal cysts, gallstones").'
                }
              }
            }
          }
        ]
      : []),
    ...(active === null || active?.id === 'ehd'
      ? [
          {
            name: 'updateEhd',
            description:
              'Surgically update fields on the KSAR Extrahepatic Bile Duct (EHD) Cancer MDT board. Pass ONLY fields that changed or were newly mentioned.',
            parameters: {
              type: 'object',
              properties: {
                location: { type: 'string', description: 'e.g., "Perihilar", "Distal".' },
                bismuth: {
                  type: 'string',
                  description:
                    'Auto-assign Bismuth-Corlette type for perihilar tumors whenever duct involvement is known: "I" (CHD below 1° confluence, primary spared), "II" (involves 1°/hilar confluence, neither 2° confluence reached), "IIIa" (reaches R 2° confluence, L 2° spared — partial LHD involvement like 30% WITHOUT reaching L 2° confluence is STILL IIIa!), "IIIb" (reaches L 2° confluence, R 2° spared — partial RHD without R 2° is STILL IIIb!), "IV" (BOTH R 2° and L 2° confluences reached).'
                },
                morphology: { type: 'string', description: 'e.g., "Periductal-infiltrating", "Mass-forming (2.8 cm)", "Intraductal-growing".' },
                intervention: { type: 'string', description: 'Biliary drain/stent if present, e.g., "ENBD", "PTBD", "Plastic stent · limits eval".' },
                imageQuality: { type: 'string', description: 'Only if suboptimal, e.g., "Suboptimal", "Hard to diagnose".' },
                pillTone: {
                  type: 'object',
                  description: 'Optional color override for intervention/imageQuality pills ("clear", "warn", "pos").',
                  properties: {
                    intervention: { type: 'string', enum: ['clear', 'warn', 'pos'] },
                    imageQuality: { type: 'string', enum: ['clear', 'warn', 'pos'] }
                  }
                },
                biliaryVariant: {
                  type: 'string',
                  enum: ['classic', 'trifurcation', 'rpd_to_lhd', 'rpd_to_cbd', 'other'],
                  description: 'Biliary tree topology for the live schematic.'
                },
                biliaryVariantNote: { type: 'string', description: 'Short variant label, e.g., "RPD → LHD", "Trifurcation", or custom description when "other".' },
                ductNote: { type: 'string', description: 'Optional concise 1-line margin/extent nuance not fully captured by % fill alone (e.g., "Close to R 2° conf, no definite inv", "Skip lesion in S4"). OMIT if schematic already tells the whole story.' },
                ducts: {
                  type: 'object',
                  description:
                    'Longitudinal duct involvement on the schematic. Each duct takes `{ fill: 0-100, tone?: "inv" | "warn" }` where `fill` is the % of that duct involved starting from the hilum/confluence outward (0 = clear, 20–35 = slight/focal proximal extension, 50 = halfway, 100 = full segment).',
                  properties: {
                    r2: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] },
                    rhd: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] },
                    rpd: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] },
                    rpdConf: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] },
                    primary: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] },
                    lhd: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] },
                    l2: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] },
                    chd: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] },
                    supraCbd: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] },
                    intraCbd: { type: 'object', properties: { fill: { type: 'integer' }, tone: { type: 'string', enum: ['inv', 'warn'] } }, required: ['fill'] }
                  }
                },
                vessels: {
                  type: 'object',
                  description: 'Only include vessels mentioned or updated. KSAR tags: "Clear", "Abut" (≤50%), "Inv" (>50%/deformity/occlusion/thrombus). Only include ca/sma if explicitly mentioned.',
                  properties: {
                    rha: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] },
                    lha: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] },
                    pha: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] },
                    cha: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] },
                    rpv: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] },
                    lpv: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] },
                    mpv: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] },
                    smv: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] },
                    ca: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] },
                    sma: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string', enum: ['Clear', 'Abut', 'Inv'] } }, required: ['status'] }
                  }
                },
                arteryVariant: { type: 'string', description: 'ONLY for congenital arterial anatomic variation (e.g., "Replaced RHA from SMA"). OMIT if none mentioned — NEVER put tumor invasion here.' },
                pvVariant: { type: 'string', description: 'ONLY for congenital portal vein anatomic variation (e.g., "PV trifurcation", "RPPV from MPV"). OMIT if none mentioned — NEVER put tumor invasion here.' },
                metastasis: {
                  type: 'object',
                  properties: {
                    regionalLn: { type: 'string', description: 'e.g., "Absent", "Indeterminate (9mm)", "1.2 cm portocaval, round".' },
                    liver: { type: 'string', description: 'e.g., "Absent", "S7 indeterminate 8mm", "S6 met".' },
                    peritoneal: { type: 'string', description: 'e.g., "Absent", "Trace ascites (reactive)", "Seeding".' },
                    distant: { type: 'string', description: 'Distant LNs (para-aortic) or lung/other metastasis.' }
                  }
                },
                metastasisTone: {
                  type: 'object',
                  description: 'Optional color override ("benign", "indeterminate", "positive").',
                  properties: {
                    regionalLn: { type: 'string', enum: ['benign', 'indeterminate', 'positive'] },
                    liver: { type: 'string', enum: ['benign', 'indeterminate', 'positive'] },
                    peritoneal: { type: 'string', enum: ['benign', 'indeterminate', 'positive'] },
                    distant: { type: 'string', enum: ['benign', 'indeterminate', 'positive'] }
                  }
                },
                frl: { type: 'string', description: 'Single concise line for FRL / lobar atrophy ONLY when mentioned (e.g., "L lobe mild atrophy", "R atrophy · FRL 42%").' },
                frlTone: { type: 'string', enum: ['clear', 'warn', 'pos'] },
                resectability: { type: 'string', description: 'Single concise line ONLY when explicitly stated/discussed (do not auto-derive).' },
                resectabilityTone: { type: 'string', enum: ['clear', 'warn', 'pos'] },
                plan: { type: 'string', description: 'Concise 1-line Impression / MDT Plan.' },
                etc: { type: 'string', description: 'Other / incidental findings, labs (bilirubin, CA 19-9), cholangitis.' }
              }
            }
          }
        ]
      : []),
    ...(active === null || active?.id === 'knee'
      ? [
          {
            name: 'updateKnee',
            description: 'Surgically update per-compartment cells on the structured Knee MRI checklist. Pass ONLY changed/mentioned compartments.',
            parameters: {
              type: 'object',
              properties: {
                ligaments: {
                  type: 'object',
                  properties: {
                    acl: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] },
                    pcl: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] },
                    mcl: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] },
                    lclPlc: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] }
                  }
                },
                menisci: {
                  type: 'object',
                  properties: {
                    medial: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] },
                    lateral: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] },
                    extensor: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] },
                    effusion: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] }
                  }
                },
                compartments: {
                  type: 'object',
                  properties: {
                    medial: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] },
                    lateral: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] },
                    patellofemoral: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] },
                    bone: { type: 'object', properties: { status: { type: 'string' }, tag: { type: 'string' }, tone: { type: 'string', enum: ['ok', 'warn', 'pos'] } }, required: ['status'] }
                  }
                },
                plan: { type: 'string', description: 'Concise 1-line Impression / Surgical Plan.' },
                etc: { type: 'string', description: 'Other / incidental findings (e.g., Baker cyst, ganglion).' }
              }
            }
          }
        ]
      : []),
    ...(active === null || active?.id === 'pituitary'
      ? [
          {
            name: 'updatePituitary',
            description: 'Surgically update fields on the Pituitary Adenoma pre-op board. Pass ONLY changed/mentioned fields.',
            parameters: {
              type: 'object',
              properties: {
                hormoneFunction: { type: 'string', description: 'e.g., "NF", "PRL", "GH", "ACTH", "TSH", "Hypopituitarism".' },
                prolactinNgMl: { type: 'number', description: 'Serum prolactin in ng/mL (numeric, e.g., 68).' },
                prolactinMiuL: { type: 'number', description: 'Serum prolactin in mIU/L if dictated in mIU/L (auto-converts to ng/mL).' },
                prolactinDisplay: { type: 'string', description: 'Formatted prolactin string, e.g., "68 ng/mL".' },
                prlCheckOverride: { type: 'string', description: 'Optional override for auto PRL check.' },
                prlCheckTone: { type: 'string', enum: ['ok', 'warn', 'pos'] },
                sizeText: { type: 'string', description: 'Dimensions, e.g., "32 × 24 × 28 mm".' },
                maxDiameterMm: { type: 'number', description: 'Maximum tumor diameter in mm (numeric, e.g., 32).' },
                opticChiasm: { type: 'string', description: '"No contact", "Abutting", or "Compression" (+ detail if stated).' },
                suprasellar: { type: 'string', description: '"None", "Round", "Dumbbell-shaped", or "Multilobulated".' },
                infrasellar: { type: 'string', description: '"None", "Sphenoid", or "Clivus".' },
                intervalGrowth: { type: 'string', description: 'e.g., "No prior imaging" or "+3.5 mm vs. 2025 MRI".' },
                growthMm: { type: 'number', description: 'Interval diameter increase in mm (≥2 triggers surgery indication).' },
                knospRt: { type: 'string', enum: ['0', '1', '2', '3A', '3B', '4'] },
                knospLt: { type: 'string', enum: ['0', '1', '2', '3A', '3B', '4'] },
                apoplexy: { type: 'string', description: '"No" or "Yes" (+ brief detail).' },
                hydrocephalus: { type: 'string', description: '"No" or "Yes" (+ brief detail).' },
                plan: { type: 'string', description: 'Concise 1-line Impression / MDT Plan.' },
                etc: { type: 'string', description: 'Other / incidental findings.' }
              }
            }
          }
        ]
      : []),
    ...(active === null || active?.id === 'shoulder'
      ? [
          {
            name: 'updateShoulder',
            description: 'Surgically update fields on the Shoulder Rotator Cuff MRI pre-op board. Pass ONLY changed/mentioned fields.',
            parameters: {
              type: 'object',
              properties: {
                tendons: {
                  type: 'object',
                  properties: {
                    sspIsp: {
                      type: 'object',
                      properties: {
                        status: { type: 'string', description: 'e.g., "Full-thickness tear (SSP + anterior ISP)", "Partial (<50%, articular-sided)", "Intact".' },
                        grade: { type: 'string', enum: ['intact', 'partial', 'full'] },
                        size: { type: 'string', description: 'Full-thickness only: AP × ML mm, e.g., "24 × 18 mm".' },
                        retraction: { type: 'string', description: 'Full-thickness only: e.g., "22 mm from footprint".' },
                        delamination: { type: 'string', description: 'Full-thickness only: "Yes" or "No".' }
                      },
                      required: ['status']
                    },
                    ssc: {
                      type: 'object',
                      properties: {
                        status: { type: 'string' },
                        grade: { type: 'string', enum: ['intact', 'partial', 'full'] },
                        size: { type: 'string' },
                        retraction: { type: 'string' },
                        delamination: { type: 'string' }
                      },
                      required: ['status']
                    },
                    tm: {
                      type: 'object',
                      properties: {
                        status: { type: 'string' },
                        grade: { type: 'string', enum: ['intact', 'partial', 'full'] },
                        size: { type: 'string' },
                        retraction: { type: 'string' },
                        delamination: { type: 'string' }
                      },
                      required: ['status']
                    }
                  }
                },
                goutallier: {
                  type: 'object',
                  description: 'Goutallier fatty infiltration grade (0–4) for each cuff muscle.',
                  properties: {
                    ssp: { type: 'integer' },
                    isp: { type: 'integer' },
                    ssc: { type: 'integer' },
                    tm: { type: 'integer' }
                  }
                },
                tangentSign: { type: 'string', description: '"Normal", "Mild atrophy", "Moderate atrophy", or "Severe atrophy".' },
                biceps: { type: 'string', description: '"Normal", "Tendinopathy", "Partial tear", "Subluxation / Dislocation", or "Rupture".' },
                associated: {
                  type: 'object',
                  properties: {
                    labrum: { type: 'string', description: 'e.g., "Type II SLAP", "Intact", "Paralabral cyst".' },
                    bursaJoint: { type: 'string', description: 'e.g., "Moderate SASD bursitis", "Joint effusion", "Loose body".' },
                    boneCartilage: { type: 'string', description: 'e.g., "Preserved GH cartilage", "Greater tuberosity cystic change".' },
                    acAcromion: { type: 'string', description: 'e.g., "Mild AC arthrosis, subacromial spur", "Os acromiale".' }
                  }
                },
                plan: { type: 'string', description: 'Concise 1-line Impression / Surgical Plan.' },
                etc: { type: 'string', description: 'Other / incidental findings.' }
              }
            }
          }
        ]
      : [])
  ]
}

export function buildMdtSnapshot(state) {
  return JSON.stringify(
    {
      preset: state.presetId,
      caseId: state.caseId,
      hx: state.hx,
      treatments: state.treatments,
      modalities: state.modalities,
      ...(state.presetId === 'pdac'
        ? { pdac: state.pdac }
        : state.presetId === 'ehd'
          ? { ehd: state.ehd }
          : state.presetId === 'knee'
            ? { knee: state.knee }
            : state.presetId === 'pituitary'
              ? { pituitary: state.pituitary }
              : state.presetId === 'shoulder'
                ? { shoulder: state.shoulder }
                : { slots: state.slots }),
      recentTurns: state.recentTurns,
      ...(state.clarification ? { pendingClarification: state.clarification } : {})
    },
    null,
    2
  )
}
