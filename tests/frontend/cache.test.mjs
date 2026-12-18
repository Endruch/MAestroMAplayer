import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.HTMLElement ??= class {};
const load = (name) => import(new URL(`../../custom_components/maestro_player/www/player/${name}`, import.meta.url).href);
const { SearchMixin } = await load('search.js');
const { LibraryMixin } = await load('library.js');
const { MaestroPlayerCard } = await load('card.js');

const tick = () => new Promise((r) => setImmediate(r));

test('search results expire and old entries are removed', (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const c = Object.create(SearchMixin.prototype);
  c._keepFound('a|*', [1]);
  assert.deepEqual(c._foundItems('a|*'), [1]);
  t.mock.timers.tick(5 * 60 * 1000);
  assert.equal(c._foundItems('a|*'), null);
  c._keepFound('b|*', [2]);
  assert.deepEqual([...c._searchCache.keys()], ['b|*']);
});

test('changed sources refresh the source list and drop search results', async () => {
  const c = Object.create(LibraryMixin.prototype);
  let fetched = 0;
  Object.assign(c, {
    _config: { auto_sources: true }, _srcList: 'old', _searchCache: new Map(), _gen: 1,
    _fetchProviders: async () => { fetched += 1; return [{ instance_id: 'tidal' }]; },
    _isCurrent: () => true, _libOpen: () => false,
  });
  c._followSources(['spotify']);
  c._followSources(['spotify']);
  c._followSources(null);
  assert.equal(fetched, 0);
  assert.equal(c._srcList, 'old');
  c._followSources(['spotify', 'tidal']);
  await tick();
  assert.equal(fetched, 1);
  assert.equal(c._srcList, null);
  assert.equal(c._searchCache, null);
  assert.deepEqual(c._providers, [{ instance_id: 'tidal' }]);
});

test('leaving the view releases held sliders', () => {
  const c = Object.create(MaestroPlayerCard.prototype);
  for (const name of ['_sleep', '_queueLive', '_statusLive', '_closeAddMenu']) c[name] = () => {};
  Object.assign(c, { _els: {}, _volFrac: 0.8, _seekFrac: 0.4, _pwPending: true, _roomDrag: { a: true }, _roomSeek: { id: 'a', f: 0.5 } });
  c.disconnectedCallback();
  assert.deepEqual([c._volFrac, c._seekFrac, c._pwPending, c._roomSeek, c._roomDrag], [null, null, null, null, {}]);
});
