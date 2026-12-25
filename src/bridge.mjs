// agent-bridge: OneBot v11 -> inbox.jsonl
// Records private messages from the configured owner only, so an external
// agent (any LLM harness) can poll the inbox and reply selectively.
// No model calls happen here: this process is transport only.
import fs from 'node:fs';
import path from 'node:path';

const ownerUin = Number(process.env.OWNER_UIN || 0);
const wsUrl = process.env.ONEBOT_WS || 'ws://127.0.0.1:3001';
const tokenFile = process.env.ONEBOT_TOKEN_FILE || '';
const token = tokenFile && fs.existsSync(tokenFile)
  ? fs.readFileSync(tokenFile, 'utf8').trim() : '';
const inboxPath = process.env.INBOX_PATH || path.resolve('inbox.jsonl');

export function segmentsToText(message) {
  if (typeof message === 'string') return message;
  if (!Array.isArray(message)) return '';
  return message.map((s) => {
    if (!s) return '';
    switch (s.type) {
      case 'text': return s.data?.text || '';
      case 'image': return '[image]';
      case 'record': return '[voice]';
      case 'face': return '[face]';
      case 'at': return '@' + (s.data?.qq || ''); // 'qq' is the OneBot v11 protocol field name for the mentioned user id
      default: return `[${s.type}]`;
    }
  }).join('').trim();
}

export function extractImages(message) {
  return (Array.isArray(message) ? message : [])
    .filter((s) => s && s.type === 'image')
    .map((s) => s.data?.url || s.data?.file || '')
    .filter(Boolean);
}

let fallbackSeq = 0;
export function eventToRecord(event, owner) {
  if (!event || event.post_type !== 'message') return null;
  if (event.message_type !== 'private') return null;      // private chat only
  if (Number(event.user_id) !== Number(owner)) return null; // owner only
  const text = segmentsToText(event.message);
  const images = extractImages(event.message);
  if (!text && !images.length) return null;
  return {
    // Fallback ids must stay unique so dedupe never drops a real message
    // that merely arrived in the same millisecond as another.
    id: event.message_id != null
      ? String(event.message_id)
      : `local-${Date.now()}-${fallbackSeq++}`,
    time: new Date((event.time || Date.now() / 1000) * 1000).toISOString(),
    user_id: Number(event.user_id),
    nickname: event.sender?.nickname || '',
    text,
    images,
  };
}

// Protocol ends may redeliver recent events after a reconnect; without
// dedupe the same message lands in the inbox twice and the agent may
// answer it twice. Bounded FIFO set of recently seen message ids.
export function createDeduper(limit = 1000) {
  const seen = new Set();
  return (id) => {
    if (seen.has(id)) return false;
    seen.add(id);
    if (seen.size > limit) seen.delete(seen.values().next().value);
    return true;
  };
}

let attempts = 0;
const isNewMessage = createDeduper();
function connect() {
  const url = token
    ? `${wsUrl}${wsUrl.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`
    : wsUrl;
  const ws = new WebSocket(url);
  ws.onopen = () => { attempts = 0; console.log('[bridge] connected, waiting for owner messages'); };
  ws.onmessage = (ev) => {
    let event;
    try { event = JSON.parse(ev.data); } catch { return; }
    const rec = eventToRecord(event, ownerUin);
    if (!rec || !isNewMessage(rec.id)) return;
    fs.appendFileSync(inboxPath, JSON.stringify(rec) + '\n');
    console.log('[bridge] inbox <-', rec.text.slice(0, 80));
  };
  ws.onclose = () => {
    const delay = Math.min(1000 * 2 ** attempts++, 30000);
    console.log(`[bridge] disconnected, retry in ${Math.round(delay / 1000)}s`);
    setTimeout(connect, delay);
  };
  ws.onerror = () => { try { ws.close(); } catch {} };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  if (!ownerUin) { console.error('OWNER_UIN is required'); process.exit(1); }
  connect();
}
