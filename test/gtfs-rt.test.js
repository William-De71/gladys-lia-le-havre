import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decodeFeed, readVarint } from '../src/gtfs-rt.js';
import { TRIP_UPDATES, ALERTS, NOW, encodeFeed, varint } from './helpers/fixtures.js';

test('varints, negative ones on 64 bits', () => {
  assert.deepEqual(readVarint(varint(300), 0), [300n, 2]);
  assert.equal(BigInt.asIntN(64, readVarint(varint(-44), 0)[0]), -44n);
  assert.throws(() => readVarint(Buffer.from([0x80]), 0), { kind: 'invalid' });
});

test('the real trip updates of LiA', () => {
  const feed = decodeFeed(TRIP_UPDATES);
  assert.equal(feed.timestamp, NOW / 1000);
  assert.equal(feed.tripUpdates.length, 164);
  const [first] = feed.tripUpdates;
  assert.deepEqual([first.tripId, first.routeId], ['443923602-12', '8-09']);
  assert.ok(first.stops.length > 0);
  // Early or late, in seconds; no stop_sequence anywhere.
  const delays = feed.tripUpdates.flatMap((update) =>
    update.stops.map((stop) => stop.departure?.delay ?? stop.arrival?.delay ?? 0),
  );
  assert.ok(delays.some((delay) => delay < 0));
  assert.ok(delays.some((delay) => delay > 0));
  assert.ok(feed.tripUpdates.every((update) => update.stops.every((s) => s.sequence === null)));
  // A C3 of the morning not run: every stop skipped, without a time.
  const c3 = feed.tripUpdates.find((update) => update.tripId === '449254002-12');
  assert.equal(c3.routeId, '8-C3');
  assert.ok(c3.stops.length > 30);
  assert.ok(c3.stops.every((stop) => stop.skipped && !stop.departure && !stop.arrival));
});

test('the real alerts of LiA: information for the whole network', () => {
  const { alerts } = decodeFeed(ALERTS);
  assert.equal(alerts.length, 2);
  const [validate, survey] = alerts;
  assert.deepEqual(
    [validate.id, validate.header, validate.routeIds, validate.stopIds, validate.effect],
    ['268436604', 'C10 Validation BIV DECAUX', [], [], null],
  );
  assert.match(validate.description, /JE VALIDE/);
  // One period a day, of 21 hours.
  assert.equal(validate.periods.length, 82);
  assert.deepEqual(validate.periods[0], { start: 1791426600, end: 1791502200 });
  assert.equal(survey.header, 'C04 Enquête satisfaction');
});

test('cancelled trips, skipped stops, effects; garbage refused', () => {
  const feed = decodeFeed(
    encodeFeed({
      tripUpdates: [
        { tripId: '1', routeId: '8-A', cancelled: true },
        {
          tripId: '2',
          routeId: '8-C2',
          directionId: 1,
          stops: [
            { stopId: '3964', time: 1796489100, delay: -30 },
            { stopId: '3965', skipped: true },
          ],
        },
      ],
      alerts: [{ id: 'a', routeIds: ['8-B'], stopIds: ['3959'], effect: 1, url: 'https://x.fr' }],
    }),
  );
  assert.equal(feed.tripUpdates[0].cancelled, true);
  const [arrival, skipped] = feed.tripUpdates[1].stops;
  assert.deepEqual(arrival.departure, { delay: -30, time: 1796489100 });
  assert.equal(skipped.skipped, true);
  assert.equal(feed.tripUpdates[1].directionId, 1);
  assert.deepEqual(
    [feed.alerts[0].effect, feed.alerts[0].stopIds, feed.alerts[0].url],
    [1, ['3959'], 'https://x.fr'],
  );
  assert.throws(() => decodeFeed(Buffer.from('<html>Bad Gateway</html>')), { kind: 'invalid' });
  assert.throws(() => decodeFeed(Buffer.alloc(0)), { kind: 'invalid' });
});
