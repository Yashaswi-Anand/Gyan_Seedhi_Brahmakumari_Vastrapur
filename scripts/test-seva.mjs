/* Tests for Mansa Seva (src/seva).
   Run: npm run test:seva
     Part 1 (always): the dates, sums, checks and the joining of two copies in src/seva/logic.js.
     Part 2 (when FIRESTORE_EMULATOR=host:port is set): firestore.rules for seva_program and
       seva_hours, against a local Firestore emulator only. It never touches the live database.
   Start the emulator with the project's rules first, e.g.
     java -jar ~/.cache/firebase/emulators/cloud-firestore-emulator-*.jar --host 127.0.0.1 --port 8085 --rules firestore.rules */
import assert from 'node:assert/strict';
import * as S from '../src/seva/logic.js';

let passed = 0;
const failed = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(`  ✗ ${name}\n    ${e.message.split('\n').join('\n    ')}`);
  }
}

const TODAY = '2026-12-22';
const NOW = Date.parse('2026-12-22T10:00:00Z');
let tick = 0;
const clock = () => NOW + (tick += 5000); // every action 5 seconds after the last
const rand = () => 0.5;

/** A state with one program: 100 hours from 22 Dec 2026 at 2 hours a day. */
function start(total = '100', daily = '2') {
  const res = S.checkProgram({ name: 'World peace', start: TODAY, total, daily });
  assert.ok(res.ok);
  return S.withNewProgram(S.emptySeva(), res.value, clock(), rand);
}
/** Adds hours the way the app does: check, then save. */
function add(state, programId, date, hours, today = TODAY) {
  const p = state.programs[programId];
  const now = clock();
  const res = S.checkEntry({ date, hours }, p, S.entriesOf(state, programId), today, now);
  if (!res.ok) return { state, error: res.error, left: res.left };
  return S.withEntry(state, programId, res.value, today, now, rand);
}
const view = (state, id, today = TODAY) => S.progressOf(state.programs[id], S.entriesOf(state, id), today);

console.log('\nMansa Seva: program dates');

await test('100 hours at 2 a day from 22 Dec 2026 = 50 days, ending 9 Feb 2027 (start date is day 1)', () => {
  assert.equal(S.programDays(100, 2), 50);
  assert.equal(S.expectedEndDate('2026-12-22', 100, 2), '2027-02-09');
  assert.equal(S.shiftDate('2026-12-22', 49), '2027-02-09');
});

await test('the end date follows the start date, the total hours and the daily hours', () => {
  assert.equal(S.expectedEndDate('2026-12-22', 2, 2), '2026-12-22'); // one day
  assert.equal(S.expectedEndDate('2026-12-22', 3, 2), '2026-12-23'); // a part day counts as a day
  assert.equal(S.expectedEndDate('2027-01-01', 100, 2), '2027-02-19');
  assert.equal(S.expectedEndDate('2026-12-22', 100, 1), '2027-03-31');
  assert.equal(S.expectedEndDate('2026-12-22', 100, 2.5), '2027-01-30');
  assert.equal(S.expectedEndDate('2028-02-28', 4, 2), '2028-02-29'); // leap year
});

await test('the staircase: a step for each day, and a day\'s hours fill one step', () => {
  const p = { total: 100, daily: 2 };
  assert.deepEqual(S.stairOf(p, 0), { steps: 50, full: 0, part: 0 });
  assert.deepEqual(S.stairOf(p, 2), { steps: 50, full: 1, part: 0 });
  assert.deepEqual(S.stairOf(p, 3), { steps: 50, full: 1, part: 0.5 });
  assert.deepEqual(S.stairOf(p, 100), { steps: 50, full: 50, part: 0 });
  assert.deepEqual(S.stairOf(p, 250), { steps: 50, full: 50, part: 0 }); // never above the top
  assert.deepEqual(S.stairOf({ total: 20, daily: 1 }, 5), { steps: 20, full: 5, part: 0 });
  // 5 hours at 2 a day: three steps, and the last one holds only 1 hour
  assert.deepEqual(S.stairOf({ total: 5, daily: 2 }, 4.5), { steps: 3, full: 2, part: 0.5 });
  assert.deepEqual(S.stairOf({ total: 0.3, daily: 0.1 }, 0.2), { steps: 3, full: 2, part: 0 });
});

