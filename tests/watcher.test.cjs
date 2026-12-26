const test = require('node:test');
const assert = require('node:assert/strict');
const { loader, flush, deferred } = require('./load.cjs');

async function watcher(refresh, settingsPatch = { projectRules: { p: { mode: 'muted' } } }, isViewing) {
  const load = loader(); const played = []; let observer;
  const settings = load('shared/settings').SoundSettingsSchema.parse(settingsPatch);
  const stop = load('client/watcher').watchAgents({ paseo: {
    agents: { list: async () => ({ subscription: { subscribe: o => { observer = o; }, release: async () => {} } }) },
    workspaces: { ref: () => ({ refresh }) },
  } }, { readSettings: async () => settings, play: async (...args) => played.push(args) }, isViewing);
  await flush();
  const agent = { id: 'a', provider: 'codex', cwd: '/p', workspaceId: 'w', status: 'running' };
  observer.snapshot({ entries: [{ agent }] });
  return {
    played,
    stop,
    upsert(patch) {
      observer.update({ type: 'agent_update', payload: { kind: 'upsert', agent: { ...agent, ...patch } } });
    },
    finish(patch = {}) {
      observer.update({ type: 'agent_update', payload: { kind: 'upsert', agent: {
        ...agent, status: 'idle', requiresAttention: true, attentionReason: 'finished', attentionTimestamp: '1', ...patch,
      } } });
    },
  };
}

test('lookup failure cannot bypass project mute', async () => {
  const w = await watcher(async () => { throw new Error('offline'); });
  w.finish(); await flush(); w.stop();
  assert.equal(w.played.length, 0);
});

test('teardown during lookup prevents later playback', async () => {
  const pending = deferred();
  const w = await watcher(() => pending.promise, { projectRules: { p: { mode: 'custom' } } });
  w.finish(); await flush(); w.stop(); pending.resolve({ projectId: 'p' }); await flush();
  assert.equal(w.played.length, 0);
});

test('without project rules a project lookup is unnecessary', async () => {
  let lookups = 0;
  const w = await watcher(async () => { lookups++; return { projectId: 'p' }; }, {});
  w.finish(); await flush(); w.stop();
  assert.equal(lookups, 0);
  assert.equal(w.played.length, 1);
});

test('a missing workspace cannot bypass project mute', async () => {
  const w = await watcher(async () => null);
  w.finish(); await flush(); w.stop();
  assert.equal(w.played.length, 0);
});

test('the agent on screen stays quiet when skipFocusedAgent is on', async () => {
  const viewed = [];
  const w = await watcher(async () => null, {}, id => { viewed.push(id); return true; });
  w.finish(); await flush(); w.stop();
  assert.deepEqual(viewed, ['a']);
  assert.equal(w.played.length, 0);
});

test('the agent on screen still plays when skipFocusedAgent is off', async () => {
  const w = await watcher(async () => null, { skipFocusedAgent: false }, () => true);
  w.finish(); await flush(); w.stop();
  assert.equal(w.played.length, 1);
});

test('an agent that is not on screen plays', async () => {
  const w = await watcher(async () => null, {}, () => false);
  w.finish(); await flush(); w.stop();
  assert.equal(w.played.length, 1);
});

test('an agent waiting on other agents stays quiet until its follow-up turn settles', async () => {
  const w = await watcher(async () => null, {});
  // Delegation turn ends while still waiting on a child agent.
  w.finish({ waitingOn: 1 });
  await flush();
  assert.equal(w.played.length, 0);

  // Child finishes and wakes the parent; Paseo preserves the unread attentionTimestamp.
  w.upsert({ status: 'running', waitingOn: 0, requiresAttention: true, attentionReason: 'finished', attentionTimestamp: '1' });
  await flush();
  assert.equal(w.played.length, 0);

  // Follow-up turn finishes with no remaining awaited agents.
  w.finish({ waitingOn: 0, attentionTimestamp: '1' });
  await flush();
  w.stop();
  assert.equal(w.played.length, 1);
});

test('an agent waiting on other agents plays immediately when skipWaitingAgents is off', async () => {
  const w = await watcher(async () => null, { skipWaitingAgents: false });
  w.finish({ waitingOn: 1 });
  await flush();
  assert.equal(w.played.length, 1);

  // Follow-up turn with the same unread attentionTimestamp does not double-play.
  w.upsert({ status: 'running', waitingOn: 0, requiresAttention: true, attentionReason: 'finished', attentionTimestamp: '1' });
  w.finish({ waitingOn: 0, attentionTimestamp: '1' });
  await flush();
  w.stop();
  assert.equal(w.played.length, 1);
});

test('errors and permissions still play while an agent is waiting on other agents', async () => {
  const w = await watcher(async () => null, {});
  w.upsert({
    status: 'error',
    waitingOn: 1,
    requiresAttention: true,
    attentionReason: 'error',
    attentionTimestamp: '2',
  });
  await flush();
  assert.equal(w.played.length, 1);

  w.upsert({
    status: 'idle',
    waitingOn: 1,
    pendingPermissions: [{ id: 'perm-1', kind: 'permission' }],
  });
  await flush();
  w.stop();
  assert.equal(w.played.length, 2);
});

test('archiving an agent that was waiting on other agents does not play finished', async () => {
  const w = await watcher(async () => null, {});
  w.finish({ waitingOn: 1 });
  await flush();
  assert.equal(w.played.length, 0);

  w.finish({ waitingOn: 0, archivedAt: '2026-12-27T00:00:00.000Z' });
  await flush();
  w.stop();
  assert.equal(w.played.length, 0);
});
