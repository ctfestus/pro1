// A POST that carries the learner's current sign-in, not the one the page saw when it loaded.
//
// Pages that hold an access token in a ref keep sending it after it expires: browsers pause the
// background timer that refreshes it, so a learner who leaves a tab open, or puts the laptop to
// sleep, comes back to a token the server rejects. The learner sees a bare "Unauthorized" on
// Submit Answer and guesses at a cause (one class blamed the semicolon in their query).
//
// So the token is read at send time, and a 401 gets one forced refresh and one retry. If that
// still fails, the session is really gone, and the message says what to do about it.

// Worded as what happened rather than why: the server answers 401 for an expired sign-in, but
// also for a Student Mode preview that has ended or an account that is not cleared to use the
// course, and "expired" would be a wrong guess for those.
export const SESSION_EXPIRED_MESSAGE =
  'We could not confirm your sign-in. Copy your answer, refresh the page, sign in again and submit.';

// A course open to everyone can be read without an account, so there may be no sign-in to renew.
export const SIGN_IN_REQUIRED_MESSAGE = 'You are not signed in. Sign in to submit answers and view solutions.';

/**
 * The request never reached the question of whether the answer was right: the learner has to
 * sign in. Callers that count failed attempts use this to leave the count alone.
 */
export class SignInError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SignInError';
  }
}

/** The request itself failed, so the server never answered. Nothing else is a connection problem. */
export class ConnectionError extends Error {
  constructor() {
    super('We could not reach the server. Check your connection and try again.');
    this.name = 'ConnectionError';
  }
}

export interface FreshSessionDeps {
  /** The current access token, refreshing it first if it has expired. */
  getToken: () => Promise<string | null>;
  /** Force a refresh and return the new token, or null when the session cannot be renewed. */
  refreshToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

async function post(fetchImpl: typeof fetch, url: string, body: unknown, token: string | null) {
  const init: RequestInit = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  };
  try {
    return await fetchImpl(url, init);
  } catch {
    throw new ConnectionError();
  }
}

/**
 * POST JSON with a fresh session, renewing the sign-in and sending again after one 401. Returns the
 * response whatever else the server said, and throws a SignInError when the learner has to sign in.
 */
export async function fetchWithFreshSession(url: string, body: unknown, deps: FreshSessionDeps): Promise<Response> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const token = await deps.getToken().catch(() => null);
  const res = await post(fetchImpl, url, body, token);
  if (res.status !== 401) return res;
  const renewed = await deps.refreshToken().catch(() => null);
  if (!renewed) throw new SignInError(token ? SESSION_EXPIRED_MESSAGE : SIGN_IN_REQUIRED_MESSAGE);
  const retried = await post(fetchImpl, url, body, renewed);
  if (retried.status === 401) throw new SignInError(SESSION_EXPIRED_MESSAGE);
  return retried;
}

/**
 * What to tell a learner when a request failed. `what` is the start of the sentence, such as "Your
 * answers could not be saved." The connection is blamed only when the request itself failed.
 */
export function requestFailureMessage(err: unknown, what: string): string {
  if (err instanceof SignInError) return `${what} Refresh the page, sign in again and try once more.`;
  if (err instanceof ConnectionError) return `${what} Check your connection and try again.`;
  return `${what} Please try again in a moment.`;
}

/**
 * POST JSON with a fresh session and return the parsed body. Throws with the server's error,
 * `fallbackError`, or one of the sign-in messages above when the learner has to sign in.
 */
export async function postWithFreshSession<T = any>(
  url: string,
  body: unknown,
  fallbackError: string,
  deps: FreshSessionDeps,
): Promise<T> {
  const res = await fetchWithFreshSession(url, body, deps);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || fallbackError);
  return data as T;
}
