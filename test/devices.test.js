// The traps of the Gladys core that the fake Gladys does not catch
// (community feedback, thread 11005): a device is only polled with
// should_poll AND poll_frequency, every feature needs min / max / read_only /
// has_feedback, a wrong category / type pair shows no icon nor label, and a
// single invalid field rejects the whole discovery batch.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

import {
  stopKey,
  followedName,
  idsOf,
  parseExternalId,
  buildStopDevice,
  buildStopStates,
  buildLineDevice,
  buildLineStates,
  lineStatusText,
  DEVICE_TYPES,
} from '../src/device.js';
import { parseTraffic, lineTraffic } from '../src/traffic.js';
import { LANGUAGES } from '../src/i18n.js';
import { fakeGladys, NOW, TZ, passage, rawAlert } from './helpers/fixtures.js';

const GARES_A = {
  stop: { code: 'gares', name: 'Gares' },
  line: { id: '8-A', name: 'A', mode: 'tram' },
  direction: 'Grand Hameau',
};
GARES_A.key = stopKey(GARES_A.stop, GARES_A.line, GARES_A.direction);
GARES_A.name = followedName(GARES_A);
const HDV = {
  stop: { code: 'hotel-de-ville', name: 'Hôtel de Ville' },
  line: null,
  direction: '',
};
HDV.key = stopKey(HDV.stop, null, '');
HDV.name = followedName(HDV);
const C2 = { id: '8-C2', name: 'C2', mode: 'bus' };
const L9 = { id: '8-09', name: '9', mode: 'bus' };
const TRAM_A = { id: '8-A', name: 'A', mode: 'tram' };
const FUNICULAR = { id: '8-FUNI', name: 'FUNI', mode: 'funicular' };
const PASSAGES = [
  passage({ time: '17:55', delay: 1 }),
  passage({ time: '18:10', delay: 0 }),
  passage({ time: '17:50', line: 'B', destination: 'PRE FLEURI' }),
];
const forStop = (list) =>
  list.filter((entry) => entry.lineId === '8-A').sort((a, b) => a.at - b.at);
const traffic = parseTraffic({
  alerts: [
    rawAlert(),
    rawAlert({
      id: 'info-a',
      routeIds: ['8-A'],
      header: 'Horaires de fin d’année',
      description: 'Le 31 décembre, le tram circule toute la nuit.',
    }),
  ],
});

const devices = (language) => [
  buildStopDevice(fakeGladys, GARES_A, language),
  buildStopDevice(fakeGladys, HDV, language),
  buildLineDevice(fakeGladys, C2, language),
  buildLineDevice(fakeGladys, TRAM_A, language),
  buildLineDevice(fakeGladys, FUNICULAR, language),
  buildLineDevice(fakeGladys, L9, language),
];

// Pairs with an icon and a label in the Gladys front (front/src/utils/consts.js).
const PAIRS = [
  [DEVICE_FEATURE_CATEGORIES.TEXT, DEVICE_FEATURE_TYPES.TEXT.TEXT, undefined],
  [
    DEVICE_FEATURE_CATEGORIES.DURATION,
    DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    DEVICE_FEATURE_UNITS.MINUTES,
  ],
  [DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR, DEVICE_FEATURE_TYPES.SENSOR.INTEGER, undefined],
];

test('devices are never polled by Gladys: the integration has its own timer', () => {
  for (const device of devices('en')) {
    assert.equal(device.should_poll, false, device.external_id);
    assert.equal(device.poll_frequency, undefined);
  }
});

test('every feature carries min, max, read_only and has_feedback, in every language', () => {
  for (const language of LANGUAGES) {
    for (const device of devices(language)) {
      for (const feature of device.features) {
        for (const key of ['min', 'max']) {
          assert.equal(typeof feature[key], 'number', `${feature.external_id}.${key}`);
        }
        assert.ok(feature.min <= feature.max, feature.external_id);
        assert.equal(feature.read_only, true, feature.external_id);
        assert.equal(feature.has_feedback, false, feature.external_id);
        assert.ok(feature.name.length > 0 && feature.name.length <= 255);
      }
      const names = new Set(device.features.map((feature) => feature.name));
      assert.equal(names.size, device.features.length, 'every feature has its own name');
    }
  }
});

test('category / type / unit pairs known to the Gladys front, from the SDK constants', () => {
  for (const feature of devices('en').flatMap((device) => device.features)) {
    assert.ok(
      PAIRS.some(
        ([category, type, unit]) =>
          feature.category === category && feature.type === type && feature.unit === unit,
      ),
      `${feature.external_id}: ${feature.category}/${feature.type}/${feature.unit}`,
    );
  }
});

