import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  fold,
  slug,
  lineOf,
  byLine,
  groupStops,
  findLine,
  findStop,
  searchStops,
  gtfsDate,
  createNetwork,
  MODES,
} from '../src/network.js';
import { readGtfs } from '../src/gtfs.js';
import { createLiaClient } from '../src/lia-api.js';
import { createStore } from '../src/store.js';
import { newDaySince } from '../src/time.js';
import {
  GTFS_ZIP,
  NOW,
  TZ,
  LAST_MODIFIED,
  fakeLia,
  GTFS_URL,
  TRIP_UPDATES_URL,
  ALERTS_URL,
  storePath,
  silent,
} from './helpers/fixtures.js';

const reference = await readGtfs(GTFS_ZIP);
const lines = reference.routes.map(lineOf).sort(byLine);
const stops = groupStops(reference.stops, reference.linesByStop);

test('names folded for comparisons, slugs for the ids', () => {
  assert.equal(fold('Hôtel de Ville (Le Havre)'), 'hotel de ville le havre');
  assert.equal(fold("Pl. d'Armes  - Gares"), 'pl d armes gares');
  assert.equal(slug('Lycée C. Monet'), 'lycee-c-monet');
  assert.equal(gtfsDate(NOW, TZ), '20261205');
});

test('lines: route id, public name, mode and colour; trams, then buses, then the funicular', () => {
  assert.deepEqual(
    lines.find((line) => line.id === '8-09'),
    {
      id: '8-09',
      // "09" reads "9".
      name: '9',
      longName: 'Gares - Mt Lecomte',
      mode: MODES.BUS,
      // LiA publishes no colour.
      color: '',
    },
  );
  assert.equal(lines.length, 19);
  assert.deepEqual(
    lines.slice(0, 3).map((line) => [line.id, line.name, line.mode]),
    [
      ['8-A', 'A', 'tram'],
      ['8-B', 'B', 'tram'],
      ['8-09', '9', 'bus'],
    ],
  );
  assert.deepEqual(
    lines.slice(-3).map((line) => [line.id, line.name, line.mode]),
    [
      ['8-C7', 'C7', 'bus'],
      ['8-C8', 'C8', 'bus'],
      ['8-FUNI', 'FUNI', 'funicular'],
    ],
  );
  // A funicular published with its own route type.
  assert.equal(lineOf({ id: 'F', shortName: 'F', type: 7 }).mode, MODES.FUNICULAR);
  assert.equal(lineOf({ id: 'X', shortName: 'X', type: 3, color: 'e30613' }).color, '#E30613');
});

test('a line is typed the way users read it', () => {
  const id = (typed) => findLine(lines, typed)?.id ?? null;
  assert.equal(id('A'), '8-A');
  assert.equal(id('a'), '8-A');
  assert.equal(id('tram A'), '8-A');
  assert.equal(id('Tramway B'), '8-B');
  assert.equal(id('9'), '8-09');
  assert.equal(id('09'), '8-09');
  assert.equal(id('ligne 9'), '8-09');
  assert.equal(id('bus C2'), '8-C2');
  assert.equal(id('c2'), '8-C2');
  assert.equal(id('8-C2'), '8-C2');
  assert.equal(id('funiculaire'), '8-FUNI');
  assert.equal(id('Funi'), '8-FUNI');
  assert.equal(id('funicular'), '8-FUNI');
  // No tram C2, no line C9.
  assert.equal(id('tram C2'), null);
  assert.equal(id('C9'), null);
  assert.equal(id(''), null);
});

test('stops: the platforms of one name in one place, their codes and lines', () => {
  assert.equal(stops.length, 379);
  const gares = stops.find((stop) => stop.name === 'Gares');
  assert.deepEqual(gares, {
    code: 'gares',
    name: 'Gares',
    ids: gares.ids,
    platforms: gares.ids,
    lines: gares.lines,
    linesByPlatform: gares.linesByPlatform,
    lat: gares.lat,
    lon: gares.lon,
  });
  // The 14 platforms of the trams and the buses, by stop_id.
  assert.equal(gares.ids.length, 14);
  assert.deepEqual(gares.ids.slice(0, 3), ['3510', '3588', '3699']);
  assert.ok(gares.lines.includes('8-A') && gares.lines.includes('8-C3'));
  assert.deepEqual(gares.linesByPlatform['3959'], ['8-A', '8-B']);
  assert.ok(Math.abs(gares.lat - 49.492) < 0.01 && Math.abs(gares.lon - 0.125) < 0.01);
  // Every code is unique; a name in two places makes two stops.
  assert.equal(new Set(stops.map((stop) => stop.code)).size, stops.length);
  assert.deepEqual(
    stops.filter((stop) => stop.name === 'Mairie').map((stop) => [stop.code, stop.ids]),
    [
      ['mairie', ['3428', '3429']],
      ['mairie-2', ['4215', '4216']],
    ],
  );
  const twins = groupStops(
    [
      { id: '1', code: '', name: 'Château', lat: 0, lon: 0 },
      { id: '2', code: '', name: 'Chateau', lat: 0, lon: 0 },
    ],
    {},
  );
  assert.deepEqual(
    twins.map((stop) => stop.code),
    ['chateau'],
  );
});

