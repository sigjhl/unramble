import type { AdvisorSource, CanvasUpdateRequest, CanvasUpdateResponse, MdtBoardState } from './types'

const ACCESS_TOKEN_KEY = 'agentype-access-token'

function getAuthHeaders(): Record<string, string> {
  try {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY)
    if (token && token.trim()) {
      return { Authorization: `Bearer ${token.trim()}` }
    }
  } catch {
    // ignore
  }
  return {}
}

export async function updateCanvas(payload: CanvasUpdateRequest & { source?: 'voice' | 'text' | 'demo' }): Promise<CanvasUpdateResponse> {
  const res = await fetch('/api/canvas/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders()
    },
    credentials: 'include',
    body: JSON.stringify(payload)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error || `Server error (${res.status})`)
  }
  return data as CanvasUpdateResponse
}

export async function consultAdvisorApi(payload: {
  question: string
  canvas: MdtBoardState
  history?: { role: string; text: string }[]
}): Promise<{ text: string; pinText?: string; sources: AdvisorSource[]; model: string; elapsedMs: number }> {
  const res = await fetch('/api/advisor', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders()
    },
    credentials: 'include',
    body: JSON.stringify(payload)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error || `Advisor error (${res.status})`)
  }
  return data
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = reader.result
      if (typeof result === 'string') {
        const commaIdx = result.indexOf(',')
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result)
      } else {
        reject(new Error('Failed to encode audio blob'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'))
    reader.readAsDataURL(blob)
  })
}