test('ids from the code of the stop, the line name and the direction; read back', () => {
  const [gares, hdv, c2, tram, funicular, l9] = devices('fr');
  assert.equal(gares.external_id, 'ext:lia-le-havre:stop:gares_a_grand-hameau');
  assert.equal(gares.name, 'LiA Gares (A → Grand Hameau)');
  assert.equal(hdv.external_id, 'ext:lia-le-havre:stop:hotel-de-ville');
  assert.equal(hdv.name, 'LiA Hôtel de Ville');
  // The line name ("C2"), never the route id ("8-C2").
  assert.deepEqual([c2.external_id, c2.name], ['ext:lia-le-havre:line:c2', 'LiA ligne C2']);
  assert.deepEqual([tram.external_id, tram.name], ['ext:lia-le-havre:line:a', 'LiA tram A']);
  assert.deepEqual(
    [funicular.external_id, funicular.name],
    ['ext:lia-le-havre:line:funi', 'LiA funiculaire'],
  );
  // "09" reads "9".
  assert.deepEqual([l9.external_id, l9.name], ['ext:lia-le-havre:line:9', 'LiA ligne 9']);
  assert.deepEqual(
    devices('de')
      .slice(3, 5)
      .map((device) => device.name),
    ['LiA Tram A', 'LiA Standseilbahn'],
  );
  assert.equal(devices('en')[4].name, 'LiA funicular');
  assert.equal(devices('es')[3].name, 'LiA tranvía A');
  assert.deepEqual(parseExternalId('ext:lia-le-havre:stop:hotel-de-ville:wait'), {
    type: 'stop',
    key: 'hotel-de-ville',
  });
  assert.deepEqual(parseExternalId('ext:lia-le-havre:line:funi'), { type: 'line', key: 'funi' });
  assert.equal(parseExternalId('something'), null);
  // Other accents or case in the direction: the same device.
  assert.equal(stopKey(GARES_A.stop, GARES_A.line, 'GRAND HAMEAU'), GARES_A.key);
  assert.deepEqual(
    gares.params.map((param) => [param.name, param.value]),
    [
      ['LIA_STOP', 'Gares'],
      ['LIA_LINE', 'A'],
      ['LIA_DIRECTION', 'Grand Hameau'],
    ],
  );
});

test('stop states: the next passage, the two waits and the delay', () => {
  const states = buildStopStates(fakeGladys, GARES_A, forStop(PASSAGES), {
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  const byKey = Object.fromEntries(
    states.map((s) => [s.device_feature_external_id.split(':').pop(), s.state ?? s.text]),
  );
  // 17:41:41: the A of 17:55, 1 min late (17:56), then the one of 18:10.
  assert.equal(byKey.wait, 14);
  assert.equal(byKey.following, 28);
  assert.equal(byKey.delay, 1);
  assert.equal(byKey.next, 'A → GRAND HAMEAU · 14 min (+1 min de retard)');
  // The timetable only: no delay published, the text says it.
  const scheduled = buildStopStates(
    fakeGladys,
    GARES_A,
    [passage({ time: '17:47', realtime: false })],
    { language: 'en', now: NOW, timeZone: TZ },
  );
  assert.deepEqual(
    scheduled.map((s) => s.device_feature_external_id.split(':').pop()),
    ['next', 'wait'],
  );
  assert.equal(scheduled[0].text, 'A → GRAND HAMEAU · 5 min (timetable)');
  // A first trip of the next service day says its day, like the widget.
  const morning = buildStopStates(
    fakeGladys,
    GARES_A,
    [passage({ time: '28:50', realtime: false })],
    { language: 'fr', now: NOW, timeZone: TZ },
  );
  assert.equal(morning[0].text, 'A → GRAND HAMEAU · demain 04:50 (théorique)');
  // Nothing announced: the waits are left untouched.
  const empty = buildStopStates(fakeGladys, HDV, [], { language: 'es', now: NOW });
  assert.deepEqual(
    empty.map((s) => s.text),
    ['Ningún paso anunciado'],
  );
});

test('line states: the state with the title of the heaviest message, the count', () => {
  assert.deepEqual(
    buildLineStates(fakeGladys, C2, lineTraffic(traffic, '8-C2', NOW), 'fr').map(
      (s) => s.text ?? s.state,
    ),
    ['Trafic perturbé : Travaux rue de Paris - Ligne C2', 1],
  );
  assert.deepEqual(
    buildLineStates(fakeGladys, L9, lineTraffic(traffic, '8-09', NOW), 'en').map(
      (s) => s.text ?? s.state,
    ),
    ['Normal traffic', 0],
  );
  const [status] = buildLineStates(fakeGladys, TRAM_A, lineTraffic(traffic, '8-A', NOW), 'de');
  assert.equal(status.text, 'Verkehrsinformation: Horaires de fin d’année');
  assert.equal(lineStatusText({ state: 'major', messages: [] }, 'es'), 'Tráfico muy alterado');
});

test('the discovery batch and the states pass the checks of the fake host API', async (t) => {
  const gladys = createFakeGladys({});
  t.after(() => gladys.fake.shutdown());
  await gladys.connect();
  for (const language of LANGUAGES) {
    await gladys.publishDiscoveredDevices([
      buildStopDevice(gladys, GARES_A, language),
      buildLineDevice(gladys, C2, language),
    ]);
  }
  const [stop, line] = gladys.fake.discoveredDevices;
  await gladys.fake.deviceCreated(stop);
  await gladys.fake.deviceCreated(line);
  await gladys.publishStates(
    buildStopStates(gladys, GARES_A, forStop(PASSAGES), { language: 'en', now: NOW }),
  );
  await gladys.publishStates(buildLineStates(gladys, C2, lineTraffic(traffic, '8-C2', NOW), 'en'));
  assert.equal(idsOf(gladys, DEVICE_TYPES.STOP, GARES_A.key).device, stop.external_id);
  assert.equal(idsOf(gladys, DEVICE_TYPES.LINE, 'C2').device, line.external_id);
  assert.equal(gladys.fake.lastState(`${stop.external_id}:wait`), 14);
  assert.equal(gladys.fake.lastState(`${line.external_id}:messages`), 1);
});
