// The whole integration against the fake Gladys of the SDK
// (`@gladysassistant/integration-sdk/testing`), which checks the discovered
// devices, the states and the scene events like the host API does, and a
// fake LiA open data portal serving real (reduced) open data.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import { createApp, SCENE_ACTIONS, ACTIONS, IDLE_INTERVAL_MS } from '../src/app.js';
import { WIDGETS } from '../src/widgets.js';
import { TRIGGERS } from '../src/events.js';
import { formatTime } from '../src/time.js';
import {
  fakeLia,
  storePath,
  silent,
  encodeFeed,
  alert1,
  NOW,
  TZ,
  GTFS_URL,
  TRIP_UPDATES_URL,
  ALERTS_URL,
} from './helpers/fixtures.js';

const CONFIG = {
  stop_1: 'Gares',
  stop_1_line: 'tram A',
  stop_1_direction: 'Grand Hameau',
  stop_2: 'hotel ville',
  stop_3: 'Nulle part',
  lines: 'C2, tram A, funiculaire, Z9',
  interval: '60',
  language: 'fr',
};
const URLS = { gtfsUrl: GTFS_URL, tripUpdatesUrl: TRIP_UPDATES_URL, alertsUrl: ALERTS_URL };
const PREFIX = 'ext:test-integration';
const GARES_A = `${PREFIX}:stop:gares_a_grand-hameau`;
const HDV_C2 = `${PREFIX}:stop:hotel-de-ville_c2`;
const HDV = `${PREFIX}:stop:hotel-de-ville`;
const LC2 = `${PREFIX}:line:c2`;
const TRAM_A = `${PREFIX}:line:a`;
const FUNICULAR = `${PREFIX}:line:funi`;
const MINUTE = 60 * 1000;
const TRIP_UPDATES = 'trip_updates';

/**
 * @description The integration, connected to a fake Gladys and a fake LiA.
 * @param {object} [options] - `{ config, path, logger }`.
 * @returns {Promise<object>} `{ gladys, app, api, clock, path }`.
 */
async function startApp({ config = CONFIG, path = storePath(), logger = silent } = {}) {
  const clock = { now: NOW };
  const api = fakeLia();
  const gladys = createFakeGladys({ config });
  const app = createApp(gladys, {
    fetch: api,
    ...URLS,
    storePath: path,
    now: () => clock.now,
    timeZone: TZ,
    timers: false,
    logger,
  });
  await gladys.connect();
  await app.whenReady();
  return { gladys, app, api, clock, path };
}

const created = async (gladys, externalId) => {
  const device = gladys.fake.discoveredDevices.find((d) => d.external_id === externalId);
  assert.ok(device, `${externalId} is offered`);
  await gladys.fake.deviceCreated(device);
  return device;
};
const eventsOf = (gladys, key) => gladys.fake.sceneEvents.filter((event) => event.key === key);
const realtimeReads = (app) => app.api.requests.byEndpoint[TRIP_UPDATES] ?? 0;
const tripOf = (passage) => passage.trip.split('@')[0];

