// Jurisdiction-specific regulatory frameworks (Brazil, European Union, Germany, United Kingdom, United States) + FATF baseline.
// Simulated: thresholds and controls reflect the public frameworks but this is NOT legal advice.

export type Jur = 'BR' | 'EU' | 'DE' | 'GB' | 'US' | 'INTL'

export const EU_COUNTRIES = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE']

export function jurisdictionOf(country: string): Jur {
  if (country === 'BR') return 'BR'
  if (country === 'US') return 'US'
  if (country === 'GB') return 'GB'
  if (country === 'DE') return 'DE'
  if (EU_COUNTRIES.includes(country)) return 'EU'
  return 'INTL'
}
/** Germany is an EU member state: EU single rulebook applies on top of national law (GwG, KWG, ZAG). */
export const isEUJur = (j: Jur) => j === 'EU' || j === 'DE'

export type ReportType =
  | 'COAF_COS' | 'COAF_COE' | 'RFB_IN1888' | 'BCB_MED'
  | 'FINCEN_SAR' | 'FINCEN_CTR' | 'OFAC_BLOCKED' | 'FATCA_8966'
  | 'EU_STR' | 'EU_TFR_MISSING' | 'DAC8' | 'FIU_STR'
  | 'UK_SAR' | 'UK_DAML' | 'UK_OFSI' | 'UK_CARF'
  | 'DE_VERDACHT' | 'DE_TRANSPARENZ' | 'DE_BAFIN_KRYPTO'

export const REPORT_META: Record<ReportType, { jur: Jur; name: string; agency: string; deadline: string }> = {
  COAF_COS: { jur: 'BR', name: 'Comunicação de Operação Suspeita (COS)', agency: 'COAF · SISCOAF', deadline: '24h after decision' },
  COAF_COE: { jur: 'BR', name: 'Comunicação de Operação em Espécie (COE ≥ R$ 50k)', agency: 'COAF · SISCOAF', deadline: 'D+1' },
  RFB_IN1888: { jur: 'BR', name: 'IN RFB 1.888/2019 — crypto operations (DeCripto)', agency: 'Receita Federal', deadline: 'Monthly' },
  BCB_MED: { jur: 'BR', name: 'PIX MED — Mecanismo Especial de Devolução', agency: 'Banco Central (DICT)', deadline: '80 days' },
  FINCEN_SAR: { jur: 'US', name: 'Suspicious Activity Report (SAR)', agency: 'FinCEN · BSA E-Filing', deadline: '30 days' },
  FINCEN_CTR: { jur: 'US', name: 'Currency Transaction Report (CTR > $10,000)', agency: 'FinCEN · BSA E-Filing', deadline: '15 days' },
  OFAC_BLOCKED: { jur: 'US', name: 'OFAC Blocked / Rejected Transaction Report', agency: 'U.S. Treasury · OFAC', deadline: '10 business days' },
  FATCA_8966: { jur: 'US', name: 'FATCA Form 8966 (US persons)', agency: 'IRS', deadline: 'Annual' },
  EU_STR: { jur: 'EU', name: 'Suspicious Transaction Report (AMLR art. 69)', agency: 'National FIU · goAML', deadline: 'Without delay' },
  EU_TFR_MISSING: { jur: 'EU', name: 'TFR 2023/1113 — missing/incomplete info', agency: 'Competent authority', deadline: 'Periodic' },
  DAC8: { jur: 'EU', name: 'DAC8 crypto-asset reporting (CARF)', agency: 'Tax authority', deadline: 'Annual' },
  UK_SAR: { jur: 'GB', name: 'Suspicious Activity Report (POCA 2002 s.330 / TA 2000)', agency: 'NCA · UKFIU SAR Portal', deadline: 'As soon as practicable' },
  UK_DAML: { jur: 'GB', name: 'Defence Against Money Laundering (DAML) consent request', agency: 'NCA · UKFIU', deadline: '7 working days notice period' },
  UK_OFSI: { jur: 'GB', name: 'OFSI frozen assets / suspected breach report', agency: 'HM Treasury · OFSI', deadline: 'As soon as practicable' },
  UK_CARF: { jur: 'GB', name: 'Cryptoasset Reporting Framework (CARF) return', agency: 'HMRC', deadline: 'Annual (31 May)' },
  DE_VERDACHT: { jur: 'DE', name: 'Verdachtsmeldung (§ 43 GwG)', agency: 'FIU Deutschland · goAML', deadline: 'Unverzüglich' },
  DE_TRANSPARENZ: { jur: 'DE', name: 'Unstimmigkeitsmeldung Transparenzregister (§ 23a GwG)', agency: 'Bundesanzeiger · Transparenzregister', deadline: 'Unverzüglich' },
  DE_BAFIN_KRYPTO: { jur: 'DE', name: 'Kryptoverwahrung — Meldung nach KWG/MiCA (KMAG)', agency: 'BaFin', deadline: 'Quarterly' },
  FIU_STR: { jur: 'INTL', name: 'Suspicious Transaction Report', agency: 'Local FIU', deadline: 'Without delay' },
}

