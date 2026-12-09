import { app, safeStorage } from 'electron'
import { join } from 'node:path'
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { createClient, SupabaseClient, Session } from '@supabase/supabase-js'
import type { AuthResponse, AuthSession, AuthUser } from '@shared/types'
import { createLogger } from '../lib/logger'

const logger = createLogger('supabase')

declare const __SUPABASE_URL__: string
declare const __SUPABASE_ANON_KEY__: string
declare const __IS_DEV_CLOUD__: boolean

export function isDevCloudConfigured(): boolean {
  return typeof __IS_DEV_CLOUD__ !== 'undefined' ? __IS_DEV_CLOUD__ : false
}

function resolveSessionFilePath(): string {
  const filename = !app.isPackaged ? 'supabase-auth.dev.json' : 'supabase-auth.json'
  return join(app.getPath('userData'), filename)
}

function getSupabaseConfig(): { url: string; anonKey: string } {
  let url =
    (typeof __SUPABASE_URL__ !== 'undefined' && __SUPABASE_URL__) ||
    process.env.VITE_SUPABASE_URL ||
    ''
  let anonKey =
    (typeof __SUPABASE_ANON_KEY__ !== 'undefined' && __SUPABASE_ANON_KEY__) ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''

  if (!url || !anonKey) {
    try {
      const rootEnvPath = join(process.cwd(), '.env')
      if (existsSync(rootEnvPath)) {
        const lines = readFileSync(rootEnvPath, 'utf-8').split(/\r?\n/)
        for (const line of lines) {
          const trimmed = line.trim()
          if (trimmed.startsWith('#') || !trimmed.includes('=')) continue
          const [key, ...rest] = trimmed.split('=')
          const value = rest.join('=').trim()
          if (key.trim() === 'VITE_SUPABASE_URL' && !url) {
            url = value
          }
          if (key.trim() === 'VITE_SUPABASE_ANON_KEY' && !anonKey) {
            anonKey = value
          }
        }
      }
    } catch (err) {
      logger.error('Failed to read .env file directly:', err)
    }
  }

  return { url, anonKey }
}

// 세션 파일에는 액세스·리프레시 토큰이 들어 있어 OS 보안 저장소(safeStorage, Windows는 DPAPI)로 암호화한다.
// 암호화를 쓸 수 없는 환경이면 예전처럼 평문으로 저장한다. 예전 평문 파일은 처음 읽을 때 암호문으로 바꾼다.
const ENCRYPTED_PREFIX = 'enc:v1:'

function readSessionData(): { data: Record<string, string>; isPlain: boolean } {
  const sessionPath = resolveSessionFilePath()
  if (!existsSync(sessionPath)) return { data: {}, isPlain: false }
  const raw = readFileSync(sessionPath, 'utf-8')
  if (raw.startsWith(ENCRYPTED_PREFIX)) {
    const json = safeStorage.decryptString(
      Buffer.from(raw.slice(ENCRYPTED_PREFIX.length), 'base64')
    )
    return { data: JSON.parse(json), isPlain: false }
  }
  return { data: JSON.parse(raw), isPlain: true }
}

function writeSessionData(data: Record<string, string>): void {
  const sessionPath = resolveSessionFilePath()
  if (Object.keys(data).length === 0) {
    if (existsSync(sessionPath)) unlinkSync(sessionPath)
    return
  }
  const json = JSON.stringify(data)
  const content = safeStorage.isEncryptionAvailable()
    ? ENCRYPTED_PREFIX + safeStorage.encryptString(json).toString('base64')
    : json
  writeFileSync(sessionPath, content, 'utf-8')
}

// Electron Main 프로세스용 파일 기반 세션 스토리지 어댑터
const fileAuthStorage = {
  getItem: (key: string): string | null => {
    try {
      const { data, isPlain } = readSessionData()
      if (isPlain && safeStorage.isEncryptionAvailable()) writeSessionData(data)
      return data[key] ?? null
    } catch {
      return null
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      let data: Record<string, string> = {}
      try {
        data = readSessionData().data
      } catch {
        // 읽을 수 없는 파일(다른 PC에서 복사한 암호문 등)은 새 세션으로 덮어쓴다
      }
      data[key] = value
      writeSessionData(data)
    } catch (err) {
      logger.error('Failed to save auth session:', err)
    }
  },
  removeItem: (key: string): void => {
    try {
      const { data } = readSessionData()
      delete data[key]
      writeSessionData(data)
    } catch (err) {
      logger.error('Failed to remove auth session:', err)
    }
  }
}

