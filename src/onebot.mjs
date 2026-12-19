// Shared OneBot v11 HTTP helper for the send scripts.
// A send only counts as delivered when the protocol end answers with
// HTTP 2xx, a JSON body, and retcode 0. Anything else throws, so callers
// exit non-zero instead of reporting a reply that never arrived.
export function parseOneBotResponse(status, bodyText) {
  let parsed;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    throw new Error(
      `OneBot request failed: HTTP ${status}, non-JSON response: ${String(bodyText).slice(0, 200)}`,
    );
  }
  if (status < 200 || status >= 300) {
    throw new Error(
      `OneBot request failed: HTTP ${status}, retcode ${parsed?.retcode ?? 'unknown'}` +
        (parsed?.message || parsed?.wording ? ` (${parsed.message || parsed.wording})` : ''),
    );
  }
  if (parsed?.retcode !== 0) {
    throw new Error(
      `OneBot request failed: retcode ${parsed?.retcode ?? 'unknown'}` +
        (parsed?.message || parsed?.wording ? ` (${parsed.message || parsed.wording})` : ''),
    );
  }
  return parsed;
}

export async function sendPrivateMessage({
  httpBase,
  token,
  ownerUin,
  message,
  timeoutMs = 10000,
  fetchImpl = fetch,
}) {
  // Tolerate a trailing slash in ONEBOT_HTTP (some servers 404 on
  // "//send_private_msg"), and never hang forever on a stalled
  // protocol end: abort after timeoutMs so callers exit non-zero.
  const base = String(httpBase).replace(/\/+$/, '');
  const res = await fetchImpl(`${base}/send_private_msg`, {
    method: 'POST',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ user_id: ownerUin, message }),
  });
  return parseOneBotResponse(res.status, await res.text());
}