console.log('\nMansa Seva: hours typed by the person');

await test('hours: whole and decimal numbers above zero only', () => {
  assert.equal(S.parseHours('2'), 2);
  assert.equal(S.parseHours(' 1.5 '), 1.5);
  assert.equal(S.parseHours('0,25'), 0.25);
  for (const bad of ['', '0', '0.0', '-1', 'abc', '1.234', '1e3', '2 hours', '.5', '1.', null, undefined]) {
    assert.equal(S.parseHours(bad), null, `"${bad}"`);
  }
  assert.equal(S.formatHours(2), '2');
  assert.equal(S.formatHours(2.5), '2.5');
  assert.equal(S.formatHours(0.1 + 0.2), '0.3');
});

await test('program form: name, start date, total hours and daily hours are all needed', () => {
  const r = S.checkProgram({ name: '  ', start: '', total: '', daily: '' });
  assert.deepEqual(r.errors, { name: 'REQUIRED', start: 'BAD_DATE', total: 'REQUIRED', daily: 'REQUIRED' });
  assert.equal(S.checkProgram({ name: 'A', start: '2026-02-30', total: '10', daily: '2' }).errors.start, 'BAD_DATE');
  assert.equal(S.checkProgram({ name: 'A', start: TODAY, total: '-5', daily: '2' }).errors.total, 'BAD_HOURS');
  assert.equal(S.checkProgram({ name: 'A', start: TODAY, total: '0', daily: '2' }).errors.total, 'BAD_HOURS');
  assert.equal(S.checkProgram({ name: 'A', start: TODAY, total: '999999', daily: '2' }).errors.total, 'TOO_MANY');
  assert.equal(S.checkProgram({ name: 'A', start: TODAY, total: '10', daily: '25' }).errors.daily, 'OVER_DAY');
  assert.equal(S.checkProgram({ name: 'x'.repeat(81), start: TODAY, total: '10', daily: '2' }).errors.name, 'TOO_LONG');
  const ok = S.checkProgram({ name: '  World   peace ', start: TODAY, total: '100', daily: '2' });
  assert.deepEqual(ok.value, { name: 'World peace', start: TODAY, total: 100, daily: 2 });
});

console.log('\nMansa Seva: progress');

await test('10, 25, 50, 75 and 100 hours of 100 = 10%, 25%, 50%, 75% and 100%', () => {
  let { state, program } = start();
  const steps = [[10, 10], [15, 25], [24, 49], [1, 50], [24, 74], [1, 75], [24, 99], [1, 100]];
  const LAST = '2026-12-31'; // the day the last hours are added
  let day = 0;
  for (const [hours, total] of steps) {
    const out = add(state, program.id, S.shiftDate(TODAY, day++), String(hours), LAST);
    assert.ok(!out.error, out.error);
    state = out.state;
    const v = view(state, program.id, LAST);
    assert.equal(v.done, total);
    assert.equal(v.remaining, 100 - total);
    assert.equal(v.percent, total);
    assert.equal(out.completedNow, total === 100);
  }
  assert.equal(state.programs[program.id].completedOn, LAST);
});

await test('a new program has 0 hours, 0% and all hours remaining', () => {
  const { state, program } = start();
  const v = view(state, program.id);
  assert.deepEqual([v.done, v.remaining, v.percent, v.completed, v.days, v.end], [0, 100, 0, false, 50, '2027-02-09']);
  assert.equal(v.daysLeft, 50);
  assert.equal(S.activeProgram(state).id, program.id);
});

