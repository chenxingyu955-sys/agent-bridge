import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOneBotResponse, sendPrivateMessage } from '../src/onebot.mjs';

test('parseOneBotResponse accepts retcode 0', () => {
  assert.deepEqual(
    parseOneBotResponse(200, '{"status":"ok","retcode":0,"data":{"message_id":42}}'),
    { status: 'ok', retcode: 0, data: { message_id: 42 } },
  );
});

test('parseOneBotResponse rejects non-zero retcode with its message', () => {
  assert.throws(
    () => parseOneBotResponse(200, '{"status":"failed","retcode":1200,"message":"not logged in"}'),
    /retcode 1200 \(not logged in\)/,
  );
});

test('parseOneBotResponse rejects HTTP errors and non-JSON bodies', () => {
  assert.throws(
    () => parseOneBotResponse(403, '{"retcode":1403,"wording":"forbidden"}'),
    /HTTP 403, retcode 1403 \(forbidden\)/,
  );
  assert.throws(
    () => parseOneBotResponse(502, '<html>bad gateway</html>'),
    /HTTP 502, non-JSON response/,
  );
});

test('sendPrivateMessage posts owner message with bearer token when set', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return { status: 200, text: async () => '{"status":"ok","retcode":0}' };
  };
  const result = await sendPrivateMessage({
    httpBase: 'http://127.0.0.1:3000',
    token: 'test-token',
    ownerUin: 100000000,
    message: [{ type: 'text', data: { text: 'hi' } }],
    fetchImpl,
  });
  assert.equal(result.retcode, 0);
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/send_private_msg');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-token');
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    user_id: 100000000,
    message: [{ type: 'text', data: { text: 'hi' } }],
  });
});

test('sendPrivateMessage omits auth header without a token and surfaces failures', async () => {
  let seenHeaders;
  const fetchImpl = async (url, options) => {
    seenHeaders = options.headers;
    return { status: 200, text: async () => '{"status":"failed","retcode":1200}' };
  };
  await assert.rejects(
    sendPrivateMessage({
      httpBase: 'http://127.0.0.1:3000',
      token: '',
      ownerUin: 100000000,
      message: [{ type: 'record', data: { file: 'voice.wav' } }],
      fetchImpl,
    }),
    /retcode 1200/,
  );
  assert.equal('Authorization' in seenHeaders, false);
});

test('sendPrivateMessage tolerates a trailing slash and sets a timeout signal', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return { status: 200, text: async () => '{"status":"ok","retcode":0}' };
  };
  await sendPrivateMessage({
    httpBase: 'http://127.0.0.1:3000/',
    token: '',
    ownerUin: 100000000,
    message: [{ type: 'text', data: { text: 'hi' } }],
    fetchImpl,
  });
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/send_private_msg');
  assert.ok(calls[0].options.signal instanceof AbortSignal);
});
