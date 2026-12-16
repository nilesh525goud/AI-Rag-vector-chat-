import test from 'node:test';
import assert from 'node:assert/strict';
import { createSseParser } from './sseParser.js';

test('createSseParser handles split JSON lines and multiple events in one chunk', () => {
  const events = [];
  const parser = createSseParser((evt) => events.push(evt));

  parser.feed('data: {"type":"session","sessionId":"abc"}\n\n');
  parser.feed('data: {"type":"delta","te');
  parser.feed('xt":"Hello "}\r\n\r\ndata: {"type":"delta","text":"world"}\n\n');
  parser.feed('data: {"type":"done"}');
  parser.flush();

  assert.deepEqual(events, [
    { type: 'session', sessionId: 'abc' },
    { type: 'delta', text: 'Hello ' },
    { type: 'delta', text: 'world' },
    { type: 'done' },
  ]);
});