await test('decimal hours add up exactly (0.1 + 0.2 + 0.7 = 1)', () => {
  let { state, program } = start('1', '1');
  for (const h of ['0.1', '0.2']) state = add(state, program.id, TODAY, h).state;
  assert.equal(view(state, program.id).done, 0.3);
  assert.equal(view(state, program.id).remaining, 0.7);
  const last = add(state, program.id, TODAY, '0.7');
  assert.equal(last.completedNow, true);
  assert.equal(view(last.state, program.id).percent, 100);
});

console.log('\nMansa Seva: adding hours');

await test('zero, negative and badly typed hours are refused', () => {
  const { state, program } = start();
  for (const h of ['0', '-2', '', 'two', '1.234']) assert.equal(add(state, program.id, TODAY, h).error, 'BAD_HOURS', h);
});

await test('dates: not in the future, not before the program starts, must be a real date', () => {
  const { state, program } = start();
  assert.equal(add(state, program.id, '2026-12-23', '1').error, 'FUTURE_DATE');
  assert.equal(add(state, program.id, '2026-12-21', '1').error, 'BEFORE_START');
  assert.equal(add(state, program.id, '2026-13-01', '1').error, 'BAD_DATE');
  assert.equal(add(state, program.id, '', '1').error, 'BAD_DATE');
});

await test('hours can never go above the target', () => {
  let { state, program } = start('10', '2');
  state = add(state, program.id, TODAY, '8').state;
  const over = add(state, program.id, TODAY, '2.5');
  assert.equal(over.error, 'OVER_TARGET');
  assert.equal(over.left, 2);
  const done = add(state, program.id, TODAY, '2');
  assert.equal(done.completedNow, true);
  assert.equal(add(done.state, program.id, TODAY, '1').error, 'COMPLETED');
});

await test('several entries on one date are kept and shown with the day total; a day holds 24 hours at most', () => {
  let { state, program } = start();
  state = add(state, program.id, TODAY, '1').state;
  state = add(state, program.id, TODAY, '1.5').state;
  const hist = S.historyOf(S.entriesOf(state, program.id));
  assert.equal(hist.length, 1);
  assert.equal(hist[0].total, 2.5);
  assert.equal(hist[0].items.length, 2);
  assert.equal(view(state, program.id).today, 2.5);
  assert.equal(add(state, program.id, TODAY, '22').error, 'OVER_DAY');
  assert.ok(!add(state, program.id, TODAY, '21.5').error);
});

await test('a double tap does not save the same entry twice; the same hours later in the day are fine', () => {
  const { state, program } = start();
  const now = clock();
  const first = S.withEntry(state, program.id, { date: TODAY, hours: 1 }, TODAY, now, rand).state;
  const p = first.programs[program.id];
  assert.equal(S.checkEntry({ date: TODAY, hours: '1' }, p, S.entriesOf(first, program.id), TODAY, now + 400).error, 'DUPLICATE');
  assert.equal(S.checkEntry({ date: TODAY, hours: '1' }, p, S.entriesOf(first, program.id), TODAY, now + 60000).ok, true);
});

await test('history is by date, newest first', () => {
  let { state, program } = start();
  const later = '2026-12-25';
  for (const [d, h] of [['2026-12-22', '1'], ['2026-12-24', '2'], ['2026-12-23', '3'], ['2026-12-24', '0.5']]) {
    const out = add(state, program.id, d, h, later);
    assert.ok(!out.error, out.error);
    state = out.state;
  }
  const hist = S.historyOf(S.entriesOf(state, program.id));
  assert.deepEqual(hist.map((d) => [d.date, d.total]), [['2026-12-24', 2.5], ['2026-12-23', 3], ['2026-12-22', 1]]);
});

