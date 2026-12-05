// The widget contents pass the validator of the SDK (what the core would
// drop or truncate), in every language.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import {
  buildDeparturesWidget,
  buildTrafficWidget,
  messageContent,
  readCount,
  routeValue,
  shortDate,
  dateText,
  BOARD_COUNT,
} from '../src/widgets.js';
import { parseTraffic, lineTraffic } from '../src/traffic.js';
import { LANGUAGES } from '../src/i18n.js';
import { NOW, TZ, passage, rawAlert, fixturePassages } from './helpers/fixtures.js';

const GARES = await fixturePassages('Gares');
const FUNICULAR = await fixturePassages('Lycée C. Monet');
const line = (id, name, mode = 'bus') => ({ id, name, mode });

/**
 * @description Assert that the core would keep the content whole.
 * @param {object} content - The content.
 * @param {string} label - For the message.
 */
function assertValid(content, label) {
  assert.deepEqual(validateWidgetContent(content), [], label);
}

test('departures widget: one compact row per route, soonest first, in every language', () => {
  for (const language of LANGUAGES) {
    const content = buildDeparturesWidget({
      title: 'Gares',
      passages: GARES,
      readAt: NOW,
      count: 6,
      language,
      now: NOW,
      timeZone: TZ,
    });
    assertValid(content, language);
    const [heading, caption, status] = content.components;
    assert.equal(heading.text, 'Gares');
    assert.match(caption.text, /^LiA · .*17:41/);
    assert.equal(status.items.length, 6);
  }
  const fr = buildDeparturesWidget({
    title: 'Gares',
    passages: GARES,
    readAt: NOW,
    count: 4,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assert.deepEqual(
    fr.components[2].items.map((item) => [item.label, item.value]),
    [
      ['B → LA PLAGE', 'À l’approche · 11 min'],
      ['A → GRAND HAMEAU', '2 min · 12 min'],
      ['C3 → GRAND HAMEAU HPE', '2 min · 14 min'],
      ['21 → ETRETAT GRANDVAL', '3 min · 18:45'],
    ],
  );
});

test('departures widget: a cancelled trip and a late one colour their row', () => {
  const passages = [
    passage({ time: '17:45', cancelled: true, trip: 'C1' }),
    passage({ time: '17:53', trip: 'C2' }),
    passage({ time: '17:43', line: 'C3', destination: 'GRAVILLE', delay: 6 }),
    passage({ time: '17:47', line: 'B', destination: 'PRE FLEURI' }),
  ].sort((a, b) => a.at - b.at);
  const content = buildDeparturesWidget({
    title: 'Gares',
    passages,
    readAt: NOW,
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(content, 'troubled');
  assert.deepEqual(
    content.components[2].items.map((item) => [item.label, item.value, item.color]),
    [
      ['B → PRE FLEURI', '5 min', 'success'],
      ['C3 → GRAVILLE', '7 min', 'warning'],
      ['A → GRAND HAMEAU', 'supprimé 17:45 · 11 min', 'warning'],
    ],
  );
});

test('departures widget: the two next trips, the cancellations of the hour, the colour of what is shown', () => {
  const rows = (passages) =>
    buildDeparturesWidget({
      title: 'Gares',
      passages: passages.sort((a, b) => a.at - b.at),
      readAt: NOW,
      count: 6,
      language: 'fr',
      now: NOW,
      timeZone: TZ,
    }).components[2].items.map((item) => [item.label, item.value, item.color]);
  // A cancellation after the two next trips is shown: it explains the orange.
  assert.deepEqual(
    rows([
      passage({ time: '17:47', destination: 'LA PLAGE' }),
      passage({ time: '17:57', destination: 'LA PLAGE' }),
      passage({ time: '18:07', destination: 'LA PLAGE', cancelled: true }),
    ]),
    [['A → LA PLAGE', '5 min · 15 min · supprimé 18:07', 'warning']],
  );
  // A cancellation between two trips does not hide the second one.
  assert.deepEqual(
    rows([
      passage({ time: '17:47', destination: 'LA PLAGE' }),
      passage({ time: '17:57', destination: 'LA PLAGE', cancelled: true }),
      passage({ time: '18:07', destination: 'LA PLAGE' }),
    ]),
    [['A → LA PLAGE', '5 min · supprimé 17:57 · 25 min', 'warning']],
  );
  // Beyond the hour, the same service day: still two trips.
  assert.deepEqual(rows([passage({ time: '23:55' }), passage({ time: '24:05' })]), [
    ['A → GRAND HAMEAU', '23:55 · 00:05', 'success'],
  ]);
  // Too long for one line: the trip after the next goes first, then the
  // latest cancellations; the next trip that runs always stays.
  const far = (fields) => passage({ destination: 'GRAND HAMEAU HPE', ...fields });
  assert.deepEqual(
    rows([
      far({ time: '17:44', cancelled: true }),
      far({ time: '17:45', cancelled: true }),
      far({ time: '17:48' }),
      far({ time: '18:02' }),
    ]),
    [['A → GRAND HAMEAU HPE', 'supprimé 17:44 · 6 min', 'warning']],
  );
  // A row cut down to its next trip is no longer orange for what it hides.
  const longest = (fields) =>
    passage({
      destination: 'Ecoles L.Palazy - J.Ferry vers Estagnol - Ch.Long - Terrimas',
      ...fields,
    });
  assert.deepEqual(
    rows([longest({ time: '17:45', cancelled: true }), longest({ time: '17:48' })]).map(
      ([, value, color]) => [value, color],
    ),
    [['6 min', 'success']],
  );
});

test('departures widget: times beyond an hour, nothing announced', () => {
  const options = { language: 'en', now: NOW, timeZone: TZ };
  const late = [passage({ time: '17:47' }), passage({ time: '24:10', realtime: false })];
  assert.equal(routeValue(late, options), '5 min · 00:10');
  // A night passage of the same service day stays a plain time; the next
  // service day says its day, and only the next passage is shown then.
  assert.equal(routeValue([passage({ time: '24:30' })], options), '00:30');
  const timetable = (time) => passage({ time, realtime: false });
  const morning = buildDeparturesWidget({
    title: 'Mairie',
    passages: [timetable('28:50'), timetable('29:20')],
    readAt: NOW,
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(morning, 'tomorrow');
  assert.equal(morning.components[2].items[0].value, 'demain 04:50');
  assert.equal(routeValue([timetable('53:10')], options), 'Mon 05:10');
  const empty = buildDeparturesWidget({
    title: 'Mairie',
    passages: [],
    readAt: NOW,
    count: 6,
    language: 'de',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(empty, 'empty');
  assert.equal(empty.components[1].text, 'Keine Abfahrt angekündigt. LiA · aktualisiert um 17:41.');
  assert.equal(empty.ttl_seconds, 300);
});

test('departures widget: several stops in one list, a row per stop then its routes', () => {
  const content = buildDeparturesWidget({
    boards: [
      { title: 'Gares', label: 'Gares', passages: GARES, readAt: NOW },
      {
        title: 'Lycée C. Monet',
        label: 'Lycée C. Monet',
        passages: FUNICULAR,
        readAt: NOW - 60000,
      },
      { title: 'Mairie', label: 'Mairie', passages: [], readAt: NOW },
    ],
    count: 6,
    language: 'fr',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(content, 'several');
  const [heading, caption, status] = content.components;
  assert.equal(heading.text, 'Gares · Lycée C. Monet · Mairie');
  assert.equal(caption.text, 'LiA');
  assert.equal(status.items[0].icon, 'map-pin');
  assert.equal(status.items[0].value, 'lu à 17:41');
  // The funicular, every 10 minutes, read a minute before.
  const funicular = status.items.findIndex((item) => item.label === 'Lycée C. Monet');
  assert.deepEqual(
    status.items.slice(funicular, funicular + 2).map((item) => [item.label, item.value]),
    [
      ['Lycée C. Monet', 'lu à 17:40'],
      ['FUNI → Pl. Thiers', '8 min · 18 min'],
    ],
  );
  assert.equal(status.items.at(-1).value, 'Aucun passage annoncé');
  assert.ok(status.items.length <= 10);
});

test('traffic widget: states, messages under way and coming, in every language', () => {
  const traffic = parseTraffic({
    alerts: [
      rawAlert(),
      rawAlert({
        id: 'info-a',
        routeIds: ['8-A'],
        header: 'Horaires de fin d’année',
        description: 'Le 31 décembre, le tram circule toute la nuit.',
        url: 'https://www.transports-lia.fr/fin-annee.pdf',
      }),
      rawAlert({
        id: 'c3',
        routeIds: ['8-C3'],
        header: 'TR/C3/Dev/ CODE',
        description:
          'Travaux cours de la République : la ligne C3 est déviée. Arrêts non desservis : "Schuman".',
        periods: [{ start: NOW / 1000 + 2 * 86400, end: NOW / 1000 + 2 * 86400 + 5 * 3600 }],
      }),
      rawAlert({
        id: 'funi',
        routeIds: ['8-FUNI'],
        effect: 2,
        header: 'C30 Funiculaire : arrêt technique',
        description: 'Le funiculaire est indisponible pour maintenance.',
        periods: [{ start: 1796374800, end: 1796634000 }],
      }),
    ],
  });
  const lines = [
    line('8-C2', 'C2'),
    line('8-A', 'A', 'tram'),
    line('8-C3', 'C3'),
    line('8-FUNI', 'FUNI', 'funicular'),
    line('8-C1', 'C1'),
  ].map((entry) => ({ line: entry, traffic: lineTraffic(traffic, entry.id, NOW) }));
  for (const language of LANGUAGES) {
    const content = buildTrafficWidget({ lines, readAt: NOW, language, now: NOW, timeZone: TZ });
    assertValid(content, language);
  }
  const fr = buildTrafficWidget({ lines, readAt: NOW, language: 'fr', now: NOW, timeZone: TZ });
  const [heading, status, cards, caption] = fr.components;
  assert.equal(heading.text, 'Trafic LiA');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value, item.color]),
    [
      ['Ligne C2', 'Trafic perturbé', 'warning'],
      ['Tram A', 'Info trafic', 'info'],
      ['Ligne C3', 'Trafic normal', 'success'],
      ['Funiculaire', 'Trafic très perturbé', 'danger'],
      ['Ligne C1', 'Trafic normal', 'success'],
    ],
  );
  // Under way, the heaviest first, then the coming ones, with their period.
  assert.deepEqual(
    cards.items.map((item) => [item.title, item.badge.text, item.subtitle]),
    [
      [
        'Funiculaire : arrêt technique',
        'Funiculaire',
        'Forte perturbation · 04/12 10:00 → 07/12 10:00',
      ],
      ['Travaux rue de Paris - Ligne C2', 'Ligne C2', 'Perturbation · 16:41 → 20:41'],
      ['Horaires de fin d’année', 'Tram A', 'Information · 16:41 → 20:41'],
      [
        'Travaux cours de la République : la ligne C3 est déviée.',
        'Ligne C3',
        'À venir · 07/12 17:41 → 07/12 22:41',
      ],
    ],
  );
  assert.match(cards.items[1].description, /non desservis/);
  assert.equal(cards.items[2].links[0].url, 'https://www.transports-lia.fr/fin-annee.pdf');
  assert.equal(caption.text, 'LiA · mis à jour à 17:41');
  // Nothing to say.
  const calm = buildTrafficWidget({
    lines: [lines[4]],
    readAt: NOW,
    language: 'es',
    now: NOW,
    timeZone: TZ,
  });
  assertValid(calm, 'calm');
  assert.equal(
    calm.components[2].text,
    'Ningún aviso de tráfico para estas líneas. LiA · actualizado a las 17:41.',
  );
});

test('messages and settings', () => {
  assertValid(messageContent('Hello'), 'message');
  assert.equal(readCount(undefined, BOARD_COUNT), BOARD_COUNT.default);
  assert.equal(readCount('99', BOARD_COUNT), BOARD_COUNT.max);
  assert.equal(readCount(0, BOARD_COUNT), BOARD_COUNT.min);
  assert.equal(shortDate(Date.parse('2026-12-31T22:59:00Z'), TZ), '31/12');
  assert.equal(shortDate(null, TZ), '');
  assert.equal(dateText(Date.parse('2026-12-05T15:48:00Z'), NOW, TZ), '16:48');
  assert.equal(dateText(Date.parse('2026-12-01T20:31:00Z'), NOW, TZ), '01/12 21:31');
  assert.equal(dateText(null, NOW, TZ), '');
});
