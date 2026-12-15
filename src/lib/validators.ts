export function validCPF(v: string) {
  const c = v.replace(/\D/g, '')
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false
  const calc = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r }
  return calc(9) === +c[9] && calc(10) === +c[10]
}
export function validCNPJ(v: string) {
  const c = v.replace(/\D/g, '')
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false
  const calc = (n: number) => { const w = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; let s = 0; for (let i = 0; i < n; i++) s += +c[i] * w[i]; const r = s % 11; return r < 2 ? 0 : 11 - r }
  return calc(12) === +c[12] && calc(13) === +c[13]
}
export function maskCPF(v: string) {
  return v.replace(/\D/g, '').slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}
export function maskCNPJ(v: string) {
  return v.replace(/\D/g, '').slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2')
}
export function validIBAN(v: string) {
  const s = v.replace(/\s/g, '').toUpperCase()
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false
  const r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55))
  let m = 0
  for (const d of r) m = (m * 10 + +d) % 97
  return m === 1
}
export function validAddress(asset: string, network: string, addr: string) {
  if (!addr) return false
  if (network.startsWith('Tron')) return /^T[A-Za-z0-9]{25,40}$/.test(addr)
  if (network === 'Bitcoin') return /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{20,62}$/.test(addr)
  if (network === 'Lightning') return /^ln(bc|tb)[a-z0-9]{20,}$/i.test(addr)
  if (network === 'Solana') return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr)
  if (network === 'Liquid Network') return /^(lq1|ex1|VJL|H)[a-zA-Z0-9]{20,90}$/.test(addr)
  return /^0x[a-fA-F0-9]{40}$/.test(addr)
}
/** generate a demo valid CPF */
export function genCPF() {
  const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10))
  const d = (arr: number[]) => { const s = arr.reduce((a, v, i) => a + v * (arr.length + 1 - i), 0); const r = (s * 10) % 11; return r === 10 ? 0 : r }
  n.push(d(n)); n.push(d(n))
  return maskCPF(n.join(''))
}
export function genCNPJ() {
  const n = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).concat([0, 0, 0, 1])
  const calc = (arr: number[]) => { const w = arr.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = arr.reduce((a, v, i) => a + v * w[i], 0); const r = s % 11; return r < 2 ? 0 : 11 - r }
  n.push(calc(n)); n.push(calc(n))
  return maskCNPJ(n.join(''))
}