await test('removing a wrong entry brings the hours back; a completed program keeps its hours', () => {
  let { state, program } = start('10', '2');
  const a = add(state, program.id, TODAY, '4');
  state = S.withoutEntry(a.state, a.entry.id, clock());
  assert.equal(view(state, program.id).done, 0);
  assert.ok(state.dirty[`h:${a.entry.id}`]);
  const b = add(state, program.id, TODAY, '10');
  assert.equal(b.completedNow, true);
  const after = S.withoutEntry(b.state, b.entry.id, clock());
  assert.equal(view(after, program.id).done, 10);
});

console.log('\nMansa Seva: programs');

await test('changing a running program: target must stay above the hours done, start not after an entry', () => {
  let { state, program } = start();
  state = add(state, program.id, TODAY, '6').state;
  const entries = S.entriesOf(state, program.id);
  const p = state.programs[program.id];
  assert.equal(S.checkProgram({ name: 'A', start: TODAY, total: '6', daily: '2' }, p, entries).errors.total, 'BELOW_DONE');
  assert.equal(S.checkProgram({ name: 'A', start: '2026-12-23', total: '50', daily: '2' }, p, entries).errors.start, 'AFTER_ENTRY');
  const ok = S.checkProgram({ name: 'New name', start: '2026-12-20', total: '50', daily: '5' }, p, entries);
  state = S.withProgramChange(state, program.id, ok.value, clock());
  const v = view(state, program.id);
  assert.deepEqual([v.total, v.done, v.percent, v.end], [50, 6, 12, '2026-12-29']);
});

await test('a new program becomes the active one; the earlier one stays in the list', () => {
  const first = start();
  const v = S.checkProgram({ name: 'Second', start: TODAY, total: '20', daily: '1' }).value;
  const second = S.withNewProgram(first.state, v, clock(), rand);
  assert.equal(S.activeProgram(second.state).id, second.program.id);
  assert.deepEqual(S.programList(second.state).map((p) => p.name), ['Second', 'World peace']);
  assert.notEqual(second.program.id, first.program.id);
});

console.log('\nMansa Seva: two phones, one number');

const remoteOf = (state) => ({
  programs: Object.values(state.programs).map((p) => ({ ...p, ...(p.completedOn ? {} : { completedOn: undefined }) })),
  hours: Object.values(state.hours).filter((e) => !e.deleted),
});
const sent = (state) => ({ ...state, dirty: {} });

await test('a new phone gets every program and entry from Firestore', () => {
  let { state, program } = start();
  state = add(state, program.id, TODAY, '3').state;
  const fresh = S.mergeSeva(S.emptySeva(), remoteOf(state), TODAY);
  assert.equal(view(fresh, program.id).done, 3);
  assert.deepEqual(fresh.dirty, {});
});

await test('hours added on two phones are both counted, and reaching the target completes the program', () => {
  let { state, program } = start('10', '2');
  const base = sent(state);
  const phoneA = add(base, program.id, TODAY, '6').state; // not sent yet
  const phoneB = sent(add(base, program.id, TODAY, '4').state); // already in Firestore
  const merged = S.mergeSeva(phoneA, remoteOf(phoneB), TODAY);
  assert.equal(view(merged, program.id).done, 10);
  assert.equal(merged.programs[program.id].completedOn, TODAY);
  assert.ok(merged.dirty[`p:${program.id}`]);
});

await test('an entry removed on another phone goes away here; one removed here stays removed', () => {
  let { state, program } = start();
  const a = add(state, program.id, TODAY, '2');
  const b = add(a.state, program.id, TODAY, '3');
  const both = sent(b.state);
  // the other phone removed entry a: Firestore has only b
  const remote = { programs: remoteOf(both).programs, hours: [both.hours[b.entry.id]] };
  assert.equal(view(S.mergeSeva(both, remote, TODAY), program.id).done, 3);
  // this phone removed b and has not sent that yet: Firestore still has both
  const here = S.withoutEntry(both, b.entry.id, clock());
  const merged = S.mergeSeva(here, remoteOf(both), TODAY);
  assert.equal(view(merged, program.id).done, 2);
  assert.ok(merged.dirty[`h:${b.entry.id}`]);
});

