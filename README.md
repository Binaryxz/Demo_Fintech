# Veltra — fintech platform

Web app (React + TypeScript + Vite + Tailwind). Every operation is **simulated in the browser**: no backend, and no real money, cards, crypto or personal data.

## Run

```bash
npm install
npm run dev
```

Production build: `npm run build` (output goes to `dist/`).

## Access accounts

| Role | Email | Password | PIN |
|---|---|---|---|
| Customer | ethan@veltra.one | Veltra@2026 | 1234 |
| Merchant (POS) | merchant@veltra.one | Merchant@2026 | 1234 |
| Admin | admin@veltra.one | Admin@2026 | 0000 |
| Compliance | compliance@veltra.one | Comply@2026 | 0000 |
| Support | support@veltra.one | Support@2026 | 0000 |

The login screen has one-click buttons for each role and a "reset sandbox data" button. Staff 2FA codes are shown on screen in the sandbox.

## Modules

- Multi-currency accounts (10 fiat currencies) on PIX, TED, SEPA, ACH, FPS, SWIFT and internal transfers
- FX at the interbank rate plus spread, with the Brazilian IOF tax where it applies
- Crypto buy, sell, send and receive (BTC, ETH, SOL, USDT, USDC, DePix), including the Travel Rule
- Crypto on-ramp and off-ramp (PIX ↔ stablecoins)
- International debit card and crypto card, with controls and limits
- Crypto/PIX POS terminal for USDT, USDC and DePix
- Simulated KYC and KYB: documents, liveness check, sanctions/PEP screening, UBOs
- Security: TOTP 2FA, SCA step-up, passkey, auto-lock, login lockout, withdrawal whitelist, anti-phishing code
- Admin: users, KYC queue, AML compliance (alerts, cases, SAR filing), transaction monitoring, double-entry ledger with a hash chain, treasury, fees, rules, POS and audit log
- Regulatory by jurisdiction: Brazil (BCB/COAF/RFB, MED, IN 1.888), Europe (AMLD/TFR/MiCA/PSD2/DAC8) and USA (FinCEN CTR/SAR, OFAC, Reg E, FATCA)
- Support: customer help center and tickets, plus an agent desk with SLAs, macros, identity verification and escalation
- Languages: Portuguese, English, Spanish and Chinese
