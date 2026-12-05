import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  plainText,
  titleOf,
  linkOf,
  readableHeader,
  alertState,
  messageOf,
  parseTraffic,
  messageAt,
  lineTraffic,
  seriousMessages,
} from '../src/traffic.js';
import { decodeFeed } from '../src/gtfs-rt.js';
import { ALERTS, NOW, rawAlert } from './helpers/fixtures.js';

const HOUR = 3600;
const now = NOW / 1000;

test('texts: plain, a title, a link', () => {
  assert.equal(plainText(' Ligne 6 <br/>déviée\r\n\n  ce soir '), 'Ligne 6\ndéviée\nce soir');
  assert.equal(
    titleOf('', 'La ligne 98 est déviée par les avenues du 8 mai 1945. Arrêts non desservis…'),
    'La ligne 98 est déviée par les avenues du 8 mai 1945.',
  );
  assert.equal(
    linkOf('https://www.transports-lia.fr/travaux/a b.pdf'),
    'https://www.transports-lia.fr/travaux/a%20b.pdf',
  );
  assert.equal(linkOf('http://insecure.fr'), '');
  // A header that reads as an internal code gives way to the text; dates do not.
  assert.equal(readableHeader('    TR/L17/Dev/ TRL17Dev- 17DEV  2 SENSRUGBY'), false);
  assert.equal(readableHeader('Les 25/12/26 & 01/01/27 : Horaires Exceptionnels'), true);
  assert.equal(readableHeader('Du 30/11 au 03/12 : Travaux rue de Paris'), true);
  // The code of the passenger information message of LiA is dropped.
  assert.equal(
    messageOf(rawAlert({ header: 'C10 Validation BIV DECAUX' })).title,
    'Validation BIV DECAUX',
  );
  assert.equal(messageOf(rawAlert({ header: 'C2 déviée' })).title, 'C2 déviée');
  assert.equal(messageOf(rawAlert({ header: 'Ligne C2 déviée' })).title, 'Ligne C2 déviée');
});

test('the weight of an alert: its effect, its severity, else its words', () => {
  const state = (fields, text = '') => alertState(rawAlert(fields), text);
  assert.equal(state({ effect: 1 }), 'major');
  assert.equal(state({ effect: 4 }), 'disrupted');
  assert.equal(state({ effect: 6 }), 'info');
  assert.equal(state({ severity: 4 }), 'major');
  // REDUCED_SERVICE for a line closed: its words raise it.
  assert.equal(state({ effect: 2 }, 'Le funiculaire est indisponible.'), 'major');
  assert.equal(state({ effect: 2 }, 'La ligne C2 est limitée à Grand Quai.'), 'disrupted');
  assert.equal(state({ effect: 5 }, 'Aucun tram ce soir.'), 'info');
  assert.equal(state({}, 'Aucun tramway entre Gares et La Plage.'), 'major');
  assert.equal(state({}, 'Pas de funiculaire ce week-end.'), 'major');
  assert.equal(state({}, 'La ligne C2 est déviée.'), 'disrupted');
  assert.equal(state({}, 'Arrêts non desservis dans les 2 sens.'), 'disrupted');
  assert.equal(state({}, 'Nouvel arrêt Schuman.'), 'info');
});

test('the real alerts of LiA: information for the whole network, no line', () => {
  // "Je monte ! Je valide !" and a survey: neither names a line or a stop.
  const traffic = parseTraffic(decodeFeed(ALERTS));
  assert.deepEqual(traffic.messages, []);
  assert.equal(lineTraffic(traffic, '8-A', NOW).state, 'normal');
  // Read alone, the code of the header is gone.
  const [validate] = decodeFeed(ALERTS).alerts;
  assert.deepEqual(
    [messageOf(validate).title, messageOf(validate).state],
    ['Validation BIV DECAUX', 'info'],
  );
});

test('a platform alert concerns the lines calling there', () => {
  const message = messageOf(rawAlert({ routeIds: [], stopIds: ['3959'] }), (stopId) =>
    stopId === '3959' ? ['8-A', '8-B'] : [],
  );
  assert.deepEqual(message.lineIds, ['8-A', '8-B']);
  // No line at all: dropped.
  assert.deepEqual(parseTraffic({ alerts: [rawAlert({ routeIds: [] })] }).messages, []);
});

test('periods: under way, coming, over; the state of a line', () => {
  const base = messageOf(rawAlert());
  assert.equal(messageAt(base, NOW).coming, false);
  assert.equal(messageAt({ ...base, periods: [] }, NOW).start, null);
  assert.equal(
    messageAt(
      { ...base, periods: [{ start: (now - 5 * HOUR) * 1000, end: (now - HOUR) * 1000 }] },
      NOW,
    ),
    null,
  );
  const traffic = parseTraffic({
    alerts: [
      rawAlert({ id: 'detour' }),
      rawAlert({ id: 'cut', effect: 1, periods: [{ start: now - 600, end: null }] }),
      rawAlert({
        id: 'soon',
        header: 'Match au stade Océane',
        description: 'Desserte renforcée.',
        periods: [{ start: now + 24 * HOUR, end: now + 28 * HOUR }],
      }),
      rawAlert({ id: 'later', periods: [{ start: now + 5 * 24 * HOUR, end: null }] }),
    ],
  });
  const line = lineTraffic(traffic, '8-C2', NOW);
  assert.equal(line.state, 'major');
  assert.equal(line.since, NOW - 600000);
  assert.deepEqual(
    line.messages.map((m) => m.id),
    ['cut', 'detour'],
  );
  assert.deepEqual(
    line.upcoming.map((m) => m.id),
    ['soon'],
  );
  assert.equal(seriousMessages(line).length, 2);
  assert.equal(lineTraffic(traffic, '8-C1', NOW).state, 'normal');
  assert.equal(lineTraffic(null, '1', NOW).state, 'unknown');
  const info = parseTraffic({ alerts: [rawAlert({ effect: 6 })] });
  assert.deepEqual(
    [lineTraffic(info, '8-C2', NOW).state, lineTraffic(info, '8-C2', NOW).since],
    ['info', null],
  );
});