await test('a change still waiting on this phone is not lost; a completed program in Firestore wins', () => {
  let { state, program } = start();
  const synced = sent(state);
  const renamed = S.withProgramChange(synced, program.id, { name: 'Renamed' }, clock());
  assert.equal(S.mergeSeva(renamed, remoteOf(synced), TODAY).programs[program.id].name, 'Renamed');
  const done = { programs: [{ ...synced.programs[program.id], completedOn: TODAY }], hours: [] };
  const merged = S.mergeSeva(renamed, done, TODAY);
  assert.equal(merged.programs[program.id].completedOn, TODAY);
  assert.equal(merged.programs[program.id].name, 'World peace');
});

await test('order of sending: program, its entries, and only then its completion', () => {
  let { state, program } = start('2', '2');
  const out = add(state, program.id, TODAY, '2');
  const order = S.sendOrder(out.state);
  assert.deepEqual(order, [
    { key: `p:${program.id}`, open: true },
    { key: `h:${out.entry.id}`, open: false },
    { key: `p:${program.id}`, open: false },
  ]);
  // once saved, nothing waits; a removed entry is forgotten after Firestore removed it
  const after = S.afterSaved(out.state, out.state, order.filter((s) => !s.open).map((s) => s.key));
  assert.deepEqual(after.dirty, {});
  let { state: s2, program: p2 } = start();
  const e = add(s2, p2.id, TODAY, '1');
  const gone = S.withoutEntry(sent(e.state), e.entry.id, clock());
  assert.equal(S.afterSaved(gone, gone, [`h:${e.entry.id}`]).hours[e.entry.id], undefined);
});

console.log('\nMansa Seva: deleting a program');

await test('deleting a running program takes its hours with it; the earlier program is shown again', () => {
  const first = start();
  const withHours = add(first.state, first.program.id, TODAY, '2').state;
  const v = S.checkProgram({ name: 'Second', start: TODAY, total: '20', daily: '1' }).value;
  const second = S.withNewProgram(withHours, v, clock(), rand);
  const e = add(second.state, second.program.id, TODAY, '3');
  const gone = S.withoutProgram(e.state, second.program.id, clock());
  assert.equal(S.activeProgram(gone).id, first.program.id);
  assert.deepEqual(S.programList(gone).map((p) => p.name), ['World peace']);
  assert.deepEqual(S.entriesOf(gone, second.program.id), []);
  assert.equal(view(gone, first.program.id).done, 2); // the other program's hours are untouched
  // nothing can be changed on it any more, and deleting twice changes nothing
  assert.equal(S.withProgramChange(gone, second.program.id, { name: 'Back' }, clock()), gone);
  assert.equal(S.withoutProgram(gone, second.program.id, clock()), gone);
  // deleting the only program leaves none
  assert.equal(S.activeProgram(S.withoutProgram(first.state, first.program.id, clock())), null);
});

await test('a completed program cannot be deleted', () => {
  const { state, program } = start('2', '2');
  const done = add(state, program.id, TODAY, '2').state;
  assert.equal(S.withoutProgram(done, program.id, clock()), done);
});

await test('order of sending a deletion: the hours go first, then the program; then both are forgotten', () => {
  const { state, program } = start();
  const e = add(state, program.id, TODAY, '2');
  const gone = S.withoutProgram(sent(e.state), program.id, clock());
  const order = S.sendOrder(gone);
  assert.deepEqual(order, [
    { key: `h:${e.entry.id}`, open: false },
    { key: `p:${program.id}`, open: false },
  ]);
  const after = S.afterSaved(gone, gone, order.map((s) => s.key));
  assert.deepEqual([after.programs, after.hours, after.dirty], [{}, {}, {}]);
});

