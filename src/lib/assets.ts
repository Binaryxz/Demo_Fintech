export const FIATS = ['BRL', 'USD', 'EUR', 'GBP', 'AUD', 'NZD', 'SGD', 'HKD', 'JPY', 'CNY', 'INR', 'THB', 'AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'JOD', 'ILS', 'TRY', 'BMD', 'MXN', 'ZAR', 'KES', 'MAD', 'MUR', 'CAD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'KRW', 'PHP', 'MYR', 'IDR', 'COP'] as const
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
  AUD: { name: 'Australian Dollar', flag: '🇦🇺', symbol: 'A$', decimals: 2, color: '#fbbf24' },
  NZD: { name: 'New Zealand Dollar', flag: '🇳🇿', symbol: 'NZ$', decimals: 2, color: '#2dd4bf' },
  SGD: { name: 'Singapore Dollar', flag: '🇸🇬', symbol: 'S$', decimals: 2, color: '#fb7185' },
  HKD: { name: 'Hong Kong Dollar', flag: '🇭🇰', symbol: 'HK$', decimals: 2, color: '#f43f5e' },
  JPY: { name: 'Japanese Yen', flag: '🇯🇵', symbol: '¥', decimals: 0, color: '#d06978' },
  CNY: { name: '人民币 Yuan', flag: '🇨🇳', symbol: '¥', decimals: 2, color: '#ef4444' },
  INR: { name: 'Indian Rupee', flag: '🇮🇳', symbol: '₹', decimals: 2, color: '#fb923c' },
  THB: { name: 'Thai Baht', flag: '🇹🇭', symbol: '฿', decimals: 2, color: '#a78bfa' },
  AED: { name: 'UAE Dirham', flag: '🇦🇪', symbol: 'AED ', decimals: 2, color: '#10b981' },
  SAR: { name: 'Saudi Riyal', flag: '🇸🇦', symbol: 'SAR ', decimals: 2, color: '#16a34a' },
  QAR: { name: 'Qatari Riyal', flag: '🇶🇦', symbol: 'QAR ', decimals: 2, color: '#be123c' },
  KWD: { name: 'Kuwaiti Dinar', flag: '🇰🇼', symbol: 'KWD ', decimals: 3, color: '#059669' },
  BHD: { name: 'Bahraini Dinar', flag: '🇧🇭', symbol: 'BHD ', decimals: 3, color: '#e11d48' },
  OMR: { name: 'Omani Rial', flag: '🇴🇲', symbol: 'OMR ', decimals: 3, color: '#dc2626' },
  JOD: { name: 'Jordanian Dinar', flag: '🇯🇴', symbol: 'JOD ', decimals: 3, color: '#4ade80' },
  ILS: { name: 'Israeli Shekel', flag: '🇮🇱', symbol: '₪', decimals: 2, color: '#3b82f6' },
  TRY: { name: 'Turkish Lira', flag: '🇹🇷', symbol: '₺', decimals: 2, color: '#f87171' },
  BMD: { name: 'Bermudian Dollar', flag: '🇧🇲', symbol: 'BD$', decimals: 2, color: '#93c5fd' },
  MXN: { name: 'Peso mexicano', flag: '🇲🇽', symbol: 'MX$', decimals: 2, color: '#34d399' },
  ZAR: { name: 'South African Rand', flag: '🇿🇦', symbol: 'R ', decimals: 2, color: '#facc15' },
  KES: { name: 'Kenyan Shilling', flag: '🇰🇪', symbol: 'KSh ', decimals: 2, color: '#84cc16' },
  MAD: { name: 'Moroccan Dirham', flag: '🇲🇦', symbol: 'MAD ', decimals: 2, color: '#c084fc' },
  MUR: { name: 'Mauritian Rupee', flag: '🇲🇺', symbol: 'Rs ', decimals: 2, color: '#f9a8d4' },
  CAD: { name: 'Canadian Dollar', flag: '🇨🇦', symbol: 'C$', decimals: 2, color: '#fca5a5' },
  CHF: { name: 'Swiss Franc', flag: '🇨🇭', symbol: 'CHF ', decimals: 2, color: '#f87171' },
  SEK: { name: 'Swedish Krona', flag: '🇸🇪', symbol: 'kr ', decimals: 2, color: '#60a5fa' },
  NOK: { name: 'Norwegian Krone', flag: '🇳🇴', symbol: 'kr ', decimals: 2, color: '#ef4444' },
  DKK: { name: 'Danish Krone', flag: '🇩🇰', symbol: 'kr ', decimals: 2, color: '#fb7185' },
  PLN: { name: 'Polish Złoty', flag: '🇵🇱', symbol: 'zł ', decimals: 2, color: '#f43f5e' },
  CZK: { name: 'Czech Koruna', flag: '🇨🇿', symbol: 'Kč ', decimals: 2, color: '#38bdf8' },
  HUF: { name: 'Hungarian Forint', flag: '🇭🇺', symbol: 'Ft ', decimals: 0, color: '#22c55e' },
  KRW: { name: 'South Korean Won', flag: '🇰🇷', symbol: '₩', decimals: 0, color: '#818cf8' },
  PHP: { name: 'Philippine Peso', flag: '🇵🇭', symbol: '₱', decimals: 2, color: '#fbbf24' },
  MYR: { name: 'Malaysian Ringgit', flag: '🇲🇾', symbol: 'RM ', decimals: 2, color: '#facc15' },
  IDR: { name: 'Indonesian Rupiah', flag: '🇮🇩', symbol: 'Rp ', decimals: 0, color: '#dc2626' },
  COP: { name: 'Peso colombiano', flag: '🇨🇴', symbol: 'COL$', decimals: 0, color: '#eab308' },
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
  USDT: ['Tron (TRC-20)', 'Ethereum (ERC-20)', 'BNB Smart Chain (BEP-20)', 'Solana', 'Polygon'],
  USDC: ['Ethereum (ERC-20)', 'Solana', 'Base', 'Polygon', 'BNB Smart Chain (BEP-20)', 'Arbitrum', 'Stellar'],
  DEPIX: ['Liquid Network'],
}

