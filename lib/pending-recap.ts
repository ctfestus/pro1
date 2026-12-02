/**
 * Opens a learner's recap straight from the year in review email.
 *
 * The email links to /student?recap=open. The overview's recap banner opens the story when it sees
 * it. A learner who is signed out is sent to sign in first, and the hand-offs on the way redirect
 * to a fixed destination, so the request is remembered here across that (the same approach as
 * lib/pending-ve-review.ts). Storage can throw (private windows, blocked site data), so every
 * access is guarded; a failure just means the learner lands on the dashboard with the banner.
 */

const KEY = 'pending-recap';
const PARAM = 'recap';
// Long enough to survive signing in, short enough that an old link does not resurface later.
const TTL_MS = 24 * 60 * 60 * 1000;

/** The link to put in the email. */
export function recapHref(appUrl: string): string {
  return `${appUrl}/student?${PARAM}=open`;
}

const inUrl = (search: string) => new URLSearchParams(search).get(PARAM) === 'open';

function remembered(): boolean {
  try {
    const at = Number(window.localStorage.getItem(KEY));
    return at > 0 && Date.now() - at < TTL_MS;
  } catch {
    return false;
  }
}

/** Called before redirecting a signed-out learner away, so the recap can still open after. */
export function rememberRecapLink(search: string): void {
  if (!inUrl(search)) return;
  try { window.localStorage.setItem(KEY, String(Date.now())); } catch { /* the banner still shows */ }
}

/** True when the recap should open, from the URL or remembered across signing in. */
export function hasPendingRecap(search: string): boolean {
  return inUrl(search) || remembered();
}

/**
 * Whether to open the recap now. Single use: clears the remembered request and removes the
 * parameter from the address, so a refresh or a later visit does not reopen it.
 */
export function takeRecapLink(): boolean {
  const fromUrl = inUrl(window.location.search);
  const open = fromUrl || remembered();
  try { window.localStorage.removeItem(KEY); } catch { /* nothing to clear */ }
  if (fromUrl) {
    const url = new URL(window.location.href);
    url.searchParams.delete(PARAM);
    history.replaceState(history.state, '', url);
  }
  return open;
}
