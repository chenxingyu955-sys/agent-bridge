import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segmentsToText, extractImages, eventToRecord, createDeduper } from '../src/bridge.mjs';

test('segmentsToText joins text and placeholders', () => {
  assert.equal(segmentsToText([
    { type: 'text', data: { text: 'hi ' } },
    { type: 'image', data: { url: 'https://x/y.jpg' } },
    { type: 'record', data: {} },
  ]), 'hi [image][voice]');
  assert.equal(segmentsToText('plain'), 'plain');
  assert.equal(segmentsToText(null), '');
});

test('extractImages returns urls only', () => {
  assert.deepEqual(extractImages([
    { type: 'image', data: { url: 'https://x/1.jpg' } },
    { type: 'text', data: { text: 'a' } },
    { type: 'image', data: {} },
  ]), ['https://x/1.jpg']);
});

const base = { post_type: 'message', message_type: 'private', user_id: 10001, message_id: 7, time: 1700000000, sender: { nickname: 'Owner' }, message: [{ type: 'text', data: { text: 'hello' } }] };

test('eventToRecord accepts owner private message', () => {
  const rec = eventToRecord(base, 10001);
  assert.equal(rec.text, 'hello');
  assert.equal(rec.user_id, 10001);
});

test('eventToRecord rejects non-owner, group and non-message events', () => {
  assert.equal(eventToRecord(base, 99999), null);
  assert.equal(eventToRecord({ ...base, message_type: 'group' }, 10001), null);
  assert.equal(eventToRecord({ ...base, post_type: 'notice' }, 10001), null);
  assert.equal(eventToRecord(null, 10001), null);
});

test('createDeduper drops redelivered ids and evicts oldest past the limit', () => {
  const isNew = createDeduper(2);
  assert.equal(isNew('1'), true);
  assert.equal(isNew('1'), false); // redelivery after reconnect
  assert.equal(isNew('2'), true);
  assert.equal(isNew('3'), true); // evicts '1'
  assert.equal(isNew('1'), true);
  assert.equal(isNew('3'), false);
});

test('eventToRecord fallback ids are unique without message_id', () => {
  const noId = { ...base, message_id: undefined };
  assert.notEqual(eventToRecord(noId, 10001).id, eventToRecord(noId, 10001).id);
});