await test('a program deleted here stays deleted while Firestore still has it, even with hours from another phone', () => {
  const { state, program } = start();
  const e = add(state, program.id, TODAY, '2');
  const synced = sent(e.state);
  const gone = S.withoutProgram(synced, program.id, clock());
  // meanwhile the other phone added an hour
  const other = sent(add(synced, program.id, TODAY, '1').state);
  const merged = S.mergeSeva(gone, remoteOf(other), TODAY);
  assert.equal(S.activeProgram(merged), null);
  assert.deepEqual(S.entriesOf(merged, program.id), []);
  // the program and both entries are waiting to be removed, entries first
  const order = S.sendOrder(merged).map((s) => s.key);
  assert.equal(order.length, 3);
  assert.equal(order[2], `p:${program.id}`);
  const after = S.afterSaved(merged, merged, order);
  assert.deepEqual([after.programs, after.hours, after.dirty], [{}, {}, {}]);
});

await test('a program deleted on another phone goes away here with its hours; one never sent stays', () => {
  const first = start();
  const a = sent(add(first.state, first.program.id, TODAY, '2').state);
  const v = S.checkProgram({ name: 'Second', start: TODAY, total: '20', daily: '1' }).value;
  const second = S.withNewProgram(a, v, clock(), rand); // made here, not sent yet
  const e = add(second.state, second.program.id, TODAY, '1');
  // Firestore has nothing left: the first program was deleted on the other phone
  const merged = S.mergeSeva(e.state, { programs: [], hours: [] }, TODAY);
  assert.deepEqual(S.programList(merged).map((p) => p.name), ['Second']);
  assert.deepEqual(Object.keys(merged.hours), [e.entry.id]);
  assert.ok(merged.dirty[`p:${second.program.id}`]);
  assert.ok(merged.dirty[`h:${e.entry.id}`]);
});

/* ---------------- Part 2: firestore.rules on the emulator ---------------- */

