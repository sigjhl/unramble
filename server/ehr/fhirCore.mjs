// Runtime-neutral FHIR R4 lookup over the bundled synthetic charts.
// Shared by the local Node server (fhirClient.mjs) and the Cloudflare Pages
// functions (functions/_rsna/fhirClient.js); each supplies its own bundle loader.

const DEFAULT_PID_BY_PRESET = {
  colorectal: '2190',
  liver: '2094',
  pdac: '2306',
  ehd: '9001',
  knee: '9002',
  pituitary: '2771',
  shoulder: '2006'
}

function cleanPatientId(patientId) {
  return String(patientId || '')
    .replace(/^(bundle-|patient-|pid\s*#?:?\s*)/i, '')
    .trim()
}

function matchesDate(dateStr, dateFilter) {
  const df = String(dateFilter || '').toLowerCase().trim()
  if (!df) return true
  const d = String(dateStr || '').toLowerCase()
  if (d.includes(df)) return true
  const months = {
    jan: '-01-', feb: '-02-', mar: '-03-', apr: '-04-', may: '-05-', jun: '-06-',
    jul: '-07-', aug: '-08-', sep: '-09-', oct: '-10-', nov: '-11-', dec: '-12-'
  }
  for (const [abbr, num] of Object.entries(months)) {
    if (df.includes(abbr) && d.includes(num)) return true
  }
  return false
}

export function createFhirClient(getBundles) {
  const findBundle = pid => getBundles().find(b => b.id === `bundle-${pid}`) || null

  function getPatientDemographics(patientId) {
    const cleanId = cleanPatientId(patientId)
    if (!cleanId) return null
    const bundle = findBundle(cleanId)
    if (!bundle) return null
    const pat = bundle.entry?.find(e => e.resource?.resourceType === 'Patient')?.resource
    if (!pat) return null
    const age = pat.extension?.[0]?.valueInteger ?? null
    const sex = pat.gender === 'female' ? 'F' : pat.gender === 'male' ? 'M' : ''
    const demo = `${age ?? ''}${sex}`.trim()
    return demo ? { patientId: cleanId, age, sex, demo } : null
  }

  function listEhrPatients() {
    return getBundles().map(b => {
      const pid = String(b.id || '').replace(/^bundle-/, '')
      const pat = b.entry?.find(e => e.resource?.resourceType === 'Patient')?.resource
      const age = pat?.extension?.[0]?.valueInteger ?? null
      const sex = pat?.gender === 'female' ? 'F' : 'M'
      const demo = `${age ?? '?'}${sex}`
      const conds = (b.entry || [])
        .filter(e => e.resource?.resourceType === 'Condition')
        .map(e => e.resource?.code?.text)
        .filter(Boolean)
      return {
        patientId: pid,
        demo,
        template: b.meta?.template || 'general',
        source: b.meta?.source || 'synthetic_hospital_v1.3',
        label: `PID ${pid} (${demo}) · ${(b.meta?.template || '').toUpperCase()}`,
        primaryDiagnosis: conds[0] || ''
      }
    })
  }

  // A patient ID that was given must match exactly: a mis-heard or unknown ID is
  // an error, never another patient's chart. Only a slide with no ID at all falls
  // back to the demo chart bound to its preset, and the result says so.
  function resolveBundle(patientId, presetId) {
    const cleanId = cleanPatientId(patientId)
    if (cleanId) {
      const exact = findBundle(cleanId)
      return exact
        ? { bundle: exact, resolvedBy: 'patient-id' }
        : { error: `No chart found for patient ID ${cleanId}. Do not use values from any other patient.` }
    }
    const fallbackPid = DEFAULT_PID_BY_PRESET[presetId]
    const byPreset = fallbackPid ? findBundle(fallbackPid) : null
    return byPreset
      ? { bundle: byPreset, resolvedBy: 'preset-default' }
      : { error: 'No patient ID on this slide, so no chart can be looked up. Ask for the patient ID.' }
  }

  function queryFhir({ patientId, presetId, resourceType = 'all', query = '', dateFilter = '' } = {}) {
    const resolved = resolveBundle(patientId, presetId)
    if (resolved.error) return { error: resolved.error }
    const bundle = resolved.bundle

    const pid = String(bundle.id).replace(/^bundle-/, '')
    const entries = (bundle.entry || []).map(e => e.resource).filter(Boolean)
    const q = String(query || '').toLowerCase().trim()
    const qTokens = q.split(/[\s,/_-]+/).filter(t => t.length >= 2)
    const rt = String(resourceType || 'all').toLowerCase()
    const notes = []

    const out = {
      fhirVersion: 'R4',
      patientId: pid,
      patientResolvedBy: resolved.resolvedBy,
      source: bundle.meta?.source || 'synthetic_hospital_v1.3',
      template: bundle.meta?.template || ''
    }
    if (resolved.resolvedBy === 'preset-default') {
      notes.push(`No patient ID on this slide; this is the demo chart bound to the "${presetId}" preset (PID ${pid}).`)
    }

    const pat = entries.find(r => r.resourceType === 'Patient')
    if (pat) {
      out.patient = {
        id: pat.id,
        gender: pat.gender,
        age: pat.extension?.[0]?.valueInteger ?? null
      }
    }

    // Filters are strict: when nothing matches, return nothing and say so rather
    // than quietly returning every result for the model to mis-attribute.
    if (rt === 'all' || rt === 'labs' || rt === 'observation') {
      let obs = entries.filter(r => r.resourceType === 'Observation')
      if (qTokens.length > 0) {
        obs = obs.filter(o => {
          const hay = `${o.code?.text || ''} ${o.code?.coding?.[0]?.display || ''} ${o.code?.coding?.[0]?.code || ''}`.toLowerCase()
          return qTokens.some(t => hay.includes(t))
        })
        if (obs.length === 0) notes.push(`No lab results match "${query}" in this chart.`)
      }
      if (dateFilter && obs.length > 0) {
        const available = [...new Set(obs.map(o => String(o.effectiveDateTime || '').slice(0, 10)).filter(Boolean))]
        obs = obs.filter(o => matchesDate(o.effectiveDateTime, dateFilter))
        if (obs.length === 0) {
          notes.push(`No matching lab results dated "${dateFilter}". Dates on file: ${available.join(', ') || 'none'}.`)
        }
      }
      out.observations = obs.map(o => ({
        date: o.effectiveDateTime,
        test: o.code?.text,
        loinc: o.code?.coding?.[0]?.code,
        display: o.code?.coding?.[0]?.display,
        value: o.valueQuantity?.value,
        unit: o.valueQuantity?.unit || ''
      }))
    }

    if (rt === 'all' || rt === 'conditions' || rt === 'condition') {
      out.conditions = entries
        .filter(r => r.resourceType === 'Condition')
        .map(c => c.code?.text)
        .filter(Boolean)
    }

    if (rt === 'all' || rt === 'procedures' || rt === 'procedure') {
      out.procedures = entries
        .filter(r => r.resourceType === 'Procedure')
        .map(p => p.code?.text)
        .filter(Boolean)
    }

    if (rt === 'notes' || rt === 'documentreference' || (rt === 'all' && out.observations.length === 0)) {
      let docs = entries.filter(r => r.resourceType === 'DocumentReference')
      if (dateFilter && docs.length > 0) {
        docs = docs.filter(d => matchesDate(d.date, dateFilter))
        if (docs.length === 0) notes.push(`No clinical notes dated "${dateFilter}".`)
      }
      out.notes = docs.slice(0, 4).map(d => {
        const text = d.content?.[0]?.attachment?.data || ''
        let excerpt = text.slice(0, 500)
        if (qTokens.length > 0) {
          const lines = text.split('\n').filter(l => qTokens.some(t => l.toLowerCase().includes(t)))
          if (lines.length > 0) excerpt = lines.slice(0, 8).join('\n')
        }
        return {
          date: d.date,
          type: d.type?.text || '',
          chiefComplaint: d.description || '',
          excerpt
        }
      })
    }

    if (notes.length > 0) out.lookupNotes = notes
    return out
  }

  return { getPatientDemographics, listEhrPatients, queryFhir }
}
