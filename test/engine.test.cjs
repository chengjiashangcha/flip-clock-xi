const { test } = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../web/engine.js');
const config = { mode: 'normal', label: '阅读', duration: 1, rest: 1, rounds: 2, unlimited: false };

test('pause time does not count and completion uses its scheduled time after backgrounding', () => {
  const started = engine.start(config, 1000, 'session');
  const paused = engine.command(started, 'pause', 11000);
  const resumed = engine.command(paused, 'pause', 51000);
  const finished = engine.settle(resumed, 301000);
  assert.equal(finished.endedAt, 101000);
  assert.equal(engine.total(finished), 60000);
  assert.deepEqual(finished.events.map(event => event.name), ['开始', '暂停', '继续', '阶段完成', '结束']);
});

test('Pomodoro advances after a missed tick and can skip unfinished rest', () => {
  const started = engine.start({ ...config, mode: 'pomodoro' }, 1000, 'pomodoro');
  const resting = engine.settle(started, 66000);
  assert.equal(resting.plan[resting.index].kind, 'rest');
  const secondRound = engine.command(resting, 'skip', 71000);
  const finished = engine.settle(secondRound, 131000);
  assert.equal(engine.total(finished), 120000);
  assert.equal(engine.total(finished, 'rest'), 10000);
});

test('exam records planned and actual times independently and uses the start date', () => {
  const begin = new Date(2026, 11, 1, 23, 59, 50).getTime();
  const started = engine.start({
    ...config, mode: 'exam', segments: [{ name: '阅读', minutes: 2 }, { name: '作文', minutes: 3 }]
  }, begin, 'exam');
  const next = engine.command(started, 'skip', begin + 30000);
  const finished = engine.command(next, 'stop', begin + 56000);
  assert.equal(finished.day, '2026-12-01');
  assert.deepEqual(finished.results.map(result => [result.name, result.duration, result.actual]), [
    ['阅读', 120000, 30000], ['作文', 180000, 26000]
  ]);
});

test('unlimited session stays open until ended explicitly', () => {
  const started = engine.start({ ...config, unlimited: true }, 0, 'unlimited');
  assert.equal(engine.settle(started, 80_000_000), started);
  const finished = engine.command(started, 'stop', 1234);
  assert.equal(engine.total(finished), 1234);
});