const emu = process.env.FIRESTORE_EMULATOR;
if (!emu) {
  console.log('\n(Firestore rules tests skipped: set FIRESTORE_EMULATOR=127.0.0.1:8085 with the emulator running.)');
} else {
  console.log(`\nMansa Seva: firestore.rules on the emulator at ${emu}`);
  const { initializeApp } = await import('firebase/app');
  const fs = await import('firebase/firestore');
  const app = initializeApp({ projectId: 'gyan-seedhi', apiKey: 'test' }, 'seva-rules-test');
  fs.setLogLevel('silent'); // refused writes are expected here
  const db = fs.getFirestore(app);
  const [host, port] = emu.split(':');
  // the emulator only: never a real project
  assert.ok(['127.0.0.1', 'localhost'].includes(host), 'rules tests run against a local emulator only');
  fs.connectFirestoreEmulator(db, host, Number(port));
  const wipe = () =>
    fetch(`http://${emu}/emulator/v1/projects/gyan-seedhi/databases/(default)/documents`, { method: 'DELETE' }).then((r) =>
      assert.ok(r.ok, `could not clear the emulator (${r.status})`),
    );
  await wipe();

  const M = '9876500011';
  const put = (col, id, data) => fs.setDoc(fs.doc(db, col, id), data);
  const ok = async (p) => p;
  const denied = async (p) => {
    try {
      await p;
    } catch (e) {
      if (e.code === 'permission-denied') return;
      throw e;
    }
    throw new Error('write was allowed but should be refused');
  };
  const P = (id, over = {}, mobile = M) => ({
    mobile, id, name: 'World peace', theme: 'shivbaba', start: '2026-12-22', total: 100, daily: 2, created: 1798000000000, updatedAt: fs.serverTimestamp(), ...over,
  });
  const H = (id, program, over = {}, mobile = M) => ({
    mobile, id, program, date: '2026-12-22', hours: 1.5, created: 1798000001000, updatedAt: fs.serverTimestamp(), ...over,
  });

  await test('a program saves, and its name, theme, dates and hours can change while it runs', async () => {
    await ok(put('seva_program', `${M}_prog0001`, P('prog0001')));
    await ok(put('seva_program', `${M}_prog0001`, P('prog0001', { name: 'Sakash', theme: 'angel', total: 50.5, daily: 1.5, start: '2026-12-20' })));
  });
  await test('program: wrong id, bad mobile, empty name, zero or huge hours, extra field refused', async () => {
    await denied(put('seva_program', `${M}_other001`, P('prog0002')));
    await denied(put('seva_program', `12345_prog0002`, P('prog0002', {}, '12345')));
    await denied(put('seva_program', `${M}_prog0002`, P('prog0002', { name: '' })));
    await denied(put('seva_program', `${M}_prog0002`, P('prog0002', { total: 0 })));
    await denied(put('seva_program', `${M}_prog0002`, P('prog0002', { total: -5 })));
    await denied(put('seva_program', `${M}_prog0002`, P('prog0002', { total: 1000000 })));
    await denied(put('seva_program', `${M}_prog0002`, P('prog0002', { daily: 25 })));
    await denied(put('seva_program', `${M}_prog0002`, P('prog0002', { start: '22-12-2026' })));
    await denied(put('seva_program', `${M}_prog0002`, P('prog0002', { points: 5 })));
    await denied(put('seva_program', `${M}_prog0002`, P('prog0002', { theme: 'Bad Theme!' })));
  });
  await test('the time a program was created cannot be changed later', async () => {
    await denied(put('seva_program', `${M}_prog0001`, P('prog0001', { created: 1 })));
  });
  await test('hours save into a running program of the same number; several entries a day are fine', async () => {
    await ok(put('seva_hours', `${M}_hour0001`, H('hour0001', 'prog0001')));
    await ok(put('seva_hours', `${M}_hour0002`, H('hour0002', 'prog0001', { hours: 0.25 })));
  });
  await test('hours: zero, negative, above 24, bad date, before the start, no such program, extra field refused', async () => {
    await denied(put('seva_hours', `${M}_hour0003`, H('hour0003', 'prog0001', { hours: 0 })));
    await denied(put('seva_hours', `${M}_hour0003`, H('hour0003', 'prog0001', { hours: -1 })));
    await denied(put('seva_hours', `${M}_hour0003`, H('hour0003', 'prog0001', { hours: 25 })));
    await denied(put('seva_hours', `${M}_hour0003`, H('hour0003', 'prog0001', { hours: '2' })));
    await denied(put('seva_hours', `${M}_hour0003`, H('hour0003', 'prog0001', { date: 'today' })));
    await denied(put('seva_hours', `${M}_hour0003`, H('hour0003', 'prog0001', { date: '2026-12-19' })));
    await denied(put('seva_hours', `${M}_hour0003`, H('hour0003', 'nosuch01')));
    await denied(put('seva_hours', `${M}_hour0003`, H('hour0003', 'prog0001', { note: 'x' })));
    await denied(put('seva_hours', `${M}_wrongid1`, H('hour0003', 'prog0001')));
  });
  await test("hours cannot go into another number's program", async () => {
    const M2 = '9876500012';
    await denied(put('seva_hours', `${M2}_hour0009`, H('hour0009', 'prog0001', {}, M2)));
  });
  await test('an entry is never edited, but a wrong one can be removed while the program runs', async () => {
    await denied(put('seva_hours', `${M}_hour0001`, H('hour0001', 'prog0001', { hours: 9 })));
    await ok(fs.deleteDoc(fs.doc(db, 'seva_hours', `${M}_hour0002`)));
    await ok(fs.deleteDoc(fs.doc(db, 'seva_hours', `${M}_neversaved1`))); // nothing there: fine
  });
  await test('a completed program is closed: no changes, no new hours, no removals', async () => {
    await ok(put('seva_program', `${M}_prog0001`, P('prog0001', { completedOn: '2026-12-22' })));
    await denied(put('seva_program', `${M}_prog0001`, P('prog0001', { name: 'Again' })));
    await denied(put('seva_program', `${M}_prog0001`, P('prog0001', { completedOn: '2026-12-23' })));
    await denied(put('seva_hours', `${M}_hour0005`, H('hour0005', 'prog0001')));
    await denied(fs.deleteDoc(fs.doc(db, 'seva_hours', `${M}_hour0001`)));
  });
  await test('a running program can be deleted, after its hours; one never saved too', async () => {
    const M5 = '9876500015';
    await ok(put('seva_program', `${M5}_prog0001`, P('prog0001', {}, M5)));
    await ok(put('seva_hours', `${M5}_hour0001`, H('hour0001', 'prog0001', {}, M5)));
    await ok(fs.deleteDoc(fs.doc(db, 'seva_hours', `${M5}_hour0001`)));
    await ok(fs.deleteDoc(fs.doc(db, 'seva_program', `${M5}_prog0001`)));
    await ok(fs.deleteDoc(fs.doc(db, 'seva_program', `${M5}_neversaved1`))); // nothing there: fine
    const left = await fs.getDocs(fs.query(fs.collection(db, 'seva_program'), fs.where('mobile', '==', M5)));
    assert.equal(left.docs.length, 0);
  });
  await test('a completed program is never deleted; everything saved can be read back by mobile number', async () => {
    await denied(fs.deleteDoc(fs.doc(db, 'seva_program', `${M}_prog0001`)));
    const progs = await fs.getDocs(fs.query(fs.collection(db, 'seva_program'), fs.where('mobile', '==', M)));
    const hours = await fs.getDocs(fs.query(fs.collection(db, 'seva_hours'), fs.where('mobile', '==', M)));
    assert.equal(progs.docs.length, 1);
    assert.equal(progs.docs[0].data().completedOn, '2026-12-22');
    assert.deepEqual(hours.docs.map((d) => d.data().hours), [1.5]);
  });
  await test("the app's order of sending passes the rules: program, last hours, then completion", async () => {
    const M3 = '9876500013';
    // what the phone holds after the hours that complete a 2-hour program, nothing sent yet
    const made = S.withNewProgram(S.emptySeva(), { name: 'Short', start: TODAY, total: 2, daily: 2 }, clock(), rand);
    const out = S.withEntry(made.state, made.program.id, { date: TODAY, hours: 2 }, TODAY, clock(), rand);
    assert.equal(out.completedNow, true);
    for (const step of S.sendOrder(out.state)) {
      const id = step.key.slice(2);
      if (step.key[0] === 'p') {
        const { completedOn, ...p } = out.state.programs[id];
        const doc = { mobile: M3, ...p, updatedAt: fs.serverTimestamp(), ...(completedOn && !step.open ? { completedOn } : {}) };
        await ok(put('seva_program', `${M3}_${id}`, doc)); // eslint-disable-line no-await-in-loop
      } else {
        await ok(put('seva_hours', `${M3}_${id}`, { mobile: M3, ...out.state.hours[id], updatedAt: fs.serverTimestamp() })); // eslint-disable-line no-await-in-loop
      }
    }
    const saved = await fs.getDoc(fs.doc(db, 'seva_program', `${M3}_${made.program.id}`));
    assert.equal(saved.data().completedOn, TODAY);
    // the other way round is refused: once completed, the hours can no longer be added
    const M4 = '9876500014';
    await ok(put('seva_program', `${M4}_prog0001`, P('prog0001', { completedOn: '2026-12-22' }, M4)));
    await denied(put('seva_hours', `${M4}_hour0001`, H('hour0001', 'prog0001', {}, M4)));
  });
  await fs.terminate(db);
  await wipe();
}

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
