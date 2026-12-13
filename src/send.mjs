// Send a text reply to the owner via OneBot v11 HTTP.
// Usage: node src/send.mjs reply.txt   (one message per line, max 5)
import fs from 'node:fs';

const ownerUin = Number(process.env.OWNER_UIN || 0);
if (!ownerUin) { console.error('OWNER_UIN is required'); process.exit(1); }
const httpBase = process.env.ONEBOT_HTTP || 'http://127.0.0.1:3000';
const tokenFile = process.env.ONEBOT_TOKEN_FILE || '';
const token = tokenFile && fs.existsSync(tokenFile)
  ? fs.readFileSync(tokenFile, 'utf8').trim() : '';

const file = process.argv[2] || 'reply.txt';
const lines = fs.readFileSync(file, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 5);

for (const line of lines) {
  const res = await fetch(`${httpBase}/send_private_msg`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      user_id: ownerUin,
      message: [{ type: 'text', data: { text: line } }],
    }),
  });
  const body = await res.text();
  console.log(body);
  const parsed = JSON.parse(body);
  if (parsed.retcode !== 0) process.exit(1);
  await new Promise((r) => setTimeout(r, 700)); // human pacing
}
