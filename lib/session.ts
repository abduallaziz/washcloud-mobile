import AsyncStorage from '@react-native-async-storage/async-storage'
import { User } from './types'

export interface Session {
  user: User
  tenant_id: string
  tenant_name: string
  tenant_slug: string
  branch_id?: string
  access_token: string   
  refresh_token?: string
}

export async function saveSession(session: Session) {
  await AsyncStorage.setItem('washcloud_session', JSON.stringify(session))
}

export async function getSession(): Promise<Session | null> {
  try {
    const raw = await AsyncStorage.getItem('washcloud_session')
    if (!raw) return null
    return JSON.parse(raw)
  } catch { return null }
}

export async function clearSession() {
  await AsyncStorage.removeItem('washcloud_session')
}