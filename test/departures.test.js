import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  directionTerms,
  serviceStart,
  indexTripUpdates,
  applyRealtime,
  buildPassages,
  minutesLeft,
  upcomingPassages,
  cancelledPassages,
  routeOf,
} from '../src/departures.js';
import { decodeFeed } from '../src/gtfs-rt.js';
import { NOW, encodeFeed, paris, passage, fixturePassages } from './helpers/fixtures.js';

const MINUTE = 60 * 1000;
const index = (tripUpdates) => indexTripUpdates(decodeFeed(encodeFeed({ tripUpdates })));

test('GTFS times count from noon minus 12 hours, even when the clocks change', () => {
  assert.equal(serviceStart('20261205'), Date.parse('2026-12-04T23:00:00Z'));
  // 25 October 2026: back to winter time at 03:00. Noon minus 12 hours is
  // 01:00 summer time, not midnight.
  assert.equal(serviceStart('20261025'), Date.parse('2026-10-24T23:00:00Z'));
  assert.deepEqual(directionTerms('Grand Hameau | Pré Fleuri'), ['grand hameau', 'pre fleuri']);
  assert.deepEqual(directionTerms(''), []);
});

test('real time: the estimate of the platform, the closest one on a loop line', () => {
  const scheduled = paris('18:10');
  const at = (minutes) => (scheduled + minutes * MINUTE) / 1000;
  const updates = index([
    {
      tripId: '1',
      stops: [
        { stopId: '3964', time: at(-40), delay: 0 },
        { stopId: '3965', time: at(-5), delay: 30 },
        { stopId: '3964', time: at(3), delay: 120 },
      ],
    },
    { tripId: '2', cancelled: true },
    { tripId: '3', stops: [{ stopId: '3964', skipped: true }] },
  ]);
  assert.deepEqual(applyRealtime(updates.get('1'), '3964', scheduled, NOW), {
    at: scheduled + 3 * MINUTE,
    realtime: true,
    cancelled: false,
  });
  // No estimate for this platform: the delay of the platform before it.
  assert.deepEqual(applyRealtime(updates.get('1'), '3980', scheduled, NOW), {
    at: scheduled + 30000,
    realtime: true,
    cancelled: false,
  });
  assert.equal(applyRealtime(updates.get('2'), '3964', scheduled, NOW).cancelled, true);
  // A cancelled trip of today says nothing of tomorrow.
  assert.equal(
    applyRealtime(updates.get('2'), '3964', scheduled + 24 * 60 * MINUTE, NOW).cancelled,
    false,
  );
  assert.equal(applyRealtime(updates.get('3'), '3964', scheduled, NOW).cancelled, true);
  // No update, or one of another day: the timetable only.
  assert.deepEqual(applyRealtime(undefined, '3964', scheduled, NOW), {
    at: scheduled,
    realtime: false,
    cancelled: false,
  });
  assert.equal(
    applyRealtime(updates.get('1'), '3964', scheduled + 24 * 60 * MINUTE, NOW).realtime,
    false,
  );
});

test('the passages of a real stop: timetable, real time, filters', async () => {
  const gares = await fixturePassages('Gares');
  assert.equal(gares.length, 67);
  assert.ok(gares.every((p, i) => i === 0 || gares[i - 1].at <= p.at));
  // The trams and buses under way are followed: the B towards La Plage,
  // a minute late, leaving now.
  const [first] = gares;
  assert.deepEqual(
    [first.line, first.destination, first.realtime, first.delay, minutesLeft(first, NOW)],
    ['B', 'LA PLAGE', true, 1, 0],
  );
  // Early too: the C1 towards La Hève, 2 minutes ahead at Pl. Thiers.
  assert.ok((await fixturePassages('Pl. Thiers')).some((p) => p.realtime && p.delay < 0));
  assert.ok(gares.every((p) => p.at > NOW - 30000 && p.at <= NOW + 24 * 60 * MINUTE));
  // The next three hours, eight per route at most.
  const routes = Map.groupBy(gares, routeOf);
  assert.ok([...routes.values()].every((list) => list.length <= 8));
  const timetable = await fixturePassages('Gares', { realtime: false });
  assert.ok(timetable.every((p) => !p.realtime && p.delay === 0));
  const tramA = await fixturePassages('Hôtel de Ville', {
    lineId: '8-A',
    direction: 'grand hameau|la plage',
  });
  assert.deepEqual(
    tramA.slice(0, 4).map((p) => [p.line, p.destination, p.realtime, p.delay, p.platform]),
    [
      ['A', 'GRAND HAMEAU', true, 3, '3964'],
      ['A', 'GRAND HAMEAU', true, 0, '3964'],
      ['A', 'LA PLAGE', true, 2, '3965'],
      ['A', 'LA PLAGE', true, 1, '3965'],
    ],
  );
  // The funicular: no headsign at LiA, its last stop; every 10 minutes.
  const funicular = await fixturePassages('Lycée C. Monet');
  assert.deepEqual(
    funicular.slice(0, 2).map((p) => [p.line, p.destination, p.realtime, p.delay]),
    [
      ['FUNI', 'Pl. Thiers', true, 0],
      ['FUNI', 'Pl. Thiers', true, 0],
    ],
  );
  assert.equal(funicular[1].at - funicular[0].at, 10 * MINUTE);
  // A C3 of the morning not run: gone, never listed.
  assert.ok(!gares.some((p) => p.trip.startsWith('449254002-12@')));
  // "Mairie" names two places: the first one is the stop of the 10 alone.
  assert.deepEqual([...new Set((await fixturePassages('Mairie')).map((p) => p.line))], ['10']);
  assert.deepEqual(buildPassages({ timetable: null, stop: { ids: [] }, now: NOW }), []);
});

test('a trip calling at two platforms of one stop within minutes is listed once', () => {
  const timetable = {
    services: { S: ['20261205'] },
    trips: { T: ['8-C2', 'S', 'GRAND QUAI'] },
    rows: [
      ['T', 'P1', 18 * 3600],
      ['T', 'P2', 18 * 3600 + 120],
    ],
  };
  const passages = buildPassages({ timetable, stop: { ids: ['P1', 'P2'] }, now: NOW });
  assert.deepEqual(
    passages.map((p) => [p.platform, p.realtime]),
    [['P2', false]],
  );
});

test('waits, the passages to come, the cancelled ones', () => {
  const list = [
    passage({ time: '17:41' }),
    passage({ time: '17:47', cancelled: true }),
    passage({ time: '17:52' }),
  ];
  assert.equal(minutesLeft(list[2], NOW), 10);
  assert.equal(minutesLeft(list[0], NOW), 0);
  assert.deepEqual(
    upcomingPassages(list, NOW).map((p) => p.trip),
    ['A-17:52'],
  );
  assert.deepEqual(
    cancelledPassages(list, NOW).map((p) => p.trip),
    ['A-17:47'],
  );
  assert.equal(routeOf(list[0]), '8-A|grand hameau');
});
