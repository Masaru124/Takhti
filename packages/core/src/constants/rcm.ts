/**
 * Mandatory/commonly-RCM SAC watch-list (Notification 13/2017-CT(R) as amended).
 * IMPORTANT: Most RCM entries have statutory exceptions (e.g. GTA forward-charge opt-in,
 * body-corporate security services, employer-employee director salary).
 * Therefore Takhti emits calibrated INFO prompts (TKT-RCM-002), NEVER false hard errors.
 */
export interface RcmWatchEntry {
  prefix: string;
  label: string;
  exceptionNote: string;
  /** If true, suppress prompt when supplier PAN 4th char is 'C' (Company / body corporate). */
  excludeBodyCorporate?: boolean;
}

export const RCM_WATCHLIST: RcmWatchEntry[] = [
  {
    prefix: '996511',
    label: 'Goods Transport Agency (GTA)',
    exceptionNote: 'RCM applies unless GTA opted for forward charge (12%/18%) with prescribed declaration.',
  },
  {
    prefix: '998211',
    label: 'Legal / Advocate services',
    exceptionNote: 'RCM applies when supplied by an individual/senior advocate or law firm to a business entity.',
  },
  {
    prefix: '998212',
    label: 'Legal representation / advisory services',
    exceptionNote: 'RCM applies when supplied by an advocate/firm of advocates to a business entity.',
  },
  {
    prefix: '998525',
    label: 'Security personnel services',
    exceptionNote: 'RCM applies when supplied by a non-body-corporate to a registered person (Companies pay forward charge).',
    excludeBodyCorporate: true,
  },
  {
    prefix: '998397',
    label: 'Sponsorship services',
    exceptionNote: 'RCM applies when provided to a body corporate or partnership firm.',
  },
  {
    prefix: '997212',
    label: 'Commercial property rental',
    exceptionNote: 'RCM applies when rented by an unregistered landlord to a registered tenant (verify GSTIN status).',
  },
];

export function matchRcmWatchlist(
  hsnOrSac: string | null | undefined,
  supplierGstin?: string | null,
): RcmWatchEntry | null {
  if (!hsnOrSac) return null;
  const digits = hsnOrSac.replace(/\D/g, '');
  if (!digits) return null;

  const pan4th = supplierGstin && supplierGstin.trim().length >= 6 ? supplierGstin.trim().toUpperCase()[5] : null;
  const isBodyCorp = pan4th === 'C';

  for (const entry of RCM_WATCHLIST) {
    if (digits.startsWith(entry.prefix)) {
      if (entry.excludeBodyCorporate && isBodyCorp) return null;
      return entry;
    }
  }
  return null;
}
