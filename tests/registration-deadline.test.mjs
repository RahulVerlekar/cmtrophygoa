import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAvailability, watchAvailability, describeAvailability } from '../public/registration-deadline.js';

test('availability displays the fetched deadline in IST and handles unlimited registration', async (t) => {
  const status = { open: true, closesAt: '2026-12-10T18:29:00.000Z', serverTime: '2026-12-01T04:30:00.000Z' };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/event-status?event=cricket-women');
    assert.equal(options.cache, 'no-store');
    return Response.json(status);
  });
  assert.deepEqual(await fetchAvailability('cricket-women'), status);
  assert.match(describeAvailability(status), /10 December 2026.*11:59 pm IST/i);
  assert.match(describeAvailability({ ...status, closesAt: null }), /no deadline/);
  assert.match(describeAvailability({ ...status, open: false }), /closed/);
  assert.match(describeAvailability(null), /unavailable/);
});

test('availability rejects missing and invalid deadline responses', async (t) => {
  for (const body of [
    { open: true, serverTime: '2026-12-01T04:30:00Z' },
    { open: true, closesAt: 'bad', serverTime: '2026-12-01T04:30:00Z' },
    { open: true, closesAt: null, serverTime: 'bad' }
  ]) {
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json(body));
    await assert.rejects(fetchAvailability('cricket-women'), /invalid/);
    fetchMock.mock.restore();
  }
});

test('watching availability refreshes at the deadline and observes deadline changes', async (t) => {
  const statuses = [
    { open: true, closesAt: '2026-12-01T04:30:05.000Z', serverTime: '2026-12-01T04:30:00.000Z' },
    { open: true, closesAt: null, serverTime: '2026-12-01T04:30:05.000Z' },
    { open: false, closesAt: null, serverTime: '2026-12-01T04:31:05.000Z' }
  ];
  t.mock.method(globalThis, 'fetch', async () => Response.json(statuses.shift()));
  const timers = [];
  t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    timers.push({ callback, delay });
    return timers.length;
  });
  const clear = t.mock.method(globalThis, 'clearTimeout', () => {});
  const updates = [];
  const stop = watchAvailability('cricket-women', (status) => updates.push(status));
  await new Promise(setImmediate);
  assert.equal(timers[0].delay, 5000);
  timers[0].callback();
  await new Promise(setImmediate);
  assert.equal(updates[1].closesAt, null);
  assert.equal(timers[1].delay, 60000);
  timers[1].callback();
  await new Promise(setImmediate);
  assert.equal(updates[2].open, false);
  stop();
  assert.equal(clear.mock.callCount(), 1);
});
