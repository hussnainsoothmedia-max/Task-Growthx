import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Load the extension's parser exactly as Chrome does (a classic script setting a global).
const sandbox = {};
sandbox.globalThis = sandbox;
vm.runInNewContext(readFileSync(new URL('../extension/parser.js', import.meta.url), 'utf8'), sandbox);
const { parseFrame } = sandbox.SignalLabParser;

test('binary tick frame (observed shape) parses to ms ticks', () => {
  const r = parseFrame('\u0004[["EURUSD_otc",1766311200.123,1.08345,0],["USDJPY",1766311200.5,155.2,1]]');
  assert.equal(r.kind, 'ticks');
  assert.equal(r.ticks.length, 2);
  assert.equal(r.ticks[0].asset, 'EURUSD_otc');
  assert.equal(r.ticks[0].ts, 1766311200123);
  assert.equal(r.ticks[0].price, 1.08345);
  assert.equal(r.ticks[0].extraFields, false);
});

test('socket.io text quotes/stream event parses', () => {
  const r = parseFrame('42["quotes/stream",[["EURUSD_otc",1766311200,1.1,0]]]');
  assert.equal(r.kind, 'ticks');
  assert.equal(r.ticks[0].ts, 1766311200000);
});

test('unrelated frames are ignored, not errors', () => {
  for (const f of ['2', '3', '40', '42["s_authorization"]', '451-["quotes/stream",{"_placeholder":true,"num":0}]',
    '\u0004{"asset":"EURUSD_otc","candles":[[1,2,3,4,5]]}', '\u0004[[1766311200,1.1,1.2,1.0,1.15]]', 'not json', '']) {
    assert.equal(parseFrame(f).kind, 'ignored', f);
  }
});

test('tick-shaped frame with wrong types fails loudly', () => {
  const r = parseFrame('\u0004[["EURUSD_otc","1766311200",1.1,0]]');
  assert.equal(r.kind, 'schema_error');
  assert.match(r.error, /timestamp/);
  assert.ok(r.sample.includes('EURUSD_otc'));
});

test('millisecond timestamps are treated as a format change, never guessed', () => {
  const r = parseFrame('\u0004[["EURUSD_otc",1766311200123,1.1,0]]');
  assert.equal(r.kind, 'schema_error');
  assert.match(r.error, /milliseconds/);
});

test('non-positive price fails loudly', () => {
  assert.equal(parseFrame('\u0004[["EURUSD_otc",1766311200,0,0]]').kind, 'schema_error');
});

test('one bad row rejects the whole frame', () => {
  const r = parseFrame('\u0004[["EURUSD_otc",1766311200,1.1,0],["EURUSD_otc",null,1.1,0]]');
  assert.equal(r.kind, 'schema_error');
});

test('extra fields are accepted but flagged', () => {
  const r = parseFrame('\u0004[["EURUSD_otc",1766311200,1.1,0,"new"]]');
  assert.equal(r.kind, 'ticks');
  assert.equal(r.ticks[0].extraFields, true);
});
