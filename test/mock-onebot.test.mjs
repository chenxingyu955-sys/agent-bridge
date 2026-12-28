import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createMockOneBot } from '../examples/mock-onebot.mjs';
import { sendPrivateMessage } from '../src/onebot.mjs';

// Integration: the real send helper against the mock protocol end over
// actual HTTP, so header/body/response handling is exercised end to end
// instead of only through a stubbed fetch.
let mock;
let httpBase;

before(async () => {
  mock = createMockOneBot({ token: 'test-token' });
  await new Promise((resolve) => mock.server.listen(0, '127.0.0.1', resolve));
  httpBase = `http://127.0.0.1:${mock.server.address().port}`;
});

after(() => mock.server.close());

test('sendPrivateMessage delivers through the mock and it records the payload', async () => {
  const result = await sendPrivateMessage({
    httpBase,
    token: 'test-token',
    ownerUin: 100000000,
    message: [{ type: 'text', data: { text: 'hello from the test' } }],
  });
  assert.equal(result.retcode, 0);
  assert.equal(mock.sent.length, 1);
  assert.equal(mock.sent[0].user_id, 100000000);
  assert.deepEqual(mock.sent[0].message, [{ type: 'text', data: { text: 'hello from the test' } }]);
  assert.equal(mock.sent[0].message_id, result.data.message_id);
});

test('mock rejects a wrong token and the helper surfaces it', async () => {
  await assert.rejects(
    sendPrivateMessage({
      httpBase,
      token: 'wrong-token',
      ownerUin: 100000000,
      message: [{ type: 'text', data: { text: 'should not land' } }],
    }),
    /HTTP 403, retcode 1403 \(forbidden\)/,
  );
  assert.equal(mock.sent.length, 1); // rejected send was not recorded
});

test('mock answers unknown actions and malformed bodies like a protocol end', async () => {
  const unknown = await fetch(`${httpBase}/send_group_msg`, { method: 'POST', body: '{}' });
  assert.equal(unknown.status, 404);
  assert.equal((await unknown.json()).retcode, 1404);

  const malformed = await fetch(`${httpBase}/send_private_msg`, {
    method: 'POST',
    headers: { Authorization: 'Bearer test-token' },
    body: 'not json',
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).retcode, 1400);
});
