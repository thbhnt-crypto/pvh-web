/*
 * Run from the repository root:
 * node backend/src/test/resources/portal-fixtures/generate-oracle.cjs
 *
 * The Worker reads fixture bytes via a fetch stub. An unmatched request fails locally.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = 'phan-van-hon-local/web-chinh/worker';
const fixtures = process.argv[2] || __dirname;
const rawCaptures = process.argv.length > 2;
const entry = fs.readFileSync(path.join(worker, 'index.js'), 'utf8').split('export default {')[0];
const updates = fs.readFileSync(path.join(worker, 'official-updates.js'), 'utf8');
const bodies = new Map();
const sandbox = vm.createContext({
  URL,
  AbortSignal,
  TextDecoder,
  fetch: async (url) => {
    if (!bodies.has(url.href)) throw new Error('Fixture unavailable');
    return new Response(bodies.get(url.href));
  },
});
vm.runInContext(entry + '\n' + updates, sandbox);

const sources = vm.runInContext('officialSources', sandbox);
const rss = new Set(['schoolNews', 'schoolDocuments', 'ministry']);
for (const [key, [, url]] of Object.entries(sources)) {
  const extension = rawCaptures ? 'body' : rss.has(key) ? 'xml' : 'html';
  bodies.set(url, fs.readFileSync(path.join(fixtures, key + '.' + extension)));
}

vm.runInContext(String.raw`
  (async () => {
    const keys = [...new Set(Object.values(updateFeeds).flat())];
    const feeds = Object.fromEntries(await Promise.all(keys.map(async key => [key, await loadOfficialFeed(key)])));
    for (const [key, articles] of Object.entries(feeds)) {
      officialUpdateCache.set(key, {expires: Infinity, promise: Promise.resolve({articles, checkedAt: null, cached: false})});
    }
    const sections = {};
    for (const key of Object.keys(updateFeeds)) {
      const {articles} = await officialUpdateSection(key);
      sections[key] = joinOfficialArticles([], articles);
      if (key === 'documents') {
        for (const article of sections[key]) Object.assign(article, officialDocumentFields(article.title));
      }
    }
    return {feeds, sections};
  })()
`, sandbox).then(result => {
  fs.writeFileSync(path.join(fixtures, 'expected.json'), JSON.stringify(result, null, 2) + '\n');
  console.log('Feeds and records:', Object.entries(result.feeds).map(([key, records]) => key + '=' + records.length).join(', '));
  console.log('Sections and records:', Object.entries(result.sections).map(([key, records]) => key + '=' + records.length).join(', '));
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
