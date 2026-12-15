import { useSyncExternalStore } from 'react'
import { audit, findUser, getDB, mutate, patchUser, uid, fakeIp } from './store'
import { deviceFingerprint, deviceLabel, makeCredential, verifyCredential, verifyTotp } from './crypto'
import type { User } from './types'
import { scoreOnboarding, screenName } from './compliance'

const SKEY = 'veltra.session'
export const IDLE_LOCK_MS = 5 * 60_000
export const MAX_ATTEMPTS = 5
type Session = { userId: string; startedAt: number; lastActive: number; locked: boolean; device: string; impersonatedBy?: string }

let session: Session | null = (() => { try { return JSON.parse(sessionStorage.getItem(SKEY) || 'null') } catch { return null } })()
const ls = new Set<() => void>()
function save(s: Session | null) {
  session = s
  if (s) sessionStorage.setItem(SKEY, JSON.stringify(s)); else sessionStorage.removeItem(SKEY)
  ls.forEach((l) => l())
}
export function useSession() {
  return useSyncExternalStore((l) => { ls.add(l); return () => ls.delete(l) }, () => session)
}
export const getSession = () => session

function secEvent(u: User, type: string, detail: string) {
  return { security: [{ id: uid('sec'), ts: Date.now(), type, detail, ip: fakeIp(u.email + deviceFingerprint()) }, ...u.security].slice(0, 100) }
}

export type LoginResult = { ok: true; needs2FA?: boolean; userId: string } | { ok: false; error: string; remaining?: number }

export function checkPassword(email: string, password: string): LoginResult {
  const d = getDB()
  const u = d.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
  if (!u) return { ok: false, error: 'auth.invalid' }
  if (u.lockedUntil && u.lockedUntil > Date.now()) return { ok: false, error: 'auth.locked' }
  if (u.status === 'closed') return { ok: false, error: 'auth.closed' }
  if (!verifyCredential(password, u.password)) {
    const fails = u.failedLogins + 1
    mutate((dd) => {
      patchUser(dd, u.id, (x) => ({ failedLogins: fails, lockedUntil: fails >= MAX_ATTEMPTS ? Date.now() + 15 * 60_000 : undefined, ...secEvent(x, 'LOGIN_FAILED', `Failed password attempt ${fails}/${MAX_ATTEMPTS}`) }))
      audit(dd, u.email, 'LOGIN_FAILED', u.id, `attempt ${fails}`)
    })
    return { ok: false, error: fails >= MAX_ATTEMPTS ? 'auth.locked' : 'auth.invalid', remaining: Math.max(0, MAX_ATTEMPTS - fails) }
  }
  if (u.twoFA && u.totpSecret) return { ok: true, needs2FA: true, userId: u.id }
  completeLogin(u.id)
  return { ok: true, userId: u.id }
}

export async function check2FA(userId: string, code: string) {
  const u = findUser(getDB(), userId)
  if (!u?.totpSecret) return false
  const ok = await verifyTotp(u.totpSecret, code)
  if (ok) completeLogin(userId)
  else mutate((dd) => patchUser(dd, userId, (x) => secEvent(x, '2FA_FAILED', 'Invalid TOTP code')))
  return ok
}

export function completeLogin(userId: string, impersonatedBy?: string) {
  const fp = deviceFingerprint()
  mutate((d) => {
    patchUser(d, userId, (u) => {
      const known = u.devices.find((x) => x.id === fp)
      const devices = known ? u.devices.map((x) => (x.id === fp ? { ...x, lastSeen: Date.now() } : x)) : [{ id: fp, label: deviceLabel(), firstSeen: Date.now(), lastSeen: Date.now(), trusted: false, ip: fakeIp(fp) }, ...u.devices]
      return { failedLogins: 0, lockedUntil: undefined, devices, ...secEvent(u, impersonatedBy ? 'IMPERSONATION' : known ? 'LOGIN' : 'NEW_DEVICE_LOGIN', impersonatedBy ? `Support session by ${impersonatedBy}` : known ? deviceLabel() : `New device: ${deviceLabel()}`) }
    })
    audit(d, impersonatedBy ?? findUser(d, userId)!.email, impersonatedBy ? 'IMPERSONATE' : 'LOGIN', userId, deviceLabel())
  })
  save({ userId, startedAt: Date.now(), lastActive: Date.now(), locked: false, device: fp, impersonatedBy })
}

export function logout() {
  if (session) mutate((d) => audit(d, findUser(d, session!.userId)?.email ?? '?', 'LOGOUT', session!.userId))
  save(null)
}
export function touch() { if (session && !session.locked) { session.lastActive = Date.now(); sessionStorage.setItem(SKEY, JSON.stringify(session)) } }
export function lock() { if (session) save({ ...session, locked: true }) }
export function unlock(pin: string) {
  if (!session) return false
  const u = findUser(getDB(), session.userId)
  if (u && verifyCredential(pin, u.pin)) { save({ ...session, locked: false, lastActive: Date.now() }); return true }
  return false
}
export function verifyPin(pin: string) {
  const u = findUser(getDB(), session?.userId)
  return !!u && verifyCredential(pin, u.pin)
}

export function passwordStrength(p: string) {
  let s = 0
  if (p.length >= 8) s++
  if (p.length >= 12) s++
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++
  if (/\d/.test(p)) s++
  if (/[^A-Za-z0-9]/.test(p)) s++
  return Math.min(4, s)
}

export function signup(data: { name: string; email: string; phone: string; country: string; password: string; pin: string; type: 'individual' | 'business'; businessName?: string }) {
  const d = getDB()
  if (d.users.some((u) => u.email.toLowerCase() === data.email.toLowerCase())) throw new Error('auth.emailTaken')
  const id = uid('usr')
  const tagBase = data.name.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '').slice(0, 10) || 'user'
  mutate((dd) => {
    const hits = screenName(data.name, dd.rules.sanctionsList)
    const sc = scoreOnboarding({ country: data.country, pep: false, sanctionsHits: hits.length, adverse: 0, docOk: true }, dd.rules)
    dd.users.push({
      id, type: data.type, name: data.name, email: data.email.trim(), phone: data.phone, country: data.country, tag: tagBase + Math.floor(Math.random() * 999),
      password: makeCredential(data.password), pin: makeCredential(data.pin), role: data.type === 'business' ? 'merchant' : 'customer', status: 'pending', tier: 'standard',
      kycStatus: 'none', kycLevel: 0, riskScore: sc.score, riskLevel: sc.level, pep: false, createdAt: Date.now(), twoFA: false, failedLogins: 0, devices: [], security: [], whitelist: [], pixKeys: [],
      businessName: data.businessName,
    })
    audit(dd, data.email, 'SIGNUP', id, `${data.type} · ${data.country}`)
  })
  completeLogin(id)
  return id
}
