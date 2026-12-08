const TOKEN = /^[A-Za-z0-9_-]{32,128}$/;

/**
 * Accepts a full share/invite URL or a bare code and returns the in-app path
 * to open (`/join/<code>` or `/invite/<token>`), or null if it isn't one.
 * Only the path is kept, so a pasted link can never redirect off-site.
 */
export function parseInviteInput(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const path = /\/(join|invite)\/([A-Za-z0-9_-]{32,128})(?:[/?#]|$)/.exec(value);
  if (path) return `/${path[1]}/${path[2]}`;
  return TOKEN.test(value) ? `/join/${value}` : null;
}