test('a stop is typed by its name, a few of its words or a platform id', () => {
  const name = (typed) => findStop(stops, typed)?.name ?? null;
  assert.equal(name('gares'), 'Gares');
  assert.equal(name('HÔTEL DE VILLE'), 'Hôtel de Ville');
  assert.equal(name('hotel ville'), 'Hôtel de Ville');
  assert.equal(name('lycee monet'), 'Lycée C. Monet');
  assert.equal(name('3959'), 'Gares');
  assert.equal(name('4097'), 'Pl. Thiers');
  assert.equal(findStop(stops, 'mairie-2').ids.join(), '4215,4216');
  // "Monet" names two stops, "gare" three: the user says which.
  assert.equal(name('monet'), null);
  assert.equal(name('gare'), null);
  assert.equal(name('Nulle part'), null);
  assert.equal(name(''), null);
  assert.deepEqual(
    searchStops(stops, 'gare').map((stop) => stop.name),
    ['Gare Etainhus St-Romain', 'Gare St-Laurent', 'Gares'],
  );
  assert.deepEqual(searchStops(stops, '  '), []);
});

/**
 * @description A network on the fake LiA portal, with its store.
 * @param {object} [options] - `{ path, clock }`.
 * @returns {Promise<object>} `{ network, api, fetch, store, clock, path }`.
 */
async function network({ path = storePath(), clock = { now: NOW } } = {}) {
  const fetch = fakeLia();
  const api = createLiaClient({
    fetch,
    now: () => clock.now,
    gtfsUrl: GTFS_URL,
    tripUpdatesUrl: TRIP_UPDATES_URL,
    alertsUrl: ALERTS_URL,
  });
  const store = createStore({ path });
  await store.load();
  return {
    network: createNetwork({
      api,
      store,
      zipPath: join(dirname(path), 'lia-le-havre-gtfs.zip'),
      now: () => clock.now,
      isNewDay: (since) => newDaySince(since, clock.now, TZ),
      timeZone: TZ,
      logger: silent,
    }),
    api,
    fetch,
    store,
    clock,
    path,
  };
}

test('the timetable is read once, kept with the zip, asked again daily (304)', async () => {
  const first = await network();
  assert.equal((await first.network.lines()).length, 19);
  assert.equal((await first.network.stops()).length, 379);
  await first.network.resolveStop('gares');
  assert.equal(first.fetch.calls.length, 1);
  assert.equal(first.store.data.network.lastModified, LAST_MODIFIED);
  assert.ok(existsSync(join(dirname(first.path), 'lia-le-havre-gtfs.zip')));
  // A restart: the store and the zip, nothing downloaded.
  const restart = await network({ path: first.path });
  assert.equal((await restart.network.resolveLine('funiculaire')).id, '8-FUNI');
  assert.equal(restart.fetch.calls.length, 0);
  // The next day: asked again with If-Modified-Since, unchanged.
  restart.clock.now = NOW + 24 * 3600 * 1000;
  await restart.network.lines();
  assert.deepEqual(restart.fetch.calls, [{ path: GTFS_URL, since: LAST_MODIFIED }]);
  assert.equal(restart.api.requests.notModified, 1);
  // A failure keeps what is known.
  restart.fetch.state.fail = 503;
  assert.equal((await restart.network.lines(true)).length, 19);
});

test('without anything kept, a failure is an error', async () => {
  const { network: net, fetch } = await network();
  fetch.state.fail = 'network';
  await assert.rejects(net.lines(), { kind: 'unreachable' });
});

test('the timetable of the stops: built from the zip, kept while it holds them', async () => {
  const { network: net } = await network();
  const gares = await net.resolveStop('gares');
  const monet = await net.resolveStop('lycee monet');
  const first = await net.timetable([gares]);
  assert.deepEqual(first.codes, ['gares']);
  assert.equal(first.from, '20261204');
  assert.equal(first.to, '20261211');
  assert.ok(first.rows.length > 50);
  assert.ok(first.rows.every(([, stopId]) => gares.ids.includes(stopId)));
  // Kept as is for the same stop.
  assert.equal(await net.timetable([gares]), first);
  // Another stop: both.
  const both = await net.timetable([monet]);
  assert.deepEqual(both.codes, ['gares', 'lycee-c-monet']);
  assert.equal(net.describeTimetable().stops.length, 2);
  assert.deepEqual(net.linesOfPlatform('3959'), ['8-A', '8-B']);
  assert.equal(net.peekLine('8-09').name, '9');
  assert.equal(net.peekLine('8-FUNI').mode, 'funicular');
});
