// Send a voice message (record segment) to the owner via OneBot v11 HTTP.
// Usage: node src/send-voice.mjs /path/to/voice.wav
// The audio file must be readable by the protocol end (local path or URL).
// Tip: platforms re-encode voice aggressively. Generate short sentences with
// breathing pauses, avoid deep vibrato, tame sibilance, 24 kHz mono.
import fs from 'node:fs';

const ownerUin = Number(process.env.OWNER_UIN || 0);
if (!ownerUin) { console.error('OWNER_UIN is required'); process.exit(1); }
const httpBase = process.env.ONEBOT_HTTP || 'http://127.0.0.1:3000';
const tokenFile = process.env.ONEBOT_TOKEN_FILE || '';
const token = tokenFile && fs.existsSync(tokenFile)
  ? fs.readFileSync(tokenFile, 'utf8').trim() : '';

const file = process.argv[2];
if (!file) { console.error('usage: node src/send-voice.mjs <audio-file>'); process.exit(1); }

const res = await fetch(`${httpBase}/send_private_msg`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  },
  body: JSON.stringify({
    user_id: ownerUin,
    message: [{ type: 'record', data: { file } }],
  }),
});
console.log(await res.text());
