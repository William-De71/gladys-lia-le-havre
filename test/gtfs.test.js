import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  zipEntries,
  readEntry,
  splitCsvLine,
  eachRow,
  gtfsSeconds,
  serviceDates,
  readGtfs,
} from '../src/gtfs.js';
import { GTFS_ZIP, makeZip, gtfsFiles } from './helpers/fixtures.js';

test('a zip, deflated or stored, read through its central directory', async () => {
  for (const store of [false, true]) {
    const zip = makeZip({ 'a.txt': 'héllo', 'dir/b.txt': 'b' }, { store });
    const entries = zipEntries(zip);
    assert.deepEqual([...entries.keys()], ['a.txt', 'b.txt']);
    assert.equal((await readEntry(zip, entries, 'a.txt')).toString('utf8'), 'héllo');
    assert.equal(await readEntry(zip, entries, 'none.txt'), null);
  }
  assert.throws(() => zipEntries(Buffer.from('not a zip at all, not at all')), {
    kind: 'invalid',
  });
});

test('CSV: quotes, CRLF, a byte order mark', () => {
  assert.deepEqual(splitCsvLine('a,"b, c",d'), ['a', 'b, c', 'd']);
  assert.deepEqual(splitCsvLine('"say ""hi""",x'), ['say "hi"', 'x']);
  const rows = [];
  eachRow(
    Buffer.from('﻿id,name\r\n1,"Gares, Le Havre"\r\n\r\n2,Hôtel de Ville\r\n'),
    (row, column) => rows.push([row[column('id')], row[column('name')]]),
  );
  assert.deepEqual(rows, [
    ['1', 'Gares, Le Havre'],
    ['2', 'Hôtel de Ville'],
  ]);
  eachRow(null, () => assert.fail('no row'));
});

test('GTFS times beyond midnight; the dates of the services', () => {
  assert.equal(gtfsSeconds('06:43:00'), 6 * 3600 + 43 * 60);
  assert.equal(gtfsSeconds('25:10:30'), 25 * 3600 + 10 * 60 + 30);
  assert.equal(gtfsSeconds('soon'), null);
  const calendar = Buffer.from(
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
      'WEEK,1,1,1,1,1,0,0,20261001,20261231\n',
  );
  const dates = Buffer.from(
    'service_id,date,exception_type\nWEEK,20261028,2\nSUN,20261101,1\nOLD,20250101,1\n',
  );
  assert.deepEqual(Object.fromEntries(serviceDates(calendar, dates, '20261026', '20261102')), {
    WEEK: ['20261026', '20261027', '20261029', '20261030', '20261102'],
    SUN: ['20261101'],
  });
});

test('the GTFS of LiA: reference data, then the departures of some platforms', async () => {
  const reference = await readGtfs(GTFS_ZIP);
  // The routes with a trip in the fixture (34 in routes.txt).
  assert.equal(reference.routes.length, 19);
  assert.equal(reference.stops.length, 777);
  assert.equal(reference.timetable, null);
  // A platform of Gares: the two trams.
  assert.deepEqual(reference.linesByStop['3959'], ['8-A', '8-B']);
  // The trams are route type 0; the funicular is published as a bus.
  assert.deepEqual(
    reference.routes.filter((route) => route.type !== 3).map((route) => [route.id, route.type]),
    [
      ['8-A', 0],
      ['8-B', 0],
    ],
  );
  assert.deepEqual(
    reference.routes.find((route) => route.id === '8-FUNI'),
    {
      id: '8-FUNI',
      shortName: 'FUNI',
      longName: 'Lycee C. Monet - Pl. Thiers',
      type: 3,
      color: '',
    },
  );
  // No calendar.txt at LiA: the dates come from calendar_dates.txt alone.
  const { timetable } = await readGtfs(GTFS_ZIP, {
    stopIds: new Set(['3700', '4096']),
    from: '20261205',
    to: '20261206',
  });
  assert.equal(timetable.rows.length, 23);
  assert.equal(timetable.rows.filter((row) => row[1] === '4096').length, 10);
  assert.deepEqual(timetable.services, { '12_6': ['20261205'] });
  for (const [tripId, stopId, seconds] of timetable.rows) {
    assert.ok(['3700', '4096'].includes(stopId));
    assert.ok(seconds > 0 && seconds < 30 * 3600);
    const trip = timetable.trips[tripId];
    assert.ok(timetable.services[trip[1]].length > 0, tripId);
  }
  // A terminus is an arrival, never a departure.
  const files = gtfsFiles();
  const last = files['stop_times.txt'].trim().split('\n').at(-1).split(',');
  const { timetable: end } = await readGtfs(GTFS_ZIP, {
    stopIds: new Set([last[3]]),
    from: '20261204',
    to: '20261211',
  });
  assert.ok(!end.rows.some(([tripId]) => tripId === last[0]));
});

test('headsigns: in capitals as LiA writes them, the last stop when blank', async () => {
  // The funicular has a blank headsign (" "): its last stop, Pl. Thiers.
  const { timetable: funicular } = await readGtfs(GTFS_ZIP, {
    stopIds: new Set(['4096']),
    from: '20261205',
    to: '20261205',
  });
  assert.ok(funicular.rows.length > 0);
  assert.deepEqual(
    new Set(Object.values(funicular.trips).map((trip) => trip[2])),
    new Set(['Pl. Thiers']),
  );
  const { timetable: tram } = await readGtfs(GTFS_ZIP, {
    stopIds: new Set(['3959', '3960']),
    from: '20261205',
    to: '20261205',
  });
  assert.deepEqual(
    new Set(Object.values(tram.trips).map((trip) => trip[2])),
    new Set(['GRAND HAMEAU', 'LA PLAGE', 'PRE FLEURI']),
  );
  // "Aller" / "Retour" name a way, not a destination: the last stop too.
  const zip = makeZip({
    'routes.txt': 'route_id,route_short_name,route_type\nR,60,3\n',
    'stops.txt': 'stop_id,stop_name,stop_lat,stop_lon\nS1,Un,49.5,0.1\nS2,Deux,49.5,0.11\n',
    'trips.txt': 'route_id,service_id,trip_id,trip_headsign\nR,X,T1,Aller\n',
    'calendar_dates.txt': 'service_id,date,exception_type\nX,20261205,1\n',
    'stop_times.txt':
      'trip_id,arrival_time,departure_time,stop_id,stop_sequence\nT1,07:00:00,07:00:00,S1,1\nT1,07:10:00,07:10:00,S2,2\n',
  });
  const { timetable: school } = await readGtfs(zip, {
    stopIds: new Set(['S1']),
    from: '20261205',
    to: '20261205',
  });
  assert.deepEqual(school.trips.T1, ['R', 'X', 'Deux', null]);
});

test('a GTFS without its files is refused', async () => {
  await assert.rejects(readGtfs(makeZip({ 'agency.txt': 'agency_id\n1\n' })), {
    kind: 'invalid',
  });
});
