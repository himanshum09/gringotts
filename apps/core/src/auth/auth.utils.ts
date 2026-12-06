export function extractSessionCookie(cookies: unknown, cookieName: string): string | undefined {
  if (typeof cookies !== 'object' || cookies === null) return undefined;
  const value = (cookies as Record<string, unknown>)[cookieName];
  return typeof value === 'string' ? value : undefined;
}
