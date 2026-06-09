import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import { getLogLevel } from '../env'

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

const LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3
}

let logDir: string | null = null
let logFilePath: string | null = null

function ensureLogDir(): string {
  if (!logDir) {
    logDir = path.join(app.getPath('userData'), 'logs')
    fs.mkdirSync(logDir, { recursive: true })
    const date = new Date().toISOString().slice(0, 10)
    logFilePath = path.join(logDir, `importer-${date}.log`)
  }
  return logDir
}

function shouldLog(level: LogLevel): boolean {
  const configured = (getLogLevel() as LogLevel) || 'info'
  return LEVELS[level] >= (LEVELS[configured] ?? LEVELS.info)
}

function writeLog(level: LogLevel, message: string, meta?: unknown): void {
  if (!shouldLog(level)) return
  ensureLogDir()
  const timestamp = new Date().toISOString()
  const metaStr = meta !== undefined ? ` ${JSON.stringify(sanitizeMeta(meta))}` : ''
  const line = `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}\n`
  if (logFilePath) {
    fs.appendFileSync(logFilePath, line, 'utf8')
  }
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    console[level === 'debug' ? 'log' : level](message, meta ?? '')
  }
}

function sanitizeMeta(meta: unknown): unknown {
  if (!meta || typeof meta !== 'object') return meta
  const copy = { ...(meta as Record<string, unknown>) }
  for (const key of Object.keys(copy)) {
    if (/password/i.test(key)) {
      copy[key] = '[REDACTED]'
    }
  }
  return copy
}

export const logger = {
  debug: (message: string, meta?: unknown) => writeLog('debug', message, meta),
  info: (message: string, meta?: unknown) => writeLog('info', message, meta),
  warn: (message: string, meta?: unknown) => writeLog('warn', message, meta),
  error: (message: string, meta?: unknown) => writeLog('error', message, meta),
  getLogDirectory: () => {
    ensureLogDir()
    return logDir!
  },
  getLogFilePath: () => {
    ensureLogDir()
    return logFilePath!
  }
}