test('two stops and three lines become five devices; unknown names are reported', async (t) => {
  const { gladys, api } = await startApp();
  t.after(() => gladys.fake.shutdown());
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => [device.external_id, device.name]),
    [
      [GARES_A, 'LiA Gares (A → Grand Hameau)'],
      [HDV, 'LiA Hôtel de Ville'],
      [LC2, 'LiA ligne C2'],
      [TRAM_A, 'LiA tram A'],
      [FUNICULAR, 'LiA funiculaire'],
    ],
  );
  const status = gladys.fake.connectionStatus;
  assert.equal(status.connected, true);
  assert.equal(
    status.message.fr,
    'Connecté au réseau LiA : 2 arrêt(s), 3 ligne(s), temps réel lu toutes les 60 s. Inconnu ou ambigu : Nulle part, Z9.',
  );
  // The timetable once, the real time of both stops in one request, the alerts.
  assert.deepEqual(
    api.calls.map((call) => call.path),
    [GTFS_URL, TRIP_UPDATES_URL, ALERTS_URL],
  );
  // The first readings are a baseline: nothing fires.
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('created devices get their states, sent again after the creation', async (t) => {
  const { gladys, app, api, clock } = await startApp();
  t.after(() => gladys.fake.shutdown());
  await created(gladys, GARES_A);
  await created(gladys, HDV);
  await created(gladys, FUNICULAR);
  const [next] = app.getSnapshot('gares_a_grand-hameau').passages;
  assert.equal(next.destination, 'GRAND HAMEAU');
  assert.equal(gladys.fake.lastState(`${GARES_A}:wait`), Math.floor((next.at - NOW) / MINUTE));
  assert.equal(
    gladys.fake.lastState(`${GARES_A}:next`),
    'A → GRAND HAMEAU · 2 min (+2 min de retard)',
  );
  assert.equal(
    gladys.fake.lastState(`${HDV}:next`),
    'A → GRAND HAMEAU · À l’approche (+3 min de retard)',
  );
  // The funicular runs: no message.
  assert.equal(gladys.fake.lastState(`${FUNICULAR}:status`), 'Trafic normal');
  assert.equal(gladys.fake.lastState(`${FUNICULAR}:messages`), 0);
  // The tram gets four minutes late; the line not created gets nothing.
  api.state.tripUpdates = encodeFeed({
    timestamp: (NOW + MINUTE) / 1000,
    tripUpdates: [
      {
        tripId: tripOf(next),
        routeId: '8-A',
        stops: [{ stopId: next.platform, time: (next.scheduled + 4 * MINUTE) / 1000, delay: 240 }],
      },
    ],
  });
  clock.now += MINUTE;
  await app.readStops();
  assert.equal(gladys.fake.lastState(`${GARES_A}:delay`), 4);
  assert.match(gladys.fake.lastState(`${GARES_A}:next`), /\(\+4 min de retard\)$/);
  assert.equal(gladys.fake.lastState(`${LC2}:status`), undefined);
});

test('departure soon: fired close to its mark, once, between two readings too', async (t) => {
  const { gladys, app, api, clock } = await startApp({
    config: {
      stop_1: 'Hôtel de Ville',
      stop_1_line: 'C2',
      stop_1_direction: 'Grand Quai',
      language: 'en',
    },
  });
  t.after(() => gladys.fake.shutdown());
  const passage = app
    .getSnapshot('hotel-de-ville_c2_grand-quai')
    .passages.find((entry) => entry.scheduled > NOW + 20 * MINUTE);
  clock.now += MINUTE;
  const at = clock.now + 12 * MINUTE;
  api.state.tripUpdates = encodeFeed({
    timestamp: clock.now / 1000,
    tripUpdates: [
      {
        tripId: tripOf(passage),
        routeId: '8-C2',
        stops: [
          { stopId: passage.platform, time: at / 1000, delay: (at - passage.scheduled) / 1000 },
        ],
      },
    ],
  });
  await app.readStops({ force: true });
  const ours = () =>
    eventsOf(gladys, TRIGGERS.DEPARTURE_SOON).filter(
      (event) => event.data.time === formatTime(at, TZ),
    );
  assert.deepEqual(ours(), []);
  // Seven minutes later, without a reading: the 5-minute mark (between readings).
  clock.now += 7 * MINUTE + 10000;
  await app.checkReminders();
  assert.deepEqual(
    ours().map((event) => [event.data.minutes, event.data.line, event.data.destination]),
    [['5', 'C2', 'GRAND QUAI']],
  );
  assert.equal(ours()[0].data.stop, `${PREFIX}:stop:hotel-de-ville_c2_grand-quai`);
  assert.match(
    ours()[0].data.summary,
    new RegExp(`^C2 towards GRAND QUAI leaves Hôtel de Ville in 5 min \\(${formatTime(at, TZ)}`),
  );
  await app.checkReminders();
  await app.readStops({ force: true });
  assert.equal(ours().length, 1);
});