export interface JurProfile {
  code: Jur
  name: string
  flag: string
  regulators: string[]
  licenses: string[]
  laws: { ref: string; desc: string }[]
  thresholds: { k: string; v: string }[]
  kyc: string[]
  controls: { id: string; name: string; status: 'active' | 'partial' | 'manual' }[]
  privacy: string
  sarAgency: ReportType
}

export const JURISDICTIONS: Record<Exclude<Jur, 'INTL'>, JurProfile> = {
  GB: {
    code: 'GB', name: 'United Kingdom', flag: '🇬🇧',
    regulators: ['Financial Conduct Authority (FCA)', 'Payment Systems Regulator (PSR)', 'Bank of England / PRA', 'National Crime Agency (NCA · UKFIU)', 'HM Treasury · OFSI', 'HMRC', "Information Commissioner's Office (ICO)", 'Financial Ombudsman Service (FOS)'],
    licenses: ['Authorised Electronic Money Institution (EMRs 2011)', 'FCA cryptoasset registration (MLRs 2017, reg. 14A)', 'Consumer credit permission (FSMA 2000 / CONC)', 'Direct participant — Faster Payments & Bacs (sponsor bank for CHAPS)'],
    laws: [
      { ref: 'MLRs 2017 (as amended 2022)', desc: 'Money Laundering Regulations: CDD/EDD, risk assessment, crypto Travel Rule (Part 7A)' },
      { ref: 'Proceeds of Crime Act 2002 (POCA)', desc: 'Failure-to-disclose offences; SARs and DAML consent regime' },
      { ref: 'Terrorism Act 2000 / Sanctions & AML Act 2018', desc: 'Terrorist financing; UK sanctions regimes (OFSI)' },
      { ref: 'Electronic Money Regulations 2011 + PSRs 2017', desc: 'Safeguarding, SCA, complaints (DISP), Confirmation of Payee' },
      { ref: 'PSR SD 19 — APP fraud reimbursement', desc: 'Mandatory reimbursement of APP scams up to £85,000 (50/50 sending/receiving PSP)' },
      { ref: 'FCA Consumer Duty (PRIN 2A)', desc: 'Good outcomes for retail customers; fair value; vulnerable customers' },
      { ref: 'FSMA 2000 Financial Promotions (COBS 4.12A)', desc: 'Cryptoasset promotions: risk warnings, 24h cooling-off, appropriateness test' },
      { ref: 'UK GDPR + Data Protection Act 2018', desc: 'Data protection; ICO oversight' },
      { ref: 'Economic Crime & Corporate Transparency Act 2023', desc: 'Failure to prevent fraud; Companies House identity verification' },
    ],
    thresholds: [
      { k: 'Crypto Travel Rule', v: '≥ €1,000 (full data) · below: name + account' }, { k: 'Occasional transaction CDD', v: '≥ €15,000 · transfers ≥ €1,000' },
      { k: 'APP fraud reimbursement cap', v: '£85,000 per claim' }, { k: 'DAML moratorium', v: '7 working days + 31 days' },
      { k: 'SCA exemption (contactless)', v: '< £100 single · £300 cumulative' }, { k: 'Record retention', v: '5 years' },
    ],
    kyc: ['Government ID + liveness (JMLSG Part I ch. 5)', 'Proof of UK address / electoral roll check', 'National Insurance no. (credit) / Tax residency (CRS)', 'PEP + RCA (domestic PEPs lower risk, MLRs reg. 35)', 'UK sanctions list (OFSI consolidated) screening', 'Companies House + PSC register ≥ 25% (KYB)', 'Crypto: appropriateness test + 24h cooling-off'],
    controls: [
      { id: 'UK_COP', name: 'Confirmation of Payee on FPS/CHAPS', status: 'active' },
      { id: 'UK_APP', name: 'APP scam risk scoring + reimbursement workflow', status: 'active' },
      { id: 'UK_SAR', name: 'SAR / DAML to NCA via SAR Portal', status: 'active' },
      { id: 'UK_OFSI', name: 'OFSI consolidated list real-time screening', status: 'active' },
      { id: 'UK_TRAVEL', name: 'MLRs Part 7A crypto Travel Rule', status: 'active' },
      { id: 'UK_FINPROM', name: 'Crypto financial promotions (cooling-off)', status: 'active' },
      { id: 'UK_DUTY', name: 'Consumer Duty outcome monitoring', status: 'partial' },
      { id: 'UK_CARF', name: 'HMRC CARF reporting', status: 'partial' },
    ],
    privacy: 'UK GDPR / DPA 2018', sarAgency: 'UK_SAR',
  },
  DE: {
    code: 'DE', name: 'Deutschland', flag: '🇩🇪',
    regulators: ['BaFin (Bundesanstalt für Finanzdienstleistungsaufsicht)', 'Deutsche Bundesbank', 'FIU Deutschland (Zoll)', 'Bundeszentralamt für Steuern (BZSt)', 'Landesdatenschutzbehörden (DSGVO)', 'EBA / ESMA / AMLA (EU level)'],
    licenses: ['E-Geld-Institut (§ 11 ZAG)', 'Kryptowerte-Dienstleister — MiCA-Zulassung via KMAG', 'Kryptoverwahrgeschäft (§ 1 Abs. 1a Nr. 6 KWG)', 'SEPA / SEPA Instant Teilnehmer (Instant Payments Regulation)'],
    laws: [
      { ref: 'Geldwäschegesetz (GwG)', desc: 'Sorgfaltspflichten, Risikoanalyse, Verdachtsmeldung § 43, Geldwäschebeauftragter' },
      { ref: 'Kreditwesengesetz (KWG) + KMAG', desc: 'Erlaubnispflicht Kryptoverwahrung; MiCA-Ausführungsgesetz (Kryptomärkteaufsichtsgesetz)' },
      { ref: 'Zahlungsdiensteaufsichtsgesetz (ZAG)', desc: 'Umsetzung PSD2; Sicherungsanforderungen für E-Geld' },
      { ref: 'EU TFR 2023/1113 (ersetzt KryptoWTransferV)', desc: 'Travel Rule für Kryptowerte, Prüfung selbstverwalteter Wallets > €1.000' },
      { ref: 'BaFin MaRisk / BAIT → DORA', desc: 'Risikomanagement und IT-Sicherheit' },
      { ref: '§ 10 Abs. 3 GwG · Bargeld', desc: 'Identifizierung bei Bargeld ≥ €10.000 (Edelmetalle ≥ €2.000)' },
      { ref: 'Transparenzregister (§§ 18–26a GwG)', desc: 'Wirtschaftlich Berechtigte; Unstimmigkeitsmeldung' },
      { ref: 'DSGVO + BDSG', desc: 'Datenschutz; Datenschutzbeauftragter' },
      { ref: 'DAC8 / KStTG-Umsetzung', desc: 'Steuerliche Meldung von Kryptowerte-Transaktionen an das BZSt' },
    ],
    thresholds: [
      { k: 'Bargeld-Identifizierung (GwG)', v: '≥ €10.000' }, { k: 'Krypto Travel Rule', v: '€0 — alle Transfers' },
      { k: 'Selbstverwaltete Wallet — Prüfung', v: '> €1.000' }, { k: 'Gelegentliche Transaktion', v: '≥ €15.000 · Transfers ≥ €1.000' },
      { k: 'Verdachtsmeldung', v: 'Betragsunabhängig, unverzüglich' }, { k: 'Aufbewahrung', v: '5 Jahre (bis 10 Jahre)' },
    ],
    kyc: ['Ausweis / Reisepass (§ 12 GwG)', 'VideoIdent (BaFin-Rundschreiben 3/2017) oder eID / PostIdent', 'Steuer-ID + Steuerliche Ansässigkeit (CRS/DAC8)', 'PEP-Prüfung + Familienangehörige', 'Herkunft der Mittel (verstärkte Sorgfalt)', 'Transparenzregister-Abgleich ≥ 25 % (KYB)', 'SCHUFA-Auskunft (nur Kreditprodukte)'],
    controls: [
      { id: 'DE_GWG', name: 'Verdachtsmeldung an FIU über goAML', status: 'active' },
      { id: 'DE_VIDEOIDENT', name: 'VideoIdent nach BaFin-Rundschreiben', status: 'active' },
      { id: 'DE_CASH', name: 'Bargeld ≥ €10.000 Identifizierung', status: 'active' },
      { id: 'EU_TFR', name: 'TFR Daten bei jedem Kryptotransfer', status: 'active' },
      { id: 'EU_UNHOSTED', name: 'Wallet-Eigentumsnachweis > €1.000', status: 'active' },
      { id: 'DE_TRANSPARENZ', name: 'Transparenzregister-Unstimmigkeitsmeldung', status: 'active' },
      { id: 'DE_DSGVO', name: 'DSGVO Auskunft / Löschung', status: 'active' },
      { id: 'DE_DAC8', name: 'DAC8-Meldung an das BZSt', status: 'partial' },
    ],
    privacy: 'DSGVO / BDSG', sarAgency: 'DE_VERDACHT',
  },
  BR: {
    code: 'BR', name: 'Brasil', flag: '🇧🇷',
    regulators: ['Banco Central do Brasil (BCB)', 'COAF', 'CVM', 'Receita Federal (RFB)', 'ANPD'],
    licenses: ['Instituição de Pagamento — Emissor de moeda eletrônica (IP)', 'SPSAV — Sociedade Prestadora de Serviços de Ativos Virtuais (Lei 14.478/22, Res. BCB 519–521)', 'Participante direto do PIX', 'Instituição autorizada a operar câmbio (eFX)'],
    laws: [
      { ref: 'Lei 9.613/1998', desc: 'Lavagem de dinheiro — dever de comunicação ao COAF' },
      { ref: 'Circular BCB 3.978/2020', desc: 'PLD/FT: política, avaliação interna de risco, KYC, monitoramento' },
      { ref: 'Lei 14.478/2022 + Res. BCB 519/520/521', desc: 'Marco legal dos ativos virtuais e autorização de VASPs' },
      { ref: 'Res. BCB 1/2020 + Reg. PIX', desc: 'PIX: MED, limites noturnos, DICT, autenticação' },
      { ref: 'IN RFB 1.888/2019 (DeCripto)', desc: 'Declaração mensal de operações com criptoativos' },
      { ref: 'Lei 14.286/2021', desc: 'Novo marco cambial; IOF sobre câmbio (Decreto 6.306/2007)' },
      { ref: 'LGPD — Lei 13.709/2018', desc: 'Proteção de dados pessoais; DPO; direitos do titular' },
      { ref: 'Res. CMN 4.893/2021', desc: 'Segurança cibernética e nuvem' },
    ],
    thresholds: [
      { k: 'COE — espécie', v: '≥ R$ 50.000' }, { k: 'COS — operação suspeita', v: 'Qualquer valor' },
      { k: 'PIX noturno (20h–6h)', v: 'R$ 1.000 por transação (padrão)' }, { k: 'IN 1.888 — reporte', v: '> R$ 30.000/mês (exchange estrangeira ou P2P)' },
      { k: 'IOF câmbio / cartão internacional', v: 'Configurável (ver Taxas)' }, { k: 'Retenção de registros', v: '10 anos' },
    ],
    kyc: ['CPF válido (Receita)', 'Documento oficial com foto (RG/CNH)', 'Prova de vida + biometria facial', 'Comprovante de endereço', 'Renda / patrimônio (perfil)', 'PEP (Res. COAF 40/2021)', 'CNPJ + QSA + beneficiário final (KYB)'],
    controls: [
      { id: 'BR_COAF', name: 'Comunicação automática COAF (COS/COE)', status: 'active' },
      { id: 'BR_PIX_NIGHT', name: 'Limite PIX noturno', status: 'active' },
      { id: 'BR_MED', name: 'MED — devolução PIX por fraude', status: 'active' },
      { id: 'BR_IN1888', name: 'Geração de arquivo IN 1.888', status: 'active' },
      { id: 'BR_IOF', name: 'Cálculo e recolhimento de IOF', status: 'active' },
      { id: 'BR_LGPD', name: 'Portal do titular (LGPD)', status: 'active' },
      { id: 'BR_CPF', name: 'Validação de CPF/CNPJ', status: 'active' },
    ],
    privacy: 'LGPD', sarAgency: 'COAF_COS',
  },
  EU: {
    code: 'EU', name: 'União Europeia', flag: '🇪🇺',
    regulators: ['EBA', 'ESMA', 'AMLA (from 2025)', 'National competent authorities (e.g. Bank of Lithuania, BaFin)', 'National FIUs'],
    licenses: ['EMI — Electronic Money Institution (EMD2)', 'CASP — Crypto-Asset Service Provider (MiCA)', 'PSD2 payment institution passporting'],
    laws: [
      { ref: 'AMLR 2024/1624 + AMLD6', desc: 'Single rulebook AML/CFT, CDD/EDD, beneficial ownership' },
      { ref: 'MiCA 2023/1114', desc: 'Crypto-asset service providers, stablecoins (EMT/ART)' },
      { ref: 'TFR 2023/1113', desc: 'Travel Rule for crypto — zero threshold CASP↔CASP; unhosted > €1,000 verification' },
      { ref: 'PSD2 / RTS SCA', desc: 'Strong customer authentication; dynamic linking' },
      { ref: 'GDPR 2016/679', desc: 'Data protection, DPIA, data subject rights' },
      { ref: 'DAC8 2023/2226', desc: 'Tax reporting on crypto-asset transactions' },
      { ref: 'EU Restrictive measures', desc: 'Consolidated EU sanctions list screening' },
      { ref: 'DORA 2022/2554', desc: 'Digital operational resilience' },
    ],
    thresholds: [
      { k: 'Occasional transaction CDD', v: '≥ €1,000 (transfers) / €10,000' }, { k: 'Crypto Travel Rule', v: '€0 — all transfers' },
      { k: 'Unhosted wallet ownership check', v: '> €1,000' }, { k: 'Cash payment cap (AMLR)', v: '€10,000' },
      { k: 'SCA exemption (low value)', v: '< €30 contactless/online' }, { k: 'Record retention', v: '5 years' },
    ],
    kyc: ['Government ID (eIDAS / video-ident)', 'Proof of address', 'Tax residency + TIN (CRS/DAC8)', 'Source of funds / wealth (EDD)', 'PEP + family & close associates', 'UBO ≥ 25% (register cross-check)', 'GDPR consent & privacy notice'],
    controls: [
      { id: 'EU_TFR', name: 'TFR originator/beneficiary data on every crypto transfer', status: 'active' },
      { id: 'EU_UNHOSTED', name: 'Unhosted wallet ownership proof > €1,000', status: 'active' },
      { id: 'EU_SCA', name: 'PSD2 SCA with dynamic linking', status: 'active' },
      { id: 'EU_STR', name: 'STR to FIU via goAML', status: 'active' },
      { id: 'EU_SANCTIONS', name: 'EU consolidated list screening', status: 'active' },
      { id: 'EU_DAC8', name: 'DAC8 annual report', status: 'partial' },
      { id: 'EU_GDPR', name: 'GDPR DSAR / erasure workflow', status: 'active' },
    ],
    privacy: 'GDPR', sarAgency: 'EU_STR',
  },
  US: {
    code: 'US', name: 'United States', flag: '🇺🇸',
    regulators: ['FinCEN', 'OFAC', 'State regulators (NYDFS, CA DFPI…)', 'CFPB', 'IRS', 'SEC / CFTC'],
    licenses: ['FinCEN MSB registration', 'State Money Transmitter Licenses (MTL)', 'NYDFS BitLicense', 'Sponsor bank program (BIN sponsor)'],
    laws: [
      { ref: 'Bank Secrecy Act (31 U.S.C. 5311)', desc: 'AML program, recordkeeping, CTR and SAR filing' },
      { ref: 'USA PATRIOT Act §326 (CIP)', desc: 'Customer identification program; 314(a)/(b) info sharing' },
      { ref: '31 CFR 1010.410 (Travel Rule)', desc: 'Funds transfers ≥ $3,000 — originator/beneficiary records' },
      { ref: 'OFAC regulations (31 CFR 500+)', desc: 'SDN screening, blocking & rejection reports' },
      { ref: 'Regulation E (EFTA)', desc: 'Error resolution, unauthorized transfer liability, disputes' },
      { ref: 'FATCA / W-9 / W-8BEN', desc: 'Tax status certification and reporting' },
      { ref: 'GLBA / state privacy (CCPA)', desc: 'Financial privacy notices and safeguards' },
      { ref: 'Corporate Transparency Act', desc: 'Beneficial ownership information (KYB)' },
    ],
    thresholds: [
      { k: 'CTR (cash)', v: '> $10,000 / day aggregated' }, { k: 'SAR (MSB)', v: '≥ $2,000' }, { k: 'SAR (bank)', v: '≥ $5,000' },
      { k: 'Travel Rule', v: '≥ $3,000' }, { k: 'Monetary instrument log', v: '$3,000 – $10,000' }, { k: 'Record retention', v: '5 years' },
    ],
    kyc: ['Full name, DOB, address (CIP)', 'SSN / ITIN (US persons) or passport (non-US)', 'Documentary + non-documentary verification', 'OFAC SDN screening', 'W-9 / W-8BEN certification', 'Beneficial owners ≥ 25% + control person (KYB)'],
    controls: [
      { id: 'US_CTR', name: 'Automatic CTR generation', status: 'active' },
      { id: 'US_SAR', name: 'SAR filing via BSA E-Filing', status: 'active' },
      { id: 'US_OFAC', name: 'OFAC SDN real-time screening', status: 'active' },
      { id: 'US_TRAVEL', name: 'Travel Rule ≥ $3,000', status: 'active' },
      { id: 'US_REGE', name: 'Reg E dispute workflow (10 business days)', status: 'active' },
      { id: 'US_314A', name: '314(a) list matching', status: 'manual' },
      { id: 'US_FATCA', name: 'FATCA classification', status: 'partial' },
    ],
    privacy: 'GLBA / CCPA', sarAgency: 'FINCEN_SAR',
  },
}

export const sarTypeFor = (country: string): ReportType => {
  const j = jurisdictionOf(country)
  return j === 'INTL' ? 'FIU_STR' : JURISDICTIONS[j].sarAgency
}
