import { useState } from 'react'
import { MicIcon } from '../components/icons'
import EhdBoard from './EhdBoard'
import PdacBoard from './PdacBoard'
import KneeBoard from './KneeBoard'
import PituitaryBoard from './PituitaryBoard'
import { MOCK_CASES } from './mockCases'

export interface GuidedDemoClause {
  startSec: number
  endSec: number
  text: string
  /** If false, merges with the next clause before dispatching to Gemini */
  dispatch?: boolean
}

export interface GuidedDemoTurn {
  text: string
  audioUrl: string
  clauses?: GuidedDemoClause[]
  /** Wait for the async Clinical Advisor call triggered by this turn before playing the next turn */
  waitForAdvisor?: boolean
}

export interface GuidedDemoCase {
  id: string
  tag: string
  title: string
  patientId?: string
  turns: GuidedDemoTurn[]
}

const AUDIO_BASE = `${import.meta.env.BASE_URL}audio/`
const AUDIO_VER = 'v=3'

export const GUIDED_DEMO_CASES: GuidedDemoCase[] = [
  {
    id: 'ehd-9001',
    tag: 'KSAR · FHIR',
    title: 'Bile Duct',
    patientId: '9001',
    turns: [
      {
        audioUrl: `${AUDIO_BASE}ehd-9001.mp3?${AUDIO_VER}`,
        text: "Okay, next one... patient 9001. Let's see, scrolling up to the hilum... yeah, there's a perihilar cholangiocarcinoma, looks about 2.8 cm right at the primary confluence. Actually, let me check the coronal... yeah, definitely tracks all the way out to the right secondary confluence. On the left side, hm... wait, no, the left secondary confluence is actually spared, it's just minimal proximal extension into the left hepatic duct. Distal CBD looks fine, totally clear. Let me check the vessels... right hepatic artery, oh yeah, that is definitely encased. Right portal vein looks abutted, not encased. Left side vessels—left hepatic artery, left portal vein, and main portal vein—all clear. No distant mets that I can see, maybe one suspicious hepatoduodenal lymph node. Oh wait, before I forget, pull the October total bilirubin and CA 19-9 from the chart and put them in.",
        clauses: [
          { startSec: 0.0, endSec: 4.25, text: 'Okay, next one... patient 9001.', dispatch: false },
          { startSec: 5.1, endSec: 5.82, text: "Let's see...", dispatch: false },
          { startSec: 6.93, endSec: 8.55, text: 'scrolling up to the hilum...', dispatch: false },
          {
            startSec: 9.77,
            endSec: 12.88,
            text: "Yeah, there's a perihilar cholangiocarcinoma, looks about",
            dispatch: true
          },
          {
            startSec: 13.33,
            endSec: 18.33,
            text: '2.8 cm right at the primary confluence. Actually, let me check the coronal...',
            dispatch: true
          },
          {
            startSec: 19.81,
            endSec: 22.84,
            text: 'Yeah, definitely tracks all the way out to the right secondary confluence.',
            dispatch: true
          },
          { startSec: 24.1, endSec: 25.46, text: 'On the left side...', dispatch: false },
          { startSec: 26.28, endSec: 27.71, text: 'hm, wait, no—', dispatch: false },
          {
            startSec: 28.47,
            endSec: 34.6,
            text: "the left secondary confluence is actually spared, it's just minimal proximal extension into the left hepatic duct.",
            dispatch: true
          },
          { startSec: 35.37, endSec: 36.62, text: 'Distal CBD looks fine,', dispatch: false },
          { startSec: 37.23, endSec: 38.05, text: 'totally clear.', dispatch: true },
          { startSec: 39.27, endSec: 40.6, text: 'Let me check the vessels...', dispatch: false },
          { startSec: 41.58, endSec: 42.95, text: 'Right hepatic artery—', dispatch: false },
          { startSec: 43.91, endSec: 44.24, text: 'oh yeah,', dispatch: false },
          { startSec: 44.64, endSec: 46.0, text: 'that is definitely encased.', dispatch: true },
          { startSec: 47.13, endSec: 48.58, text: 'Right portal vein looks abutted,', dispatch: false },
          { startSec: 49.15, endSec: 49.82, text: 'not encased.', dispatch: true },
          { startSec: 51.33, endSec: 52.59, text: 'Left side vessels—', dispatch: false },
          {
            startSec: 53.11,
            endSec: 57.13,
            text: 'left hepatic artery, left portal vein, and main portal vein, all clear.',
            dispatch: true
          },
          { startSec: 57.78, endSec: 59.62, text: 'No distant mets that I can see,', dispatch: false },
          { startSec: 60.35, endSec: 63.12, text: 'maybe one suspicious hepatoduodenal lymph node.', dispatch: true },
          {
            startSec: 63.8,
            endSec: 68.93,
            text: 'Oh wait, before I forget, pull the October total bilirubin and CA 19-9 from the chart and put them in.',
            dispatch: true
          }
        ]
      }
    ]
  },
  {
    id: 'pdac-2306',
    tag: 'NCCN · FHIR',
    title: 'PDAC',
    patientId: '2306',
    turns: [
      {
        audioUrl: `${AUDIO_BASE}pdac-2306.mp3?${AUDIO_VER}`,
        text: "Alright, patient 2306. Pancreatic head mass, looks like a typical PDAC measuring about 3.1 cm, hypoenhancing, with upstream pancreatic duct dilation up to 7 mm and mild CBD dilation too. Let's look at the arteries... celiac axis is clear, common hepatic artery looks fine. SMA, let me scroll carefully here... yeah, there's contact, wait, is it more than 180? No, actually it's less than 180, about 120 degrees abutment. And on the venous side, SMV has around 180 degree contact with a little bit of contour irregularity. Main portal vein looks clear. Liver looks clean, no peritoneal nodules, just one suspicious peripancreatic lymph node. Oh, can you pull the latest CA 19-9 from the chart and put it in etcetera?",
        clauses: [
          { startSec: 0.0, endSec: 3.53, text: 'Alright, patient 2306.', dispatch: false },
          { startSec: 4.64, endSec: 6.16, text: 'Pancreatic head mass,', dispatch: true },
          { startSec: 6.8, endSec: 9.49, text: 'looks like a typical PDAC measuring about', dispatch: false },
          { startSec: 10.21, endSec: 13.78, text: '3.1 cm, hypoenhancing,', dispatch: true },
          {
            startSec: 14.43,
            endSec: 18.16,
            text: 'with upstream pancreatic duct dilation up to 7 mm',
            dispatch: false
          },
          {
            startSec: 18.99,
            endSec: 23.98,
            text: "and mild CBD dilation too. Let's look at the arteries...",
            dispatch: true
          },
          { startSec: 25.07, endSec: 26.94, text: 'Celiac axis is clear,', dispatch: false },
          { startSec: 27.81, endSec: 29.66, text: 'common hepatic artery looks fine.', dispatch: true },
          { startSec: 30.59, endSec: 32.9, text: 'SMA, let me scroll carefully here...', dispatch: false },
          { startSec: 34.58, endSec: 36.23, text: "yeah, there's contact...", dispatch: false },
          { startSec: 36.87, endSec: 38.03, text: 'wait, is it more than 180?', dispatch: false },
          {
            startSec: 38.54,
            endSec: 42.53,
            text: "No, actually it's less than 180, about 120 degrees abutment.",
            dispatch: true
          },
          { startSec: 43.29, endSec: 44.96, text: 'And on the venous side...', dispatch: false },
          { startSec: 45.75, endSec: 50.01, text: 'SMV has around 180 degree contact with', dispatch: false },
          { startSec: 50.44, endSec: 52.3, text: 'a little bit of contour irregularity.', dispatch: true },
          { startSec: 53.3, endSec: 54.35, text: 'Main portal vein looks clear.', dispatch: true },
          { startSec: 56.05, endSec: 58.8, text: 'Liver looks clean, no peritoneal nodules,', dispatch: false },
          { startSec: 59.67, endSec: 61.91, text: 'just one suspicious peripancreatic lymph node.', dispatch: true },
          {
            startSec: 62.61,
            endSec: 66.55,
            text: 'Oh, can you pull the latest CA 19-9 from the chart and put it in etcetera?',
            dispatch: true
          }
        ]
      }
    ]
  },
  {
    id: 'perirectal-ddx',
    tag: 'Prior CT · Advisor DDx',
    title: 'Perirectal Mass',
    turns: [
      {
        audioUrl: `${AUDIO_BASE}perirectal-1.mp3?${AUDIO_VER}`,
        waitForAdvisor: true,
        text: 'Okay, pelvic MRI for a 42-year-old female with a perirectal mass. There is a 3.8 cm well-circumscribed retrorectal cystic-solid lesion posterior to the mid-rectum, displacing the rectum anteriorly without definite rectal wall invasion. Comparing with the prior CT from 2024, this has slowly grown from 2.9 cm to 3.8 cm, and now there is a small enhancing mural nodule along the posterior wall. No pelvic lymphadenopathy, sacrum looks intact. Hm, I am not completely sure what this retrorectal lesion is — can you make a differential list in the Advisor?',
        clauses: [
          {
            startSec: 0.0,
            endSec: 6.08,
            text: 'Okay, pelvic MRI for a 42-year-old female with a perirectal mass.',
            dispatch: true
          },
          {
            startSec: 8.02,
            endSec: 14.5,
            text: 'There is a 3.8 cm well-circumscribed retrorectal cystic-solid lesion',
            dispatch: false
          },
          { startSec: 14.93, endSec: 16.25, text: 'posterior to the mid-rectum,', dispatch: true },
          {
            startSec: 17.69,
            endSec: 20.1,
            text: 'displacing the rectum anteriorly without',
            dispatch: false
          },
          { startSec: 20.92, endSec: 22.44, text: 'definite rectal wall invasion.', dispatch: true },
          { startSec: 23.77, endSec: 26.85, text: 'Comparing with the prior CT from 2024,', dispatch: false },
          {
            startSec: 27.35,
            endSec: 32.22,
            text: 'this has slowly grown from 2.9 cm to 3.8 cm.',
            dispatch: true
          },
          {
            startSec: 33.45,
            endSec: 37.77,
            text: 'And now there is a small enhancing mural nodule along the posterior wall.',
            dispatch: true
          },
          { startSec: 39.64, endSec: 41.13, text: 'No pelvic lymphadenopathy,', dispatch: false },
          { startSec: 42.19, endSec: 43.37, text: 'sacrum looks intact.', dispatch: true },
          { startSec: 44.84, endSec: 45.2, text: 'Hm,', dispatch: false },
          {
            startSec: 46.21,
            endSec: 49.86,
            text: 'I am not completely sure what this retrorectal lesion is—',
            dispatch: false
          },
          {
            startSec: 50.39,
            endSec: 52.1,
            text: 'can you make a differential list in the Advisor?',
            dispatch: true
          }
        ]
      },
      {
        audioUrl: `${AUDIO_BASE}perirectal-2.mp3?${AUDIO_VER}`,
        text: 'Nice, put the top two differentials into the impression and recommend surgical consult to rule out malignant transformation.',
        clauses: [
          { startSec: 0.0, endSec: 0.4, text: 'Nice,', dispatch: false },
          {
            startSec: 0.85,
            endSec: 6.85,
            text: 'put the top two differentials into the impression and recommend surgical consult to rule out malignant transformation.',
            dispatch: true
          }
        ]
      }
    ]
  },
  {
    id: 'knee-9002',
    tag: 'MSK Checklist',
    title: 'Knee MRI',
    patientId: '9002',
    turns: [
      {
        audioUrl: `${AUDIO_BASE}knee-9002.mp3?${AUDIO_VER}`,
        text: 'Patient 9002, acute knee MRI after skiing injury. Complete mid-substance ACL tear, PCL is intact. Grade 2 MCL sprain, lateral collateral ligament complex intact. Bucket-handle tear of the medial meniscus with a displaced fragment flipped into the intercondylar notch, lateral meniscus intact. Classic pivot-shift bone marrow edema in the lateral femoral condyle and posterolateral tibial plateau. Moderate joint effusion. Impression, acute ACL tear with bucket-handle medial meniscal tear, orthopedic consult.',
        clauses: [
          { startSec: 0.0, endSec: 3.8, text: 'Patient 9002, acute knee MRI after skiing injury.', dispatch: true },
          { startSec: 4.36, endSec: 6.18, text: 'Complete mid-substance ACL tear,', dispatch: false },
          { startSec: 6.43, endSec: 7.7, text: 'PCL is intact.', dispatch: true },
          { startSec: 8.13, endSec: 11.63, text: 'Grade 2 MCL sprain, lateral collateral ligament complex intact.', dispatch: true },
          {
            startSec: 12.35,
            endSec: 16.9,
            text: 'Bucket-handle tear of the medial meniscus with a displaced fragment flipped into the intercondylar notch,',
            dispatch: false
          },
          { startSec: 17.38, endSec: 18.62, text: 'lateral meniscus intact.', dispatch: true },
          {
            startSec: 19.14,
            endSec: 24.41,
            text: 'Classic pivot-shift bone marrow edema in the lateral femoral condyle and posterolateral tibial plateau.',
            dispatch: true
          },
          { startSec: 25.01, endSec: 26.03, text: 'Moderate joint effusion.', dispatch: true },
          {
            startSec: 26.68,
            endSec: 30.12,
            text: 'Impression, acute ACL tear with bucket-handle medial meniscal tear,',
            dispatch: false
          },
          { startSec: 30.49, endSec: 31.25, text: 'orthopedic consult.', dispatch: true }
        ]
      }
    ]
  },
  {
    id: 'pituitary-2733',
    tag: 'Neuro · PRL',
    title: 'Pituitary',
    patientId: '2733',
    turns: [
      {
        audioUrl: `${AUDIO_BASE}pituitary-2733.mp3?${AUDIO_VER}`,
        text: 'Patient 2733, pituitary MRI. 32 mm sellar mass with suprasellar extension compressing and elevating the optic chiasm. Right cavernous sinus invasion, Knosp grade 3A on the right, grade 1 on the left. No apoplexy, no hydrocephalus. Pull the latest prolactin level from the chart.',
        clauses: [
          { startSec: 0.0, endSec: 3.34, text: 'Patient 2733, pituitary MRI.', dispatch: true },
          {
            startSec: 3.87,
            endSec: 9.16,
            text: '32 mm sellar mass with suprasellar extension compressing and elevating the optic chiasm.',
            dispatch: true
          },
          {
            startSec: 9.83,
            endSec: 13.2,
            text: 'Right cavernous sinus invasion, Knosp grade 3A on the right,',
            dispatch: false
          },
          { startSec: 13.77, endSec: 14.66, text: 'grade 1 on the left.', dispatch: true },
          { startSec: 15.1, endSec: 17.01, text: 'No apoplexy, no hydrocephalus.', dispatch: true },
          { startSec: 17.83, endSec: 19.45, text: 'Pull the latest prolactin level from the chart.', dispatch: true }
        ]
      }
    ]
  }
]

