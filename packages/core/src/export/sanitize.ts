/**
 * Safe filename sanitizer blocking ZIP-slip path traversal and Windows reserved device names.
 */
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function sanitizeFilename(raw: string, ext = 'pdf'): string {
  const base = raw
    .replace(/\\/g, '_')
    .replace(/\//g, '_')
    .replace(/\.\.+/g, '_')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^[_.-]+/, '')
    .replace(/[_.-]+$/, '')
    .slice(0, 72);

  const safeBase = !base || RESERVED_NAMES.test(base) ? 'document' : base;
  const cleanExt = ext.replace(/[^A-Za-z0-9]/g, '').toLowerCase();
  return cleanExt ? `${safeBase}.${cleanExt}` : safeBase;
}

export function deduplicateFilename(fileName: string, used: Set<string>): string {
  if (!used.has(fileName.toLowerCase())) {
    used.add(fileName.toLowerCase());
    return fileName;
  }
  const dot = fileName.lastIndexOf('.');
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : '';
  let n = 2;
  while (used.has(`${stem}_${n}${ext}`.toLowerCase())) n++;
  const candidate = `${stem}_${n}${ext}`;
  used.add(candidate.toLowerCase());
  return candidate;
}
