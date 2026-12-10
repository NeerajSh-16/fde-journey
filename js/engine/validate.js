/** True for an absolute http(s) URL with a host. Used for proof and commit links. */
export function isHttpUrl(value) {
  if (typeof value !== 'string' || value.trim() === '') return false;
  try {
    const u = new URL(value.trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.');
  } catch {
    return false;
  }
}

export function hasText(value, min = 1) {
  return typeof value === 'string' && value.trim().length >= min;
}
