// Inbox cursor helper for agent harnesses.
//
// Polling inbox.jsonl by re-reading the whole file makes an agent re-see
// (and possibly re-answer) old messages. This helper remembers a byte
// offset in a small cursor file and returns only records appended since
// the last read:
//
//   node src/inbox.mjs [inbox.jsonl] [--cursor <path>] [--peek]
//
// New records are printed to stdout, one JSON object per line, and the
// cursor advances past them. --peek prints without advancing. Only
// complete lines are consumed: a partially written last line (the bridge
// appends while you poll) is left for the next read. If the inbox was
// truncated or rotated (smaller than the saved offset), reading restarts
// from the beginning. Corrupt lines are skipped, counted on stderr, and
// never block the records after them.
import fs from 'node:fs';
import path from 'node:path';

export function readCursor(cursorPath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(cursorPath, 'utf8'));
    const offset = Number(parsed?.offset);
    return Number.isSafeInteger(offset) && offset > 0 ? offset : 0;
  } catch {
    return 0; // missing or corrupt cursor: start from the beginning
  }
}

export function writeCursor(cursorPath, offset) {
  const tmp = `${cursorPath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify({ offset }) + '\n');
  fs.renameSync(tmp, cursorPath); // atomic: a crash never halves the cursor
}

// Pure core: given the bytes from `offset` onward, split off complete
// lines and parse them. Returns the records, how many lines were
// corrupt, and how many bytes were consumed (partial tail excluded).
export function parseNewChunk(buffer) {
  const lastNewline = buffer.lastIndexOf(0x0a);
  if (lastNewline === -1) return { records: [], skipped: 0, consumed: 0 };
  const complete = buffer.subarray(0, lastNewline + 1);
  const records = [];
  let skipped = 0;
  for (const line of complete.toString('utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      records.push(JSON.parse(line));
    } catch {
      skipped++;
    }
  }
  return { records, skipped, consumed: complete.length };
}

export function readNewRecords(inboxPath, cursorPath, { peek = false } = {}) {
  const offset = readCursor(cursorPath);
  let size;
  try {
    size = fs.statSync(inboxPath).size;
  } catch {
    return { records: [], skipped: 0, offset }; // no inbox yet: nothing new
  }
  const start = size < offset ? 0 : offset; // truncated/rotated: restart
  if (size === start) return { records: [], skipped: 0, offset: start };
  const fd = fs.openSync(inboxPath, 'r');
  let buffer;
  try {
    buffer = Buffer.alloc(size - start);
    fs.readSync(fd, buffer, 0, buffer.length, start);
  } finally {
    fs.closeSync(fd);
  }
  const { records, skipped, consumed } = parseNewChunk(buffer);
  const nextOffset = start + consumed;
  if (!peek && nextOffset !== offset) writeCursor(cursorPath, nextOffset);
  return { records, skipped, offset: nextOffset };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const peek = args.includes('--peek');
  const cursorIdx = args.indexOf('--cursor');
  const positional = args.filter(
    (a, i) => !a.startsWith('--') && (cursorIdx === -1 || i !== cursorIdx + 1),
  );
  const inboxPath = positional[0] || process.env.INBOX_PATH || 'inbox.jsonl';
  const cursorPath = cursorIdx !== -1 && args[cursorIdx + 1]
    ? args[cursorIdx + 1]
    : `${inboxPath}.cursor.json`;
  const { records, skipped } = readNewRecords(
    path.resolve(inboxPath),
    path.resolve(cursorPath),
    { peek },
  );
  for (const rec of records) console.log(JSON.stringify(rec));
  if (skipped) console.error(`[inbox] skipped ${skipped} corrupt line(s)`);
}