test('departure cancelled: fired once per trip of the next hour', async (t) => {
  const { gladys, app, api } = await startApp({
    config: { stop_1: 'Hôtel de Ville', stop_1_line: 'C2', language: 'fr' },
  });
  t.after(() => gladys.fake.shutdown());
  const passage = app
    .getSnapshot('hotel-de-ville_c2')
    .passages.find(
      (entry) => entry.destination === 'GRAND QUAI' && entry.scheduled > NOW + 10 * MINUTE,
    );
  api.state.tripUpdates = encodeFeed({
    tripUpdates: [{ tripId: tripOf(passage), routeId: '8-C2', cancelled: true }],
  });
  await app.readStops({ force: true });
  await app.readStops({ force: true });
  const time = formatTime(passage.scheduled, TZ);
  const cancelled = eventsOf(gladys, TRIGGERS.DEPARTURE_CANCELLED);
  assert.deepEqual(
    cancelled.map((event) => [event.data.line, event.data.time, event.data.stop]),
    [['C2', time, HDV_C2]],
  );
  assert.equal(
    cancelled[0].data.summary,
    `Le C2 de ${time} vers ${passage.destination} à Hôtel de Ville est supprimé.`,
  );
  // Shown in the widget, left out of the waits.
  const widget = await gladys.fake.widgetGet(WIDGETS.DEPARTURES, { settings: {}, language: 'fr' });
  assert.ok(
    widget.data.content.components[2].items.some((item) => item.value.includes(`supprimé ${time}`)),
  );
});

test('a trip of the morning not run is gone: never shown, nothing fires', async (t) => {
  // The real time of 17:41 still lists a C3 of 12:15 with every stop skipped.
  const { gladys, app, clock } = await startApp({ config: { stop_1: 'Gares', language: 'fr' } });
  t.after(() => gladys.fake.shutdown());
  const trips = () => app.getSnapshot('gares').passages.map(tripOf);
  assert.ok(trips().length > 0);
  assert.ok(!trips().includes('449254002-12'));
  clock.now += MINUTE;
  await app.readStops({ force: true });
  assert.deepEqual(eventsOf(gladys, TRIGGERS.DEPARTURE_CANCELLED), []);
});

test('a disruption, then back to normal: fired once each, never again after a restart', async (t) => {
  const path = storePath();
  const config = { stop_1: 'Hôtel de Ville', lines: 'C2', language: 'fr' };
  const { gladys, app, api, clock } = await startApp({ config, path });
  t.after(() => gladys.fake.shutdown());
  // Line C2 diverted.
  api.state.alerts = encodeFeed({ alerts: [alert1()] });
  await app.trafficTick();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => [event.key, event.data.line_name, event.data.kind]),
    [
      [TRIGGERS.LINE_DISRUPTED, 'Ligne C2', undefined],
      [TRIGGERS.TRAFFIC_MESSAGE, 'Ligne C2', 'disrupted'],
    ],
  );
  const [disrupted] = gladys.fake.sceneEvents;
  assert.equal(disrupted.data.line, LC2);
  assert.deepEqual(
    [disrupted.data.state, disrupted.data.title, disrupted.data.start],
    ['disrupted', 'Travaux rue de Paris - Ligne C2', '05/12 16:41'],
  );
  assert.equal(
    disrupted.data.summary,
    'Ligne C2 : Trafic perturbé (Travaux rue de Paris - Ligne C2)',
  );
  // The same reading again: nothing new.
  await app.trafficTick();
  assert.equal(gladys.fake.sceneEvents.length, 2);
  // A restart on the same /data: nothing replayed, nothing downloaded again.
  const second = createFakeGladys({ config });
  t.after(() => second.fake.shutdown());
  const calls = api.calls.length;
  const restarted = createApp(second, {
    fetch: api,
    ...URLS,
    storePath: path,
    now: () => clock.now,
    timeZone: TZ,
    timers: false,
    logger: silent,
  });
  await second.connect();
  await restarted.whenReady();
  assert.deepEqual(second.fake.sceneEvents, []);
  assert.ok(!api.calls.slice(calls).some((call) => call.path === GTFS_URL));
  // The detour over; a mere information still runs.
  clock.now += 30 * MINUTE;
  api.state.alerts = encodeFeed({ alerts: [alert1({ effect: 6 })] });
  await restarted.trafficTick();
  assert.deepEqual(
    second.fake.sceneEvents.map((event) => [event.key, event.data.state]),
    [[TRIGGERS.LINE_RESTORED, 'info']],
  );
});

