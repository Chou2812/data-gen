import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const source = readFileSync(new URL('../src/lib/jira.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { commentUrls, representativeComment, lookupJira, jiraCsv, jiraBaseUrl, jiraIssueId } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const qa = 'https://p6-qa.samsung.com/th/microwave-ovens/grill/mg23k3515akst';
assert.deepEqual(commentUrls(`[${qa}|${qa}]\n${qa}\\`), [qa]);
assert.throws(() => jiraBaseUrl('http://jira.example.com'));
assert.equal(jiraBaseUrl('https://jira.example.com/jira/'), 'https://jira.example.com/jira');
assert.equal(
  jiraIssueId('https://jira.secext.samsung.net/browse/WSC20200018-30690?filter=31339'),
  'WSC20200018-30690',
);
const comments = [
  { author: { name: 'SAMSUNGDOTCOM' }, created: '2026-08-01', body: 'https://old.example.com' },
  { author: { displayName: 'samsungdotcom' }, created: '2026-08-03', body: `https://live.example.com ${qa} ${qa}` },
  { author: { name: 'OTHER' }, created: '2026-08-04', body: 'https://other.example.com' },
  { author: { name: 'SAMSUNGDOTCOM' }, created: '2026-08-05', body: 'No link' },
];
assert.equal(representativeComment(comments).url, qa);
assert.deepEqual(representativeComment(comments).urls, [qa]);
const calls = [];
globalThis.fetch = async (url, options) => {
  calls.push(url);
  assert.equal(options.headers.Authorization, undefined);
  assert.equal(options.headers['X-Requested-With'], 'XMLHttpRequest');
  assert.equal(options.redirect, 'error');
  assert.equal(options.credentials, 'include');
  assert.equal(options.headers.Cookie, undefined);
  assert.equal(options.headers.cookie, undefined);
  if (url.includes('/issue/ROOT-1?')) return Response.json({ key: 'ROOT-1', fields: { summary: 'Root', issuelinks: [
    { type: { inward: 'blocked by' }, inwardIssue: { key: 'LINK-2', fields: { summary: 'Linked', issuetype: { name: 'PDP Task' }, status: { name: 'PRODUCTION QA' } } } },
    { type: { outward: 'blocks' }, outwardIssue: { key: 'LINK-3', fields: { summary: 'Restricted', issuetype: { name: 'PDP Task' }, status: { name: 'PRODUCTION' } } } },
  ] } });
  if (url.includes('LINK-3/comment')) return new Response('', { status: 403 });
  if (url.includes('LINK-2/comment')) {
    const start = Number(new URL(url).searchParams.get('startAt'));
    return Response.json({ startAt: start, total: comments.length, comments: comments.slice(start, start + 2) });
  }
  return Response.json({ startAt: 0, total: 0, comments: [] });
};
const progressEvents = [];
const rows = await lookupJira(
  'https://jira.example.com/jira',
  'root-1',
  new AbortController().signal,
  async (status, done, total) => {
    await Promise.resolve();
    progressEvents.push({ status, done, total });
  },
);
assert.equal(rows.length, 2);
assert.equal(rows[0].url, qa);
assert.equal(rows[0].relationship, 'blocked by');
assert.equal(rows[1].relationship, 'blocks');
assert.match(rows[1].error, /403/);
assert.ok(!calls.some(url => url.includes('ROOT-1/comment')));
assert.ok(calls.some(url => url.includes('startAt=2')));
assert.deepEqual(progressEvents.at(-1), {
  status: 'Loaded 2/2: LINK-3',
  done: 2,
  total: 2,
});
assert.ok(jiraCsv([{ ...rows[0], title: '=FORMULA' }]).includes("'=FORMULA"));
console.log('Jira checks passed: URL deduplication, author/latest selection, QA preference, pagination, bidirectional links, partial failures, CSV safety.');

let authHeader;
globalThis.fetch = async (_url, options) => {
  authHeader = options.headers.Authorization;
  return Response.json({ errorMessages: ['Gateway rejected session'] }, { status: 498 });
};
await assert.rejects(
  lookupJira('https://jira.example.com', 'ROOT-1', new AbortController().signal, () => {}),
  error => error.message.includes('HTTP 498') && error.message.includes('Gateway rejected session'),
);
assert.equal(authHeader, undefined);
globalThis.fetch = async () => new Response('<html><script>secret</script></html>', { status: 498, headers: { 'content-type': 'text/html' } });
await assert.rejects(
  lookupJira('https://jira.example.com', 'ROOT-1', new AbortController().signal, () => {}),
  error => error.message.includes('non-JSON error page') && !error.message.includes('secret'),
);
console.log('Jira authentication checks passed: cookie session, 498 diagnostics, HTML error handling.');

for (const status of [401, 403, 498]) {
  let attempts = 0;
  globalThis.fetch = async (_url, options) => {
    attempts++;
    assert.equal(options.credentials, 'include');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.headers.Cookie, undefined);
    assert.equal(options.headers.cookie, undefined);
    return new Response('Authentication rejected', { status, headers: { 'content-type': 'text/plain' } });
  };
  await assert.rejects(lookupJira('https://jira.example.com', 'ROOT-1', new AbortController().signal, () => {}), new RegExp(`HTTP ${status}`));
  assert.equal(attempts, 1, 'Authentication errors must never trigger a cookie retry');
}
console.log('Jira session checks passed: cookies included, no Authorization header, no authentication retries.');

const allowedStatuses = ['PRODUCTION QA', 'PRODUCTION', 'FINAL QA', 'READY FOR LIVE', 'KNOX APPROVAL'];
const filteredCalls = [];
globalThis.fetch = async (url) => {
  filteredCalls.push(url);
  if (url.includes('/issue/ROOT-1?')) return Response.json({ key: 'ROOT-1', fields: { issuelinks: [
    ...allowedStatuses.map((name, index) => ({
      type: { outward: 'blocks' },
      outwardIssue: { key: `PASS-${index}`, fields: { summary: name, issuetype: { name: 'PDP Task' }, status: { name } } },
    })),
    { type: { inward: 'blocked by' }, inwardIssue: { key: 'SKIP-1', fields: { summary: 'Wrong type', issuetype: { name: 'Task' }, status: { name: 'PRODUCTION' } } } },
    { type: { outward: 'blocks' }, outwardIssue: { key: 'SKIP-2', fields: { summary: 'Wrong status', issuetype: { name: 'PDP Task' }, status: { name: 'IN PROGRESS' } } } },
    { type: { outward: 'blocks' }, outwardIssue: { key: 'FETCH-1', fields: { summary: 'Missing metadata' } } },
  ] } });
  if (url.includes('/issue/FETCH-1?')) return Response.json({ key: 'FETCH-1', fields: {
    summary: 'Resolved metadata', issuetype: { name: 'PDP Task' }, status: { name: 'FINAL QA' },
  } });
  assert.ok(!url.includes('SKIP-'), 'Excluded issues must not load comments');
  return Response.json({ startAt: 0, total: 0, comments: [] });
};
const filteredRows = await lookupJira('https://jira.example.com', 'ROOT-1', new AbortController().signal, () => {});
assert.deepEqual(filteredRows.map(row => row.key), [...allowedStatuses.map((_, index) => `PASS-${index}`), 'FETCH-1']);
assert.ok(filteredCalls.some(url => url.includes('FETCH-1?fields=summary,issuetype,status')));
globalThis.fetch = async () => Response.json({ key: 'ROOT-1', fields: { issuelinks: [
  { type: { outward: 'blocks' }, outwardIssue: { key: 'SKIP-1', fields: { issuetype: { name: 'Bug' }, status: { name: 'FINAL QA' } } } },
] } });
assert.deepEqual(await lookupJira('https://jira.example.com', 'ROOT-1', new AbortController().signal, () => {}), []);
console.log('Jira filtering checks passed: all five statuses, excluded type/status, missing metadata, no matches.');