export const COUNTRIES = [
  ['BR', 'Brasil'], ['US', 'United States'], ['PT', 'Portugal'], ['ES', 'España'], ['CN', '中国'], ['AR', 'Argentina'],
  ['MX', 'México'], ['GB', 'United Kingdom'], ['DE', 'Deutschland'], ['FR', 'France'], ['CH', 'Schweiz'], ['JP', '日本'],
  ['CA', 'Canada'], ['CO', 'Colombia'], ['CL', 'Chile'], ['UY', 'Uruguay'], ['AE', 'UAE'], ['SG', 'Singapore'], ['AU', 'Australia'], ['NZ', 'New Zealand'], ['HK', 'Hong Kong'], ['IN', 'India'],
  ['TH', 'Thailand'], ['SA', 'Saudi Arabia'], ['QA', 'Qatar'], ['KW', 'Kuwait'], ['BH', 'Bahrain'], ['OM', 'Oman'], ['JO', 'Jordan'],
  ['IL', 'Israel'], ['TR', 'Türkiye'], ['BM', 'Bermuda'], ['ZA', 'South Africa'], ['KE', 'Kenya'], ['MA', 'Morocco'], ['MU', 'Mauritius'],
  ['SE', 'Sverige'], ['NO', 'Norge'], ['DK', 'Danmark'], ['PL', 'Polska'], ['CZ', 'Česko'], ['HU', 'Magyarország'], ['KR', '대한민국'],
  ['PH', 'Philippines'], ['MY', 'Malaysia'], ['ID', 'Indonesia'],
  ['IR', 'Iran'], ['KP', 'North Korea'], ['RU', 'Russia'], ['SY', 'Syria'], ['VE', 'Venezuela'], ['MM', 'Myanmar'],
] as const
export const countryName = (c: string) => COUNTRIES.find((x) => x[0] === c)?.[1] ?? c
