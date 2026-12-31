import { DISCONTINUED_STATE_CODES, GST_STATE_CODES, PAN_ENTITY_TYPES } from '../constants/states.js';
import type { Finding, GstinInspection } from '../types.js';

const CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GSTIN_SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z][A-Z0-9][0-9A-Z]$/;

/**
 * Computes the official GSTN Mod-36 checksum digit for the first 14 characters.
 */
export function computeGstinChecksum(first14: string): string {
  const upper = first14.toUpperCase();
  if (upper.length !== 14) {
    throw new Error(`Expected 14 characters for GSTIN checksum, received ${upper.length}`);
  }
  let total = 0;
  for (let i = 0; i < 14; i++) {
    const ch = upper[i] ?? '';
    const val = CHARSET.indexOf(ch);
    if (val === -1) {
      throw new Error(`Invalid character "${ch}" at index ${i} for Mod-36 checksum`);
    }
    const weight = i % 2 === 0 ? 1 : 2;
    const product = val * weight;
    total += Math.floor(product / 36) + (product % 36);
  }
  const checkIndex = (36 - (total % 36)) % 36;
  return CHARSET[checkIndex] ?? '0';
}

export function normalizeGstin(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

/**
 * Performs offline structural, state-code, PAN-entity, and Mod-36 checksum validation.
 * NOTE: Offline checks CANNOT verify active/cancelled registration on gst.gov.in.
 */
export function inspectGstin(raw: string, rowIndex = 0, sourceRowNumber?: number): GstinInspection {
  const normalized = normalizeGstin(raw);
  const findings: Finding[] = [];

  const base: GstinInspection = {
    rowIndex,
    raw,
    normalized,
    isValidFormat: false,
    isValidChecksum: false,
    stateCode: null,
    stateName: null,
    pan: null,
    entityTypeCode: null,
    entityTypeLabel: null,
    entityNumberChar: null,
    defaultChar: null,
    expectedChecksum: null,
    actualChecksum: null,
    isDuplicate: false,
    findings,
  };

  if (!GSTIN_SHAPE.test(normalized)) {
    findings.push({
      ruleId: 'TKT-GSTIN-001',
      severity: 'error',
      rowIndex,
      sourceRowNumber,
      field: 'gstin',
      message:
        normalized.length !== 15
          ? `Expected 15 characters, got ${normalized.length}.`
          : 'GSTIN structure does not match 2-digit state + 10-char PAN + entity + placeholder + check digit.',
      suggestion: 'Remove stray characters or re-check the invoice header against the taxpayer certificate.',
      citation: 'CGST Act Sec 25 / Rule 10',
      value: normalized,
    });
    return base;
  }

  base.isValidFormat = true;
  const stateCode = normalized.slice(0, 2);
  const pan = normalized.slice(2, 12);
  const entityTypeCode = normalized[5] ?? null;
  const entityNumberChar = normalized[12] ?? null;
  const defaultChar = normalized[13] ?? null;
  const actualChecksum = normalized[14] ?? null;

  base.stateCode = stateCode;
  base.pan = pan;
  base.entityTypeCode = entityTypeCode;
  base.entityTypeLabel = entityTypeCode ? (PAN_ENTITY_TYPES[entityTypeCode] ?? null) : null;
  base.entityNumberChar = entityNumberChar;
  base.defaultChar = defaultChar;
  base.actualChecksum = actualChecksum;

  const validStateName = GST_STATE_CODES[stateCode];
  if (!validStateName) {
    const discontinued = DISCONTINUED_STATE_CODES[stateCode];
    findings.push({
      ruleId: 'TKT-GSTIN-002',
      severity: 'error',
      rowIndex,
      sourceRowNumber,
      field: 'gstin',
      message: discontinued
        ? `State code ${stateCode} is discontinued: ${discontinued}.`
        : `State code "${stateCode}" is not a recognized GST state/UT code.`,
      suggestion: discontinued
        ? 'Use code 26 (Dadra and Nagar Haveli and Daman and Diu) and confirm the updated GSTIN with the party.'
        : 'Check the first two digits of the GSTIN.',
      citation: 'GST State Code List (26 merged; 38 Ladakh)',
      value: stateCode,
    });
  } else {
    base.stateName = validStateName;
  }

  if (entityTypeCode && !PAN_ENTITY_TYPES[entityTypeCode]) {
    findings.push({
      ruleId: 'TKT-GSTIN-003',
      severity: 'warning',
      rowIndex,
      sourceRowNumber,
      field: 'gstin',
      message: `Unusual PAN holder character "${entityTypeCode}" (4th char of PAN).`,
      suggestion: 'Verify this is a genuine PAN-linked registration (common values: C, P, H, F, A, T, B, L, J, G).',
      citation: 'Income Tax PAN structure (4th char)',
      value: entityTypeCode,
    });
  }

  if (defaultChar && defaultChar !== 'Z') {
    findings.push({
      ruleId: 'TKT-GSTIN-005',
      severity: 'info',
      rowIndex,
      sourceRowNumber,
      field: 'gstin',
      message: `14th character is "${defaultChar}" instead of standard "Z".`,
      suggestion: 'Normal taxpayers use "Z"; special entities (TDS/TCS/UIN/OIDAR) may use another character.',
      citation: 'Normal taxpayers use Z; special entities may differ',
      value: defaultChar,
    });
  }

  const expectedChecksum = computeGstinChecksum(normalized.slice(0, 14));
  base.expectedChecksum = expectedChecksum;
  base.isValidChecksum = actualChecksum === expectedChecksum;

  if (!base.isValidChecksum) {
    findings.push({
      ruleId: 'TKT-GSTIN-004',
      severity: 'error',
      rowIndex,
      sourceRowNumber,
      field: 'gstin',
      message: `Mod-36 checksum mismatch: expected "${expectedChecksum}", found "${actualChecksum}".`,
      suggestion: 'Likely a single-digit typo or transposition. Double-check the source invoice before filing.',
      citation: 'GSTN Mod-36 check digit algorithm',
      value: normalized,
    });
  }

  return base;
}

/**
 * Inspects a batch of GSTINs and flags duplicates (TKT-GSTIN-006).
 */
export function inspectGstinBatch(rawValues: string[]): {
  rows: GstinInspection[];
  summary: {
    total: number;
    valid: number;
    invalid: number;
    duplicates: number;
    warningCount: number;
    infoCount: number;
  };
} {
  const rows = rawValues.map((raw, idx) => inspectGstin(raw, idx, idx + 1));
  const seen = new Map<string, number[]>();

  for (const row of rows) {
    if (!row.normalized) continue;
    const list = seen.get(row.normalized) ?? [];
    list.push(row.rowIndex + 1);
    seen.set(row.normalized, list);
  }

  let duplicateCount = 0;
  for (const row of rows) {
    const positions = seen.get(row.normalized);
    if (positions && positions.length > 1) {
      row.isDuplicate = true;
      if (positions[0] !== row.rowIndex + 1) duplicateCount++;
      row.findings.push({
        ruleId: 'TKT-GSTIN-006',
        severity: 'warning',
        rowIndex: row.rowIndex,
        sourceRowNumber: row.rowIndex + 1,
        field: 'gstin',
        message: `Duplicate GSTIN appears ${positions.length} times (rows ${positions.join(', ')}).`,
        suggestion: 'Deduplicate if this list represents unique parties.',
        citation: 'Batch hygiene check',
        value: row.normalized,
      });
    }
  }

  let valid = 0;
  let invalid = 0;
  let warningCount = 0;
  let infoCount = 0;
  for (const row of rows) {
    const hasError = row.findings.some((f) => f.severity === 'error');
    if (hasError) invalid++;
    else valid++;
    warningCount += row.findings.filter((f) => f.severity === 'warning').length;
    infoCount += row.findings.filter((f) => f.severity === 'info').length;
  }

  return {
    rows,
    summary: {
      total: rows.length,
      valid,
      invalid,
      duplicates: duplicateCount,
      warningCount,
      infoCount,
    },
  };
}
