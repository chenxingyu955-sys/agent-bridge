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

export async function sendPrivateMessage({ httpBase, token, ownerUin, message, fetchImpl = fetch }) {
  const res = await fetchImpl(`${httpBase}/send_private_msg`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ user_id: ownerUin, message }),
  });
  return parseOneBotResponse(res.status, await res.text());
}