test('the real alerts of the whole network change no line', async (t) => {
  const { gladys, app } = await startApp();
  t.after(() => gladys.fake.shutdown());
  await created(gladys, TRAM_A);
  await app.trafficTick();
  assert.equal(gladys.fake.lastState(`${TRAM_A}:status`), 'Trafic normal');
  assert.equal(gladys.fake.lastState(`${TRAM_A}:messages`), 0);
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('one request for every stop; quiet stops every 10 minutes', async (t) => {
  const { gladys, app, clock } = await startApp({
    config: {
      stop_1: 'Gares',
      stop_2: 'Gares',
      stop_2_line: 'A',
      interval: '30',
      added_stops: [
        { stop: 'lycee-c-monet', line: '', direction: '' },
        { stop: 'hotel-de-ville', line: '8-C2', direction: '' },
      ],
    },
  });
  t.after(() => gladys.fake.shutdown());
  assert.equal(app.getStops().length, 4);
  const before = realtimeReads(app);
  clock.now += 31 * 1000;
  await app.readStops();
  assert.equal(realtimeReads(app), before + 1, 'four devices, one request');
  // A stop of the 21 with nothing in the next hour: read every 10 minutes.
  const night = await startApp({ config: { stop_1: 'Camping Le Grandval' } });
  t.after(() => night.gladys.fake.shutdown());
  const quiet = realtimeReads(night.app);
  night.clock.now += 2 * MINUTE;
  await night.app.readStops();
  assert.equal(realtimeReads(night.app), quiet);
  night.clock.now += IDLE_INTERVAL_MS;
  await night.app.readStops();
  assert.equal(realtimeReads(night.app), quiet + 1);
});

test('the open data down: a clear status; without real time, the timetable', async (t) => {
  const { gladys, app, api, clock } = await startApp();
  t.after(() => gladys.fake.shutdown());
  await created(gladys, GARES_A);
  api.state.fail = 503;
  await app.trafficTick();
  clock.now += 2 * MINUTE;
  await app.readStops();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /do not answer \(alerts: HTTP 503\)/);
  // The timetable kept in /data still gives the departures.
  assert.match(gladys.fake.lastState(`${GARES_A}:next`), /\(théorique\)$/);
  api.state.fail = null;
  await app.trafficTick();
  await app.readStops();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.doesNotMatch(gladys.fake.lastState(`${GARES_A}:next`), /théorique/);
  // The real time alone failing: still connected, the timetable meanwhile.
  api.state.failRealtime = 502;
  clock.now += 2 * MINUTE;
  await app.readStops();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.match(gladys.fake.lastState(`${GARES_A}:next`), /\(théorique\)$/);
});

test('widgets: followed stops, a typed stop, lines; valid in every language', async (t) => {
  const { gladys } = await startApp();
  t.after(() => gladys.fake.shutdown());
  for (const language of ['en', 'fr', 'de', 'es']) {
    const answers = [
      await gladys.fake.widgetGet(WIDGETS.DEPARTURES, { settings: {}, language }),
      await gladys.fake.widgetGet(WIDGETS.DEPARTURES, {
        settings: { stops: [GARES_A, HDV] },
        language,
      }),
      await gladys.fake.widgetGet(WIDGETS.DEPARTURES, {
        settings: { stop_name: 'Lycée C. Monet', line: 'funiculaire' },
        language,
      }),
      await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: {}, language }),
      await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: { lines: 'B' }, language }),
    ];
    for (const answer of answers) {
      assert.equal(answer.success, true);
      assert.deepEqual(validateWidgetContent(answer.data.content), [], language);
    }
  }
  const typed = await gladys.fake.widgetGet(WIDGETS.DEPARTURES, {
    settings: { stop_name: 'Lycée C. Monet', line: 'funiculaire' },
    language: 'fr',
  });
  const [heading, , status] = typed.data.content.components;
  assert.equal(heading.text, 'Lycée C. Monet (FUNI)');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [['FUNI → Pl. Thiers', '8 min · 18 min']],
  );
  const traffic = await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: {}, language: 'fr' });
  assert.deepEqual(
    traffic.data.content.components[1].items.map((item) => [item.label, item.value]),
    [
      ['Ligne C2', 'Trafic normal'],
      ['Tram A', 'Trafic normal'],
      ['Funiculaire', 'Trafic normal'],
    ],
  );
  const unknown = await gladys.fake.widgetGet(WIDGETS.TRAFFIC, {
    settings: { lines: 'Z9' },
    language: 'en',
  });
  assert.equal(unknown.data.content.components[0].text, 'Unknown or ambiguous: Z9.');
});

