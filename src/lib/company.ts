// Company details shown in the site footer. Fill `offices` with your real addresses and phones:
// an office whose address is empty is not shown.
export const COMPANY = {
  legalName: 'Veltra Financial Technologies',
  emails: { general: 'hello@veltra.one', support: 'support@veltra.one', press: 'press@veltra.one', compliance: 'compliance@veltra.one' },
  offices: [
    { city: 'São Paulo', address: '', phone: '' },
    { city: 'London', address: '', phone: '' },
    { city: 'New York', address: '', phone: '' },
  ] as { city: string; address: string; phone: string }[],
}
