import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room, type Sock } from '../server/room.ts';
import { MAX_PHONES } from '../src/net/protocol.ts';

const sock = () => { const got: string[] = []; let closed = 0; return { got, get closed() { return closed; }, send: (s: string) => { got.push(s); }, close: (c = 0) => { closed = c; } } satisfies Sock & { got: string[]; closed: number }; };
const hi = (r: Room, s: Sock, id: string, name = 'x') => r.message(s, 'phone', JSON.stringify({ t: 'hi', id, name }));

test('phones reach the screen and only the phone addressed gets a reply', () => {
  const r = new Room('BOOTH'), scr = sock(), a = sock(), b = sock();
  r.open(scr, 'screen', 'k'); r.open(a, 'phone'); r.open(b, 'phone');
  hi(r, a, 'phone-aaa', 'Ana'); hi(r, b, 'phone-bbb', 'Ben');
  r.message(a, 'phone', '{"t":"hold","on":true}');
  assert.deepEqual(scr.got.slice(1).map((s) => JSON.parse(s).t), ['join', 'join', 'hold']);
  r.message(scr, 'screen', '{"to":"phone-bbb","m":{"t":"me"}}');
  assert.equal(a.got.length, 0); assert.equal(b.got.length, 1);
});

test('a second screen cannot take over, a reload can', () => {
  const r = new Room('BOOTH'), one = sock(), two = sock(), again = sock();
  assert.ok(r.open(one, 'screen', 'k'));
  assert.equal(r.open(two, 'screen', 'other'), false); assert.equal(two.closed, 4001);
  assert.ok(r.open(again, 'screen', 'k')); assert.equal(one.closed, 4002);
  r.closed(one); // the old socket closing late must not drop the new screen
  const p = sock(); r.open(p, 'phone'); hi(r, p, 'phone-aaa');
  assert.ok(again.got.some((s) => s.includes('join')));
  const third = sock(); r.open(third, 'screen', 'k');
  assert.ok(third.got.some((s) => s.includes('"name":"x"')), 'names survive a reload of the laptop');
});

test('a phone cannot pretend to be the screen, or send junk', () => {
  const r = new Room('BOOTH'), scr = sock(), p = sock();
  r.open(scr, 'screen', 'k'); r.open(p, 'phone'); hi(r, p, 'phone-aaa');
  const n = scr.got.length;
  for (const bad of ['', '{', 'null', '[]', '7', '{"to":"*","m":{"t":"off"}}', '{"t":"hi","id":"<b>"}', 'x'.repeat(5000)]) r.message(p, 'phone', bad);
  assert.equal(scr.got.length, n);
});

test('a flood is cut, but letting go always gets through', () => {
  const r = new Room('BOOTH'), scr = sock(), p = sock();
  r.open(scr, 'screen', 'k'); r.open(p, 'phone'); hi(r, p, 'phone-aaa');
  for (let i = 0; i < 500; i++) r.message(p, 'phone', '{"t":"hold","on":true}', 1000);
  assert.ok(scr.got.length < 50);
  r.message(p, 'phone', '{"t":"hold","on":false}', 1000);
  assert.ok(scr.got.at(-1)!.includes('false'));
});

test('a full room says so', () => {
  const r = new Room('BOOTH'); r.open(sock(), 'screen', 'k');
  for (let i = 0; i < MAX_PHONES; i++) hi(r, sock(), 'phone-' + i);
  const late = sock(); hi(r, late, 'phone-late');
  assert.ok(late.got[0]!.includes('full'));
});

test('a second screen that opens late still gets the board', () => {
  const r = new Room('BOOTH'), scr = sock(), tv = sock();
  r.open(scr, 'screen', 'k'); r.message(scr, 'screen', '{"to":"board","m":{"t":"board","held":[]}}');
  r.open(tv, 'board');
  assert.ok(tv.got[0]!.includes('held'));
});