test('the traffic widget shows the trams and the funicular when no line is followed', async (t) => {
  const { gladys } = await startApp({ config: { stop_1: 'Gares' } });
  t.after(() => gladys.fake.shutdown());
  const traffic = await gladys.fake.widgetGet(WIDGETS.TRAFFIC, { settings: {}, language: 'fr' });
  assert.deepEqual(
    traffic.data.content.components[1].items.map((item) => [item.label, item.value]),
    [
      ['Tram A', 'Trafic normal'],
      ['Tram B', 'Trafic normal'],
      ['Funiculaire', 'Trafic normal'],
    ],
  );
});

test('scene actions: next departures of a stop, traffic of a line', async (t) => {
  const { gladys, api } = await startApp();
  t.after(() => gladys.fake.shutdown());
  const next = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_NEXT_DEPARTURES, { stop: HDV });
  assert.equal(next.success, true);
  const { outputs } = next.data;
  assert.deepEqual(
    [outputs.found, outputs.line, outputs.destination, outputs.minutes, outputs.realtime],
    [true, 'A', 'GRAND HAMEAU', 0, true],
  );
  assert.equal(outputs.delay_minutes, 3);
  // The C4 behind it is approaching too.
  assert.equal(
    outputs.summary,
    'Prochain passage à Hôtel de Ville : A vers GRAND HAMEAU à l’approche. Le suivant à l’approche.',
  );
  const funicular = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_LINE_TRAFFIC, {
    line: FUNICULAR,
  });
  assert.deepEqual(
    [
      funicular.data.outputs.line_name,
      funicular.data.outputs.state,
      funicular.data.outputs.disrupted,
    ],
    ['Funiculaire', 'normal', false],
  );
  api.state.alerts = encodeFeed({ alerts: [alert1()] });
  const traffic = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_LINE_TRAFFIC, { line: LC2 });
  // A reading of less than 90 s is reused: the alert is not seen yet.
  assert.equal(traffic.data.outputs.state, 'normal');
  const first = await gladys.fake.sceneAction(SCENE_ACTIONS.GET_LINE_TRAFFIC, {});
  assert.deepEqual(
    [first.data.outputs.line_name, first.data.outputs.summary],
    ['Ligne C2', 'Ligne C2 : Trafic normal.'],
  );
});

