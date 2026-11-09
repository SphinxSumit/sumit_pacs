/**
 * ISO 8824 / DICOM PS3.5 Section 9.1 UID Sanitizer
 * Detects and strips illegal leading zeros in dot-separated UID sub-components
 * (e.g., "1.2.840.00123" -> "1.2.840.123") while preserving single "0" components.
 */
export function sanitizeDicomUid(rawUid: string): { uid: string; modified: boolean } {
  const cleaned = rawUid.trim().replace(/\0/g, '');
  const segments = cleaned.split('.');
  let modified = false;

  const sanitizedSegments = segments.map((seg) => {
    if (seg.length > 1 && seg.startsWith('0')) {
      modified = true;
      const stripped = seg.replace(/^0+/, '');
      return stripped === '' ? '0' : stripped;
    }
    return seg;
  });

  return {
    uid: sanitizedSegments.join('.'),
    modified,
  };
}