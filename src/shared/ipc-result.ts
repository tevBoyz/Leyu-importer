import type { IpcResult } from './types'

export function ipcSuccess<T>(data: T): IpcResult<T> {
  return { success: true, data }
}

export function ipcError(error: string, details?: unknown): IpcResult<never> {
  return { success: false, error, details }
}
