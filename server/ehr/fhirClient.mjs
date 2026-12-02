import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { createFhirClient } from './fhirCore.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BUNDLES_PATH = path.join(__dirname, 'fhir_bundles.json')

let cachedBundles = null

function loadBundles() {
  if (cachedBundles) return cachedBundles
  try {
    const raw = fs.readFileSync(BUNDLES_PATH, 'utf8')
    cachedBundles = JSON.parse(raw)
  } catch (err) {
    console.error('[fhir] Failed to load fhir_bundles.json:', err)
    cachedBundles = []
  }
  return cachedBundles
}

export const { getPatientDemographics, listEhrPatients, queryFhir } = createFhirClient(loadBundles)
