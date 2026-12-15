// Security primitives (demo). Synchronous SHA-256 for credential hashing with salt + key stretching,
// plus RFC 6238 TOTP via WebCrypto HMAC-SHA1 (works with real authenticator apps).

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

export function sha256(msg: string): string {
  const bytes = new TextEncoder().encode(msg)
  const l = bytes.length
  const withPad = ((l + 9 + 63) >> 6) << 6
  const buf = new Uint8Array(withPad)
  buf.set(bytes)
  buf[l] = 0x80
  const dv = new DataView(buf.buffer)
  dv.setUint32(withPad - 4, (l * 8) >>> 0)
  dv.setUint32(withPad - 8, Math.floor((l * 8) / 2 ** 32))
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19])
  const W = new Uint32Array(64)
  for (let off = 0; off < withPad; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4)
    for (let i = 16; i < 64; i++) {
      const a = W[i - 15], b = W[i - 2]
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10)
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, h] = H
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))
      const ch = (e & f) ^ (~e & g)
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))
      const mj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + mj) >>> 0
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h
  }
  return Array.from(H).map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('')
}

export function randomHex(n = 16) {
  const a = new Uint8Array(n)
  crypto.getRandomValues(a)
  return Array.from(a).map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Salted, stretched hash (demo of PBKDF-style hardening). */
export function hashSecret(secret: string, salt: string, rounds = 300): string {
  let h = sha256(salt + ':' + secret)
  for (let i = 0; i < rounds; i++) h = sha256(h + salt)
  return h
}

export function makeCredential(secret: string) {
  const salt = randomHex(12)
  return `${salt}$${hashSecret(secret, salt)}`
}

export function verifyCredential(secret: string, stored: string) {
  const [salt, hash] = stored.split('$')
  const calc = hashSecret(secret, salt)
  // constant-time compare
  let diff = calc.length ^ hash.length
  for (let i = 0; i < calc.length; i++) diff |= calc.charCodeAt(i) ^ (hash.charCodeAt(i) || 0)
  return diff === 0
}

// ---------- TOTP (RFC 6238) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export function randomBase32(len = 32) {
  const a = new Uint8Array(len)
  crypto.getRandomValues(a)
  return Array.from(a).map((b) => B32[b % 32]).join('')
}
function base32Decode(s: string) {
  const clean = s.replace(/=+$/, '').toUpperCase()
  let bits = 0, value = 0
  const out: number[] = []
  for (const ch of clean) {
    const idx = B32.indexOf(ch)
    if (idx < 0) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8 }
  }
  return new Uint8Array(out)
}
export async function totp(secret: string, step = 30, at = Date.now()) {
  const counter = Math.floor(at / 1000 / step)
  const msg = new ArrayBuffer(8)
  const dv = new DataView(msg)
  dv.setUint32(0, Math.floor(counter / 2 ** 32))
  dv.setUint32(4, counter >>> 0)
  const key = await crypto.subtle.importKey('raw', base32Decode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg))
  const o = sig[sig.length - 1] & 0xf
  const code = (((sig[o] & 0x7f) << 24) | (sig[o + 1] << 16) | (sig[o + 2] << 8) | sig[o + 3]) % 1_000_000
  return code.toString().padStart(6, '0')
}
export async function verifyTotp(secret: string, code: string) {
  const now = Date.now()
  for (const drift of [-30_000, 0, 30_000]) if ((await totp(secret, 30, now + drift)) === code) return true
  return false
}

export function fakeTxHash(prefix = '0x') {
  return prefix + randomHex(32)
}

/** Device fingerprint (demo, non-tracking): hash of stable browser traits. */
export function deviceFingerprint() {
  const n = navigator
  return sha256([n.userAgent, n.language, screen.width, screen.height, Intl.DateTimeFormat().resolvedOptions().timeZone].join('|')).slice(0, 16)
}
export function deviceLabel() {
  const ua = navigator.userAgent
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown'
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  return `${br} · ${os}`
}