let supabaseInstance: SupabaseClient | null = null

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseConfig()
  return Boolean(url && anonKey)
}

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseConfig()
  if (!url || !anonKey) {
    return null
  }

  if (!supabaseInstance) {
    supabaseInstance = createClient(url, anonKey, {
      auth: {
        storage: fileAuthStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false
      }
    })
  }

  return supabaseInstance
}

function mapSession(session: Session | null): AuthSession | null {
  if (!session || !session.user) return null

  const user: AuthUser = {
    id: session.user.id,
    email: session.user.email ?? '',
    createdAt: session.user.created_at
  }

  return {
    user,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at
  }
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  const client = getSupabaseClient()
  if (!client) return null

  try {
    const { data, error } = await client.auth.getSession()
    if (error || !data.session) return null
    return mapSession(data.session)
  } catch (err) {
    logger.error('Failed to get current session:', err)
    return null
  }
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const session = await getCurrentSession()
  return session?.user ?? null
}

function localizeAuthError(errorMessage: string): string {
  const lower = errorMessage.toLowerCase()
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return '이미 가입된 이메일 주소입니다.'
  }
  if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
    return '이메일 또는 비밀번호가 올바르지 않습니다.'
  }
  if (lower.includes('email not confirmed')) {
    return '이메일 인증이 완료되지 않았습니다. 이메일을 확인해 주세요.'
  }
  if (lower.includes('password should be at least')) {
    return '비밀번호는 최소 6자 이상이어야 합니다.'
  }
  if (lower.includes('rate limit')) {
    return '너무 많은 요청이 발생했습니다. 잠시 후 다시 시도해 주세요.'
  }
  if (lower.includes('network') || lower.includes('fetch failed')) {
    return '네트워크 연결을 확인해 주세요.'
  }
  return errorMessage
}

export async function signUp(email: string, password: string): Promise<AuthResponse> {
  const client = getSupabaseClient()
  if (!client) {
    return {
      success: false,
      error: 'Supabase URL 및 API Key가 설정되지 않았습니다. .env 파일을 확인해 주세요.'
    }
  }

  try {
    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password
    })

    if (error) {
      return { success: false, error: localizeAuthError(error.message) }
    }

    if (data.session) {
      return {
        success: true,
        session: mapSession(data.session),
        user: data.session.user
          ? {
              id: data.session.user.id,
              email: data.session.user.email ?? '',
              createdAt: data.session.user.created_at
            }
          : undefined
      }
    }

    // 이메일 확인이 활성화된 경우 session이 null일 수 있음
    return {
      success: true,
      user: data.user
        ? {
            id: data.user.id,
            email: data.user.email ?? '',
            createdAt: data.user.created_at
          }
        : undefined
    }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? localizeAuthError(err.message) : '회원가입 중 오류가 발생했습니다.'
    }
  }
}

export async function signIn(email: string, password: string): Promise<AuthResponse> {
  const client = getSupabaseClient()
  if (!client) {
    return {
      success: false,
      error: 'Supabase URL 및 API Key가 설정되지 않았습니다. .env 파일을 확인해 주세요.'
    }
  }

  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password
    })

    if (error) {
      return { success: false, error: localizeAuthError(error.message) }
    }

    return {
      success: true,
      session: mapSession(data.session),
      user: data.session.user
        ? {
            id: data.session.user.id,
            email: data.session.user.email ?? '',
            createdAt: data.session.user.created_at
          }
        : undefined
    }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? localizeAuthError(err.message) : '로그인 중 오류가 발생했습니다.'
    }
  }
}

export async function signOut(): Promise<{ success: boolean; error?: string }> {
  const client = getSupabaseClient()
  if (!client) return { success: true }

  try {
    const { error } = await client.auth.signOut()
    if (error) return { success: false, error: error.message }
    return { success: true }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : '로그아웃 중 오류가 발생했습니다.'
    }
  }
}
