// Mock OneBot v11 HTTP server for local testing — no chat account needed.
//
// Point the send scripts at it to rehearse the whole reply path before
// touching a real protocol end:
//
//   node examples/mock-onebot.mjs            # listens on 127.0.0.1:3000
//   OWNER_UIN=100000000 ONEBOT_HTTP=http://127.0.0.1:3000 \
//     node src/send.mjs reply.txt
//
// It implements just POST /send_private_msg, answering the way a real
// protocol end does ({status, retcode, data:{message_id}}) and printing
// every message it receives. Set MOCK_ONEBOT_TOKEN to also require a
// matching `Authorization: Bearer <token>` header (403 / retcode 1403
// otherwise), and MOCK_ONEBOT_PORT to change the port. Binds loopback
// only, like the real thing should.
//
// Tests import createMockOneBot() and run it on an ephemeral port; see
// test/mock-onebot.test.mjs.
import http from 'node:http';

export function createMockOneBot({ token = '' } = {}) {
  const sent = [];
  let nextMessageId = 1;

  const server = http.createServer((req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (req.method !== 'POST' || req.url !== '/send_private_msg') {
      return reply(404, { status: 'failed', retcode: 1404, message: 'unknown action' });
    }
    if (token && req.headers.authorization !== `Bearer ${token}`) {
      return reply(403, { status: 'failed', retcode: 1403, message: 'forbidden' });
    }

    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      let payload;
      try {
        payload = JSON.parse(raw);
      } catch {
        return reply(400, { status: 'failed', retcode: 1400, message: 'invalid JSON' });
      }
      if (payload?.user_id == null || payload?.message == null) {
        return reply(400, {
          status: 'failed',
          retcode: 1400,
          message: 'user_id and message are required',
        });
      }
      const messageId = nextMessageId++;
      sent.push({ user_id: payload.user_id, message: payload.message, message_id: messageId });
      reply(200, { status: 'ok', retcode: 0, data: { message_id: messageId } });
    });
  });

  return { server, sent };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.MOCK_ONEBOT_PORT || 3000);
  const { server, sent } = createMockOneBot({ token: process.env.MOCK_ONEBOT_TOKEN || '' });
  const seen = setInterval(() => {
    while (sent.length) console.log('[mock-onebot] received', JSON.stringify(sent.shift()));
  }, 100);
  seen.unref();
  server.listen(port, '127.0.0.1', () => {
    console.log(`[mock-onebot] listening on http://127.0.0.1:${port} (Ctrl-C to stop)`);
  });
}
