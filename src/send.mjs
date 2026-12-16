// Send a text reply to the owner via OneBot v11 HTTP.
// Usage: node src/send.mjs reply.txt   (one message per line, max 5)
// Exits non-zero and stops at the first line the protocol end rejects,
// so a failed reply is never mistaken for a delivered one.
import fs from 'node:fs';
import { sendPrivateMessage } from './onebot.mjs';

const ownerUin = Number(process.env.OWNER_UIN || 0);
if (!ownerUin) { console.error('OWNER_UIN is required'); process.exit(1); }
const httpBase = process.env.ONEBOT_HTTP || 'http://127.0.0.1:3000';
const tokenFile = process.env.ONEBOT_TOKEN_FILE || '';
const token = tokenFile && fs.existsSync(tokenFile)
  ? fs.readFileSync(tokenFile, 'utf8').trim() : '';

const file = process.argv[2] || 'reply.txt';
const lines = fs.readFileSync(file, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 5);

for (const [i, line] of lines.entries()) {
  try {
    const result = await sendPrivateMessage({
      httpBase,
      token,
      ownerUin,
      message: [{ type: 'text', data: { text: line } }],
    });
    console.log(JSON.stringify(result));
  } catch (err) {
    console.error(`line ${i + 1}/${lines.length} not delivered: ${err.message}`);
    process.exit(1);
  }
  if (i < lines.length - 1) {
    await new Promise((r) => setTimeout(r, 700)); // human pacing
  }
}
