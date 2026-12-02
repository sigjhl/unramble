import type { MdtBoardState, NavigateAction } from './types'

export interface BoardToolCall {
  name: string
  args?: Record<string, unknown>
}

export declare function normalizeMdtBoard(raw: unknown): MdtBoardState
export declare function applyMdtToolCalls(
  prevState: MdtBoardState,
  functionCalls: BoardToolCall[]
): {
  canvas: MdtBoardState
  changedIds: string[]
  incomplete: boolean
  heldTranscript: string
  nextCase: boolean
  navigate: NavigateAction | null
  showOverview: boolean
  advisorQuery?: string
}
