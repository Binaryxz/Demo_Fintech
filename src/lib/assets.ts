export const FIATS = ['BRL', 'USD', 'EUR', 'GBP', 'CNY', 'JPY', 'CHF', 'MXN', 'ARS', 'CAD'] as const
export const CRYPTOS = ['BTC', 'ETH', 'SOL', 'USDT', 'USDC', 'DEPIX'] as const
export type Fiat = (typeof FIATS)[number]
export type Crypto = (typeof CRYPTOS)[number]
export type Asset = Fiat | Crypto

export const isCrypto = (a: string): a is Crypto => (CRYPTOS as readonly string[]).includes(a)
export const isFiat = (a: string): a is Fiat => (FIATS as readonly string[]).includes(a)

export const ASSET_META: Record<Asset, { name: string; flag?: string; symbol: string; decimals: number; color: string }> = {
  BRL: { name: 'Real brasileiro', flag: '🇧🇷', symbol: 'R$', decimals: 2, color: '#22c55e' },
  USD: { name: 'US Dollar', flag: '🇺🇸', symbol: '$', decimals: 2, color: '#60a5fa' },
  EUR: { name: 'Euro', flag: '🇪🇺', symbol: '€', decimals: 2, color: '#818cf8' },
  GBP: { name: 'British Pound', flag: '🇬🇧', symbol: '£', decimals: 2, color: '#f472b6' },
  CNY: { name: '人民币 Yuan', flag: '🇨🇳', symbol: '¥', decimals: 2, color: '#ef4444' },
  JPY: { name: 'Japanese Yen', flag: '🇯🇵', symbol: '¥', decimals: 0, color: '#d06978' },
  CHF: { name: 'Swiss Franc', flag: '🇨🇭', symbol: 'CHF ', decimals: 2, color: '#f87171' },
  MXN: { name: 'Peso mexicano', flag: '🇲🇽', symbol: 'MX$', decimals: 2, color: '#34d399' },
  ARS: { name: 'Peso argentino', flag: '🇦🇷', symbol: 'AR$', decimals: 2, color: '#7dd3fc' },
  CAD: { name: 'Canadian Dollar', flag: '🇨🇦', symbol: 'C$', decimals: 2, color: '#fca5a5' },
  BTC: { name: 'Bitcoin', symbol: '₿', decimals: 8, color: '#f7931a' },
  ETH: { name: 'Ethereum', symbol: 'Ξ', decimals: 6, color: '#8c8cff' },
  SOL: { name: 'Solana', symbol: '◎', decimals: 4, color: '#14f195' },
  USDT: { name: 'Tether USD', symbol: '₮', decimals: 2, color: '#26a17b' },
  USDC: { name: 'USD Coin', symbol: '$', decimals: 2, color: '#2775ca' },
  DEPIX: { name: 'DePix (BRL stable)', symbol: 'D₱', decimals: 2, color: '#6fbafc' },
}

export const NETWORKS: Record<Crypto, string[]> = {
  BTC: ['Bitcoin', 'Lightning'],
  ETH: ['Ethereum', 'Arbitrum', 'Base'],
  SOL: ['Solana'],
  USDT: ['Tron (TRC-20)', 'Ethereum (ERC-20)', 'Polygon', 'Solana'],
  USDC: ['Ethereum (ERC-20)', 'Base', 'Polygon', 'Solana'],
  DEPIX: ['Liquid Network'],
}

export const COUNTRIES = [
  ['BR', 'Brasil'], ['US', 'United States'], ['PT', 'Portugal'], ['ES', 'España'], ['CN', '中国'], ['AR', 'Argentina'],
  ['MX', 'México'], ['GB', 'United Kingdom'], ['DE', 'Deutschland'], ['FR', 'France'], ['CH', 'Schweiz'], ['JP', '日本'],
  ['CA', 'Canada'], ['CO', 'Colombia'], ['CL', 'Chile'], ['UY', 'Uruguay'], ['AE', 'UAE'], ['SG', 'Singapore'],
  ['IR', 'Iran'], ['KP', 'North Korea'], ['RU', 'Russia'], ['SY', 'Syria'], ['VE', 'Venezuela'], ['MM', 'Myanmar'],
] as const
export const countryName = (c: string) => COUNTRIES.find((x) => x[0] === c)?.[1] ?? c
