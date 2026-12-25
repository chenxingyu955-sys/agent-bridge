import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseNewChunk, readNewRecords } from '../src/inbox.mjs';

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-bridge-inbox-'));
  return {
    inbox: path.join(dir, 'inbox.jsonl'),
    cursor: path.join(dir, 'inbox.jsonl.cursor.json'),
  };
}

test('parseNewChunk leaves a partial last line unconsumed', () => {
  const chunk = Buffer.from('{"id":"1"}\n{"id":"2"');
  const { records, consumed } = parseNewChunk(chunk);
  assert.deepEqual(records, [{ id: '1' }]);
  assert.equal(consumed, 11);
});

test('readNewRecords returns each record once across polls', () => {
  const { inbox, cursor } = fixture();
  fs.writeFileSync(inbox, '{"id":"1","text":"hi"}\n');
  assert.deepEqual(
    readNewRecords(inbox, cursor).records.map((r) => r.id),
    ['1'],
  );
  assert.deepEqual(readNewRecords(inbox, cursor).records, []);
  fs.appendFileSync(inbox, '{"id":"2","text":"again"}\n');
  assert.deepEqual(
    readNewRecords(inbox, cursor).records.map((r) => r.id),
    ['2'],
  );
});

test('peek does not advance the cursor', () => {
  const { inbox, cursor } = fixture();
  fs.writeFileSync(inbox, '{"id":"1"}\n');
  assert.equal(readNewRecords(inbox, cursor, { peek: true }).records.length, 1);
  assert.equal(readNewRecords(inbox, cursor).records.length, 1);
  assert.equal(readNewRecords(inbox, cursor).records.length, 0);
});

test('a partially appended line is delivered once completed', () => {
  const { inbox, cursor } = fixture();
  fs.writeFileSync(inbox, '{"id":"1"}\n{"id":"2","text":"par');
  assert.deepEqual(
    readNewRecords(inbox, cursor).records.map((r) => r.id),
    ['1'],
  );
  fs.appendFileSync(inbox, 'tial"}\n');
  assert.deepEqual(
    readNewRecords(inbox, cursor).records.map((r) => r.id),
    ['2'],
  );
});

test('truncation/rotation restarts from the beginning', () => {
  const { inbox, cursor } = fixture();
  fs.writeFileSync(inbox, '{"id":"1","text":"a longer first record"}\n');
  readNewRecords(inbox, cursor);
  fs.writeFileSync(inbox, '{"id":"9"}\n'); // rotated: smaller than offset
  assert.deepEqual(
    readNewRecords(inbox, cursor).records.map((r) => r.id),
    ['9'],
  );
});

test('corrupt lines are skipped without blocking later records', () => {
  const { inbox, cursor } = fixture();
  fs.writeFileSync(inbox, 'not json\n{"id":"1"}\n\n{"id":"2"}\n');
  const { records, skipped } = readNewRecords(inbox, cursor);
  assert.deepEqual(records.map((r) => r.id), ['1', '2']);
  assert.equal(skipped, 1);
  assert.deepEqual(readNewRecords(inbox, cursor).records, []);
});

test('missing inbox and corrupt cursor read as empty, not an error', () => {
  const { inbox, cursor } = fixture();
  assert.deepEqual(readNewRecords(inbox, cursor).records, []);
  fs.writeFileSync(cursor, 'garbage');
  fs.writeFileSync(inbox, '{"id":"1"}\n');
  assert.equal(readNewRecords(inbox, cursor).records.length, 1);
});

test('CLI prints new records once and honours --peek', async () => {
  const { spawnSync } = await import('node:child_process');
  const { inbox } = fixture();
  fs.writeFileSync(inbox, '{"id":"1"}\n');
  const cli = new URL('../src/inbox.mjs', import.meta.url).pathname;
  const run = (...a) => spawnSync(process.execPath, [cli, inbox, ...a], { encoding: 'utf8' });
  assert.equal(run('--peek').stdout, '{"id":"1"}\n');
  assert.equal(run().stdout, '{"id":"1"}\n');
  assert.equal(run().stdout, '');
});
