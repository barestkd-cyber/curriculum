/* The profile's Team button carries the team member's name, one button a
 * person (owner, 2026-12-22), so a parent can tell it is not for their
 * other students. Plain Node:
 *     node tests/team-button.test.js
 */
'use strict';
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
const grab = n => { const i = src.indexOf('function ' + n + '('); const a = src.lastIndexOf('async', i);
  const st = (a >= 0 && i - a <= 6) ? a : i; let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(st, k + 1); } };

const ID_A = '11111111-1111-4111-8111-111111111111', ID_B = '22222222-2222-4222-8222-222222222222';

async function buttons(answer) {
  const box = { innerHTML: 'untouched' };
  let sent = null;
  const ctx = vm.createContext({
    String, JSON,
    BTKD: { getSession: async () => ({ access_token: 'a', refresh_token: 'r' }) },
    fetch: async (url, opt) => { sent = JSON.parse(opt.body); return { json: async () => answer }; },
    document: { getElementById: id => (id === 'profileTeamBtns' ? box : null) },
  });
  vm.runInContext(grab('teamCheck'), ctx);
  await ctx.teamCheck();
  return { html: box.innerHTML, sent };
}

function opened(who, session) {
  const win = { location: { href: '' }, opener: {} };
  let done;
  const finished = new Promise(r => { done = r; });
  const ctx = vm.createContext({
    String, encodeURIComponent,
    window: { open: () => win, location: { href: '' } },
    BTKD: { getSession: () => ({ then(fn) { fn(session); done(); return { catch() {} }; } }) },
  });
  vm.runInContext(grab('openTeamApp'), ctx);
  ctx.openTeamApp({ preventDefault() {} }, who);
  return finished.then(() => win.location.href);
}

(async () => {
  let failed = 0;
  const test = async (name, fn) => { try { await fn(); console.log('  ok   ' + name); } catch (e) { failed++; console.error('  FAIL ' + name + ': ' + (e && e.stack || e)); } };

  await test('one team member on the sign-in: one button with their name', async () => {
    const got = await buttons({ team: true, kind: 'assistant', first_name: 'Alex', id: ID_A });
    assert.equal((got.html.match(/<a /g) || []).length, 1);
    assert.ok(got.html.includes('>Team (Alex)</a>'));
    assert.ok(got.html.includes('data-who="' + ID_A + '"'));
  });

  await test('two team members on one sign-in: a button each', async () => {
    const got = await buttons({ team: true, choose: [{ id: ID_A, first_name: 'Alex' }, { id: ID_B, first_name: 'Sam' }] });
    assert.equal((got.html.match(/<a /g) || []).length, 2);
    assert.ok(got.html.includes('>Team (Alex)</a>') && got.html.includes('>Team (Sam)</a>'));
    assert.ok(got.html.includes('data-who="' + ID_B + '"'));
  });

  await test('nobody on the team: no button at all', async () => {
    assert.equal((await buttons({ team: false })).html, '');
  });

  await test('the button only asks; it never ties a sign-in', async () => {
    const got = await buttons({ team: false });
    assert.equal(got.sent.action, 'me');
    assert.ok(!('link' in got.sent));
  });

  await test('a name is text, never markup', async () => {
    const got = await buttons({ team: true, first_name: '<b>x</b>', id: ID_A });
    assert.ok(!got.html.includes('<b>') && got.html.includes('&lt;b&gt;'));
  });

  await test('the link to Class Plan says whose button it was, in the fragment', async () => {
    const url = await opened(ID_B, { access_token: 'acc', refresh_token: 'ref' });
    assert.equal(url, 'https://classplan.barestkd.fit/#token=acc&refresh=ref&who=' + ID_B);
    assert.equal(await opened(ID_B, null), 'https://classplan.barestkd.fit/#who=' + ID_B);
    assert.equal(await opened('not an id', null), 'https://classplan.barestkd.fit/');
  });

  if (failed) process.exitCode = 1;
  console.log('team-button: ' + (6 - failed) + ' passed, ' + failed + ' failed');
})();
