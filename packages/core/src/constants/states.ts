/**
 * Official Indian GST State & Union Territory codes.
 * Notes:
 * - Code 25 (Daman & Diu) was discontinued in Jan 2020 after merger into 26.
 * - Code 38 is Ladakh.
 * - Code 97 is Other Territory.
 * - Code 99 is Centre Jurisdiction (e.g. OIDAR / non-resident entities).
 */
export const GST_STATE_CODES: Readonly<Record<string, string>> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Pre-division)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
  '99': 'Centre Jurisdiction',
};

export const DISCONTINUED_STATE_CODES: Readonly<Record<string, string>> = {
  '25': 'Daman and Diu (discontinued Jan 2020 — merged into code 26)',
};

export const PAN_ENTITY_TYPES: Readonly<Record<string, string>> = {
  C: 'Company',
  P: 'Individual / Proprietor',
  H: 'Hindu Undivided Family (HUF)',
  F: 'Firm / LLP',
  A: 'Association of Persons (AOP)',
  T: 'Trust',
  B: 'Body of Individuals (BOI)',
  L: 'Local Authority',
  J: 'Artificial Juridical Person',
  G: 'Government',
};

export function resolveStateCode(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match leading 2-digit code like "27" or "27-Maharashtra" or "27 Maharashtra"
  const codeMatch = /^(\d{1,2})\b/.exec(trimmed);
  if (codeMatch?.[1]) {
    const padded = codeMatch[1].padStart(2, '0');
    if (padded in GST_STATE_CODES || padded in DISCONTINUED_STATE_CODES) {
      return padded;
    }
  }

  // Match by state name (case-insensitive)
  const lower = trimmed.toLowerCase();
  for (const [code, name] of Object.entries(GST_STATE_CODES)) {
    if (name.toLowerCase() === lower || lower.includes(name.toLowerCase())) {
      return code;
    }
  }
  return null;
}

export function getStateOptions(): Array<{ code: string; name: string }> {
  return Object.entries(GST_STATE_CODES)
    .filter(([code]) => code !== '28') // omit legacy pre-division Andhra code in dropdowns
    .map(([code, name]) => ({ code, name }));
}
