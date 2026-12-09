import {
  isSupabaseConfigured,
  getCurrentSession,
  getCurrentUser,
  signUp,
  signIn,
  signOut
} from '../services/supabaseClient'
import { SyncEngine } from '../repository/syncEngine'
import { handleTrusted } from './trustedIpc'

export function registerAuthHandlers(): void {
  handleTrusted('auth:is-configured', () => isSupabaseConfigured())
  handleTrusted('auth:get-session', () => getCurrentSession())
  handleTrusted('auth:get-user', () => getCurrentUser())
  handleTrusted('auth:sign-up', (_event, email: string, password: string) =>
    signUp(email, password)
  )
  handleTrusted('auth:sign-in', (_event, email: string, password: string) =>
    signIn(email, password)
  )
  handleTrusted('auth:sign-out', () => signOut())

  handleTrusted('sync:upload-local', () => SyncEngine.uploadLocalToCloud())
  handleTrusted('sync:pull-cloud', () => SyncEngine.pullCloudToLocal())
  handleTrusted('sync:check-cloud-has-data', () => SyncEngine.checkCloudHasData())
  handleTrusted('sync:get-cloud-saved-at', () => SyncEngine.getCloudSavedAt())
}
