import fs from 'fs'
import path from 'path'
import dotenv from 'dotenv'
import { app } from 'electron'
import { DEFAULT_EPISODE_ROOT } from '@shared/constants'
import type { DbConnectionConfig } from '@shared/types'

let envLoaded = false

export function loadEnv(): void {
  if (envLoaded) return

  const candidates: string[] = []

  if (app.isPackaged) {
    candidates.push(path.join(path.dirname(app.getPath('exe')), '.env'))
    candidates.push(path.join(app.getPath('userData'), '.env'))
  } else {
    candidates.push(path.join(process.cwd(), '.env'))
  }

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath })
      envLoaded = true
      return
    }
  }

  dotenv.config()
  envLoaded = true
}

export function getDefaultDbConfig(): DbConnectionConfig {
  loadEnv()
  return {
    host: process.env.MYSQL_HOST ?? '127.0.0.1',
    port: Number(process.env.MYSQL_PORT ?? 3306),
    user: process.env.MYSQL_USER ?? 'root',
    password: process.env.MYSQL_PASSWORD ?? '',
    database: process.env.MYSQL_DATABASE ?? 'questions'
  }
}

export function getDefaultEpisodeRoot(): string {
  loadEnv()
  return process.env.DEFAULT_EPISODE_ROOT ?? DEFAULT_EPISODE_ROOT
}

export function getLogLevel(): string {
  loadEnv()
  return process.env.IMPORTER_LOG_LEVEL ?? 'info'
}