test('configuration actions: test, find a stop, diagnostic', async (t) => {
  const { gladys, api } = await startApp();
  t.after(() => gladys.fake.shutdown());
  api.state.alerts = encodeFeed({ alerts: [alert1()] });
  const tested = await gladys.fake.action(ACTIONS.TEST_CONNECTION);
  assert.equal(tested.success, true);
  const fr = tested.data.message.fr;
  assert.match(fr, /^Open data LiA joint : 19 lignes, 379 arrêts/);
  assert.match(fr, /Gares \(A → Grand Hameau\) : \d+ passage\(s\), prochain A dans 2 min/);
  assert.match(fr, /Hôtel de Ville : \d+ passage\(s\), prochain A à l’approche/);
  assert.match(
    fr,
    /Ligne C2 : Trafic perturbé · Tram A : Trafic normal · Funiculaire : Trafic normal/,
  );
  assert.match(fr, /inconnu ou ambigu : Nulle part · inconnu ou ambigu : Z9/);
  // The timetable asked again, unchanged.
  assert.notEqual(api.calls.filter((call) => call.path === GTFS_URL).at(-1).since, '');
  const found = await gladys.fake.action(ACTIONS.SEARCH_STOP, { query: 'mairie' });
  const text = found.data.message.fr;
  assert.match(text, /^Saisissez le nom/);
  assert.match(text, /\n• Mairie \[3428, 3429\] → 10\n/);
  assert.match(text, /\n• Mairie \[4215, 4216\] → 14\n/);
  const short = await gladys.fake.action(ACTIONS.SEARCH_STOP, { query: 'r' });
  assert.match(short.data.message.en, /at least two letters/);
  const none = await gladys.fake.action(ACTIONS.SEARCH_STOP, { query: 'zzz' });
  assert.equal(none.data.message.en, 'No stop matches "zzz".');
  const diagnostic = await gladys.fake.action(ACTIONS.DIAGNOSTIC);
  assert.match(diagnostic.data.message.en, /LiA diagnostic/);
});

test('add, list and remove stops with the buttons, beyond the three of the form', async (t) => {
  const { gladys, app } = await startApp();
  t.after(() => gladys.fake.shutdown());
  const added = await gladys.fake.action(ACTIONS.ADD_STOP, { stop: 'pl thiers', line: 'ligne C3' });
  assert.match(added.data.message.en, /^Stop added: Pl\. Thiers \(C3\)\. 3 stop\(s\)/);
  assert.deepEqual(gladys.fake.config.added_stops, [
    { stop: 'pl-thiers', line: '8-C3', direction: '' },
  ]);
  assert.ok(
    gladys.fake.discoveredDevices.some(
      (device) => device.external_id === `${PREFIX}:stop:pl-thiers_c3`,
    ),
  );
  const snapshot = app.getSnapshot('pl-thiers_c3');
  assert.ok(snapshot.passages.length > 0);
  assert.ok(snapshot.passages.every((p) => p.lineId === '8-C3'));
  const again = await gladys.fake.action(ACTIONS.ADD_STOP, { stop: 'Pl. Thiers', line: 'C3' });
  assert.match(again.data.message.en, /already followed/);
  const unknown = await gladys.fake.action(ACTIONS.ADD_STOP, { stop: 'Nowhere' });
  assert.equal(unknown.data.message.en, 'Unknown or ambiguous: Nowhere.');
  const list = await gladys.fake.action(ACTIONS.LIST_STOPS);
  assert.equal(
    list.data.message.fr,
    '4 arrêt(s) suivi(s) :\n' +
      '1. Gares (A → Grand Hameau) (formulaire, arrêt 1)\n' +
      '2. Hôtel de Ville (formulaire, arrêt 2)\n' +
      '3. Nulle part (formulaire, arrêt 3, inconnu ou ambigu)\n' +
      '4. Pl. Thiers (C3)',
  );
  const inForm = await gladys.fake.action(ACTIONS.REMOVE_STOP, { stop: '2' });
  assert.match(inForm.data.message.en, /is stop 2 of the form/);
  const removed = await gladys.fake.action(ACTIONS.REMOVE_STOP, { stop: '4' });
  assert.match(removed.data.message.en, /^Stop removed: Pl\. Thiers \(C3\)/);
  assert.deepEqual(gladys.fake.config.added_stops, []);
  assert.equal(app.getStops().length, 2);
});
