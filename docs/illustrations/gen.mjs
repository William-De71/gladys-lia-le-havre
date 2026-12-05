// Builds the widget contents of the illustrations with the integration's own
// code: node gen.mjs <repo> <out.json> (run by render.sh)
//
// The two widgets on a real Saturday evening in Le Havre: the open data of
// LiA read on 2026-12-05 at 17:41 and kept in test/fixtures (the GTFS of
// Gares, the trip updates and the two alerts of that minute) go through the
// real code (src/gtfs.js, src/departures.js, src/traffic.js) and the real
// widget builders (src/widgets.js). Two things are added to show what the
// widgets do, as nothing was cancelled nor disrupted at that minute: the
// second tram A towards Grand Hameau is marked cancelled, and the test alert of the
// fixtures (works on line C2, `alert1()`) is added to the traffic. The real
// alerts of that minute were information for the whole network: they change
// no line, as in the integration.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (path) => import(pathToFileURL(`${repo}/${path}`).href);
const { buildDeparturesWidget, buildTrafficWidget } = await load('src/widgets.js');
const { parseTraffic, lineTraffic } = await load('src/traffic.js');
const { LANGUAGES } = await load('src/i18n.js');
const { NOW, TZ, fixturePassages, ALERTS, alert1, encodeFeed } = await load(
  'test/helpers/fixtures.js',
);
const { decodeFeed } = await load('src/gtfs-rt.js');
const manifest = JSON.parse(readFileSync(`${repo}/gladys-assistant-integration.json`, 'utf8'));

const passages = await fixturePassages('Gares');
// The second tram A towards Grand Hameau cancelled (added, see above).
const hameau = passages.filter((p) => p.line === 'A' && p.destination === 'GRAND HAMEAU');
hameau[1].cancelled = true;
const real = decodeFeed(ALERTS);
const added = decodeFeed(encodeFeed({ alerts: [alert1()] }));
const traffic = parseTraffic({ alerts: [...real.alerts, ...added.alerts] });
const LINES = [
  { id: '8-A', name: 'A', mode: 'tram' },
  { id: '8-B', name: 'B', mode: 'tram' },
  { id: '8-FUNI', name: 'FUNI', mode: 'funicular' },
  { id: '8-C2', name: 'C2', mode: 'bus' },
  { id: '8-C3', name: 'C3', mode: 'bus' },
];
const lines = LINES.map((line) => ({ line, traffic: lineTraffic(traffic, line.id, NOW) }));

const contents = {};
for (const language of LANGUAGES) {
  contents[language] = {
    departures: buildDeparturesWidget({
      title: 'Gares',
      passages,
      readAt: NOW,
      count: 8,
      language,
      now: NOW,
      timeZone: TZ,
    }),
    traffic: buildTrafficWidget({
      lines,
      readAt: NOW - 2 * 60 * 1000,
      language,
      now: NOW,
      timeZone: TZ,
    }),
  };
}
const widgets = Object.fromEntries(
  manifest.widgets.map((w) => [w.key, { icon: w.icon, label: w.label }]),
);
writeFileSync(out, JSON.stringify({ now: NOW, widgets, contents }));
