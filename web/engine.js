(function (root, factory) {
  const engine = factory();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  else root.ClockEngine = engine;
})(globalThis, function () {
  'use strict';

  const MINUTE = 60_000;
  const modes = { normal: '普通专注', pomodoro: '番茄钟', strict: '学霸模式', exam: '考试模式' };

  function minutes(value, fallback) {
    const amount = Number(value);
    return Number.isFinite(amount) ? Math.min(1440, Math.max(1, Math.round(amount))) : fallback;
  }

  function makePlan(config) {
    const work = (name, duration, kind = 'focus') => ({ name, duration, kind });
    const duration = minutes(config.duration, 25) * MINUTE;
    if (config.mode === 'exam') {
      return config.segments.map((segment, index) =>
        work(segment.name.trim() || `第 ${index + 1} 段`, minutes(segment.minutes, 25) * MINUTE));
    }
    if (config.mode === 'pomodoro') {
      const rounds = Math.min(24, minutes(config.rounds, 4));
      const rest = minutes(config.rest, 5) * MINUTE;
      return Array.from({ length: rounds * 2 - 1 }, (_, index) => index % 2 === 0
        ? work(`第 ${Math.floor(index / 2) + 1} 轮专注`, duration)
        : work(`第 ${Math.floor(index / 2) + 1} 轮休息`, rest, 'rest'));
    }
    return [work(modes[config.mode], config.unlimited ? null : duration)];
  }

  function dayKey(time) {
    const date = new Date(time);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map(part => String(part).padStart(2, '0')).join('-');
  }

  function start(config, now, id) {
    return {
      id, mode: config.mode, label: config.label.trim(),
      startedAt: now, day: dayKey(now), endedAt: null,
      plan: makePlan(config), index: 0, elapsed: 0, runningSince: now,
      results: [], events: [{ at: now, name: '开始' }]
    };
  }

  function elapsedAt(session, now) {
    return session.elapsed + (session.runningSince === null ? 0 : Math.max(0, now - session.runningSince));
  }

  function next(session, at, elapsed, event) {
    const phase = session.plan[session.index];
    const index = session.index + 1;
    const complete = index === session.plan.length;
    return {
      ...session, index, elapsed: 0, runningSince: complete ? null : at,
      endedAt: complete ? at : null,
      results: [...session.results, { ...phase, actual: elapsed }],
      events: [...session.events, { at, name: event }, ...(complete ? [{ at, name: '结束' }] : [])]
    };
  }

  function settle(session, now) {
    if (!session || session.runningSince === null) return session;
    let current = session;
    while (current.endedAt === null) {
      const phase = current.plan[current.index];
      if (phase.duration === null || elapsedAt(current, now) < phase.duration) break;
      const at = current.runningSince + phase.duration - current.elapsed;
      current = next(current, at, phase.duration, phase.kind === 'rest' ? '休息完成' : '阶段完成');
    }
    return current;
  }

  function command(session, action, now) {
    session = settle(session, now);
    if (!session || session.endedAt !== null) return session;
    const phase = session.plan[session.index];
    const elapsed = elapsedAt(session, now);
    if (action === 'pause') {
      const paused = session.runningSince === null;
      return {
        ...session, elapsed, runningSince: paused ? now : null,
        events: [...session.events, { at: now, name: paused ? '继续' : '暂停' }]
      };
    }
    if (action === 'skip' && (phase.kind === 'rest' || session.mode === 'exam')) {
      return next(session, now, elapsed, phase.kind === 'rest' ? '跳过休息' : '提前完成分段');
    }
    if (action === 'stop') {
      return {
        ...session, elapsed: 0, runningSince: null, endedAt: now,
        results: [...session.results, { ...phase, actual: elapsed }],
        events: [...session.events, { at: now, name: '提前结束' }]
      };
    }
    return session;
  }

  function total(record, kind = 'focus') {
    return record.results.reduce((sum, phase) => phase.kind === kind ? sum + phase.actual : sum, 0);
  }

  return { MINUTE, modes, minutes, dayKey, start, elapsedAt, settle, command, total };
});