interface JudgeWelcomeProps {
  onStartDemo: (demo: GuidedDemoCase) => void
  onTryPrompt?: (text: string) => void
  onStartMic?: () => void
  onSelectTemplate?: (presetId: string) => void
  canReturnToBoard?: boolean
  returnLabel?: string
  onReturnToBoard?: () => void
}

type PreviewPreset = 'ehd' | 'pdac' | 'perirectal' | 'knee' | 'pituitary'

function previewForDemo(c: GuidedDemoCase): PreviewPreset | null {
  if (c.id.startsWith('ehd')) return 'ehd'
  if (c.id.startsWith('pdac')) return 'pdac'
  if (c.id.startsWith('perirectal')) return 'perirectal'
  if (c.id.startsWith('knee')) return 'knee'
  if (c.id.startsWith('pituitary')) return 'pituitary'
  return null
}

function PerirectalPreviewBoard() {
  return (
    <main className="wb-board jw-general-preview">
      <header className="wb-top">
        <div className="wb-top-left">
          <span className="wb-case-id">Case 3</span>
          <div className="wb-hx-group">
            <div className="wb-hx-text">42F · Retrorectal / presacral cystic mass, pelvic pressure</div>
          </div>
        </div>
      </header>

      <section className="wb-grid cols-2">
        <div className="wb-slot tone-rose">
          <div className="wb-slot-title">Primary Findings</div>
          <div className="wb-items">
            <div className="wb-item">
              <div className="wb-item-left">
                <span className="wb-sym sym-up">▲</span>
                <span className="wb-item-text">Multilocular retrorectal cystic mass, T2-hyperintense</span>
              </div>
              <span className="wb-metric">4.6 cm</span>
            </div>
            <div className="wb-item">
              <div className="wb-item-left">
                <span className="wb-sym sym-warn">!</span>
                <span className="wb-item-text">Internal T1-bright proteinaceous locule, no solid enhancement</span>
              </div>
            </div>
          </div>
        </div>

        <div className="wb-slot tone-amber">
          <div className="wb-slot-title">Associated / Secondary</div>
          <div className="wb-items">
            <div className="wb-item">
              <div className="wb-item-left">
                <span className="wb-sym sym-up">▲</span>
                <span className="wb-item-text">Interval growth vs. prior 2024 CT (3.1 → 4.6 cm)</span>
              </div>
              <span className="wb-metric">+1.5 cm</span>
            </div>
            <div className="wb-item">
              <div className="wb-item-left">
                <span className="wb-sym sym-new">•</span>
                <span className="wb-item-text">Anterior displacement of the mid-to-lower rectum</span>
              </div>
            </div>
          </div>
        </div>

        <div className="wb-slot tone-sky">
          <div className="wb-slot-title">Pertinent Negatives / Other</div>
          <div className="wb-items">
            <div className="wb-item is-clear">
              <div className="wb-item-left">
                <span className="wb-sym sym-clear">✓</span>
                <span className="wb-item-text">Intact rectal wall and sacrum — no bony erosion</span>
              </div>
            </div>
            <div className="wb-item is-clear">
              <div className="wb-item-left">
                <span className="wb-sym sym-clear">✓</span>
                <span className="wb-item-text">No suspicious pelvic lymphadenopathy or free fluid</span>
              </div>
            </div>
          </div>
        </div>

        <div className="wb-slot tone-neutral">
          <div className="wb-slot-title">Impression / Plan</div>
          <div className="wb-items">
            <div className="wb-item">
              <div className="wb-item-left">
                <span className="wb-sym sym-new">•</span>
                <span className="wb-item-text">DDx: Tailgut cyst (favored) vs. epidermoid vs. duplication cyst</span>
              </div>
            </div>
            <div className="wb-item">
              <div className="wb-item-left">
                <span className="wb-sym sym-warn">!</span>
                <span className="wb-item-text">Complete surgical excision recommended given interval growth</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

const EMPTY_CHANGED = new Set<string>()
const NOOP = () => {}

export default function JudgeWelcome({
  onStartDemo,
  onStartMic,
  canReturnToBoard = false,
  returnLabel = 'Current Case',
  onReturnToBoard
}: JudgeWelcomeProps) {
  const [previewId, setPreviewId] = useState<PreviewPreset>('ehd')
  const activeDemoForPreview =
    GUIDED_DEMO_CASES.find(c => previewForDemo(c) === previewId) || GUIDED_DEMO_CASES[0]

  const handleHoverDemo = (c: GuidedDemoCase) => {
    const next = previewForDemo(c)
    if (next) setPreviewId(next)
  }

  return (
    <div className="jw-wrap jw-split">
      <div className="jw-split-left">
        <div className="jw-hero">
          <h1 className="jw-title">Unramble</h1>
          <p className="jw-sub">
            Voice-first prep canvas for resident readouts and tumor boards. Ramble out loud while scrolling — get a
            live structured board.
          </p>
          <div className="jw-voice-sample" aria-hidden="true">
            <span className="jw-wave">
              <i style={{ height: 6 }} />
              <i style={{ height: 14 }} />
              <i style={{ height: 18 }} />
              <i style={{ height: 10 }} />
              <i style={{ height: 16 }} />
              <i style={{ height: 11 }} />
              <i style={{ height: 7 }} />
              <i style={{ height: 15 }} />
              <i style={{ height: 18 }} />
              <i style={{ height: 9 }} />
            </span>
            <span className="jw-voice-quote">
              “<s>3.7 cm</s>… oh wait, <strong>4 cm above ARJ</strong>”
            </span>
          </div>
          {canReturnToBoard && onReturnToBoard && (
            <button type="button" className="jw-return-btn" onClick={onReturnToBoard}>
              ← Back to {returnLabel}
            </button>
          )}
        </div>

        <div className="jw-pill-section jw-pill-left">
          <div className="jw-pill-caption">Run a live voiced case (interrupt &amp; take over anytime)</div>
          <div className="jw-demo-stack">
            {GUIDED_DEMO_CASES.map(c => (
              <button
                key={c.id}
                type="button"
                className={`jw-demo-btn ${previewForDemo(c) === previewId ? 'is-previewing' : ''}`}
                onMouseEnter={() => handleHoverDemo(c)}
                onFocus={() => handleHoverDemo(c)}
                onClick={() => onStartDemo(c)}
              >
                <span className="jw-demo-play">▶</span>
                <span className="jw-demo-btn-title">{c.title}</span>
              </button>
            ))}
            {onStartMic && (
              <>
                <div className="jw-or-divider">
                  <span>or</span>
                </div>
                <button type="button" className="jw-demo-btn jw-mic-btn" onClick={onStartMic}>
                  <MicIcon size={15} />
                  <span>Dictate Live</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div
        className="jw-split-right"
        onClick={() => onStartDemo(activeDemoForPreview)}
        role="button"
        tabIndex={-1}
        title={`Run live demo: ${activeDemoForPreview.title}`}
      >
        <div className="jw-preview-frame">
          <div className="jw-preview-scaler">
            {previewId === 'ehd' && (
              <EhdBoard board={MOCK_CASES.ehd} activeIdx={0} changedIds={EMPTY_CHANGED} onCaseIdChange={NOOP} />
            )}
            {previewId === 'pdac' && (
              <PdacBoard board={MOCK_CASES.pdac} activeIdx={0} changedIds={EMPTY_CHANGED} onCaseIdChange={NOOP} />
            )}
            {previewId === 'perirectal' && <PerirectalPreviewBoard />}
            {previewId === 'knee' && (
              <KneeBoard board={MOCK_CASES.knee} activeIdx={0} changedIds={EMPTY_CHANGED} onCaseIdChange={NOOP} />
            )}
            {previewId === 'pituitary' && (
              <PituitaryBoard
                board={MOCK_CASES.pituitary}
                activeIdx={0}
                changedIds={EMPTY_CHANGED}
                onCaseIdChange={NOOP}
              />
            )}
          </div>
          <div className="jw-preview-badge">
            <span>▶ Preview · Click to run live</span>
          </div>
        </div>
      </div>
    </div>
  )
}
