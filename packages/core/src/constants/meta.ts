/**
 * Statutory rule snapshot metadata.
 * Update RULE_SNAPSHOT_DATE whenever rules, state codes, or default RBI Bank Rate change.
 */
export const RULE_SNAPSHOT_DATE = '2026-12-31';
export const RULE_SNAPSHOT_LABEL = 'FY 2026–27';

/** RBI Bank Rate in basis points (6.25% as of Dec 2026). Always keep user-editable in UI. */
export const DEFAULT_RBI_BANK_RATE_BPS = 625;

/** Statutory multiplier under MSMED Act Sec 16 (3x RBI Bank Rate). */
export const MSMED_SEC16_MULTIPLIER = 3;

/** Rule 46 B2C unregistered recipient name/address threshold (₹50,000 = 5,000,000 paisa). */
export const B2C_ADDRESS_THRESHOLD_PAISA = 5_000_000;

/** Default tax/invoice rounding tolerance (₹1.00 = 100 paisa). */
export const DEFAULT_AMOUNT_TOLERANCE_PAISA = 100;

/** Hard file/row guardrails mirrored in Web Workers. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const MAX_ROW_COUNT = 100_000;
