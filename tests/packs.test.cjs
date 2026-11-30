const test = require('node:test');
const assert = require('node:assert/strict');
const { loader } = require('./load.cjs');

// Values made inside the loader's VM have other prototypes, so compare plain copies.
const plain = (value) => JSON.parse(JSON.stringify(value));

const load = loader();
const { SoundSettingsSchema } = load('shared/settings');
const { resolveSound, defaultSoundOf, usesProjectContext } = load('shared/rules');
const { BUILTIN_PACKS, findPack } = load('shared/packs');
const { SOUND_EVENT_IDS } = load('shared/events');
const { BUNDLED_SOUNDS } = load('shared/bundled-sounds');
const { BUILTIN_SOUNDS } = load('client/synth');

const parse = (document) => SoundSettingsSchema.parse(document);
const sound = (document, event, context = {}) => resolveSound(parse(document), event, context);

const MY_PACK = { name: 'Mine', sounds: { finished: 'builtin:bell', error: 'none' } };

test('every built-in pack names only sounds that exist, for every event', () => {
  const known = new Set(['none', ...BUNDLED_SOUNDS.map((s) => `bundled:${s.id}`), ...BUILTIN_SOUNDS.map((s) => `builtin:${s.id}`)]);
  const ids = new Set();
  for (const pack of BUILTIN_PACKS) {
    assert.ok(!ids.has(pack.id), `duplicate pack id ${pack.id}`);
    ids.add(pack.id);
    assert.ok(!pack.id.startsWith('user:'), pack.id);
    for (const event of SOUND_EVENT_IDS) {
      assert.ok(pack.sounds[event], `${pack.id} has no ${event} sound`);
      assert.ok(known.has(pack.sounds[event]), `${pack.id}.${event}: ${pack.sounds[event]}`);
    }
  }
});

test('an event without its own sound uses the defaults pack', () => {
  const document = { defaultsPack: 'retro-arcade' };
  assert.equal(sound(document, 'finished').sound, 'bundled:Game/Level completed fanfare arpeggio');
});

test("an event's own sound wins over the defaults pack", () => {
  const document = { defaultsPack: 'retro-arcade', events: { finished: { sound: 'builtin:bell' } } };
  assert.equal(sound(document, 'finished').sound, 'builtin:bell');
});

test('a disabled event stays silent whatever the pack', () => {
  assert.equal(sound({ defaultsPack: 'retro-arcade', events: { finished: { enabled: false } } }, 'finished').sound, 'none');
});

test('a deleted defaults pack falls back to the Default pack', () => {
  const settings = parse({ defaultsPack: 'user:gone' });
  assert.equal(defaultSoundOf(settings, 'finished'), BUILTIN_PACKS[0].sounds.finished);
});

test('user packs work as the defaults pack and in rules', () => {
  const packs = { 'user:mine': MY_PACK };
  assert.equal(sound({ packs, defaultsPack: 'user:mine' }, 'finished').sound, 'builtin:bell');
  assert.equal(sound({ packs, defaultsPack: 'user:mine' }, 'error').sound, 'none');
  // Events the pack leaves out fall back to the Default pack.
  assert.equal(sound({ packs, defaultsPack: 'user:mine' }, 'plan').sound, BUILTIN_PACKS[0].sounds.plan);
  const document = { packs, providerRules: { claude: { pack: 'user:mine' } } };
  assert.deepEqual(plain(sound(document, 'finished', { provider: 'claude' })), { sound: 'builtin:bell', source: 'provider' });
});

test('editing a linked pack changes every rule that uses it', () => {
  const document = { packs: { 'user:mine': MY_PACK }, projectRules: { p: { pack: 'user:mine' } } };
  assert.equal(sound(document, 'finished', { projectId: 'p' }).sound, 'builtin:bell');
  document.packs['user:mine'] = { ...MY_PACK, sounds: { finished: 'builtin:pop' } };
  assert.equal(sound(document, 'finished', { projectId: 'p' }).sound, 'builtin:pop');
});

test("within a rule, its own sound wins over its pack and its pack over the next layer", () => {
  const document = {
    projectRules: { p: { pack: 'sci-fi', events: { finished: 'builtin:bell' } } },
    providerRules: { claude: { events: { finished: 'builtin:pop', error: 'builtin:knock' } } },
  };
  const context = { projectId: 'p', provider: 'claude' };
  assert.equal(sound(document, 'finished', context).sound, 'builtin:bell');
  assert.deepEqual(plain(sound(document, 'error', context)), { sound: 'bundled:Sci-Fi/Aggressive static rip glitch', source: 'project' });
});

test('a rule whose pack was deleted falls through to the next layer', () => {
  const document = { projectRules: { p: { pack: 'user:gone' } }, providerRules: { claude: { events: { finished: 'builtin:pop' } } } };
  assert.deepEqual(plain(sound(document, 'finished', { projectId: 'p', provider: 'claude' })), { sound: 'builtin:pop', source: 'provider' });
});

test('groups sit between project rules and provider rules', () => {
  const document = {
    projectGroups: { g: { name: 'Client work', projectIds: ['a', 'b'], pack: 'subtle' } },
    projectRules: { b: { events: { finished: 'builtin:bell' } } },
    providerRules: { claude: { pack: 'retro-arcade' } },
  };
  assert.deepEqual(plain(sound(document, 'finished', { projectId: 'a', provider: 'claude' })), { sound: 'bundled:UI/Soft flute completed two-tone', source: 'group' });
  assert.deepEqual(plain(sound(document, 'finished', { projectId: 'b', provider: 'claude' })), { sound: 'builtin:bell', source: 'project' });
  assert.deepEqual(sound(document, 'finished', { projectId: 'c', provider: 'claude' }).source, 'provider');
});

test('a muted group silences its projects unless a project rule says otherwise', () => {
  const document = { projectGroups: { g: { projectIds: ['a', 'b'], mode: 'muted' } }, projectRules: { b: { events: { finished: 'builtin:bell' } } } };
  assert.equal(sound(document, 'finished', { projectId: 'a' }).sound, 'none');
  assert.equal(sound(document, 'finished', { projectId: 'b' }).sound, 'builtin:bell');
});

test('rules make the watcher look up the project', () => {
  assert.equal(usesProjectContext(parse({})), false);
  assert.equal(usesProjectContext(parse({ projectRules: { p: {} } })), true);
});

test('findPack tells user packs from built-in ones', () => {
  const settings = parse({ packs: { 'user:mine': MY_PACK } });
  assert.equal(findPack(settings, 'user:mine').name, 'Mine');
  assert.equal(findPack(settings, 'subtle').name, 'Subtle');
  assert.equal(findPack(settings, 'user:subtle'), undefined);
  assert.equal(findPack(settings, undefined), undefined);
});

const actions = load('shared/pack-actions');

test('applying a pack everywhere links it and clears event sounds but keeps switches', () => {
  const before = parse({ events: { finished: { enabled: false, sound: 'builtin:bell', pauseMedia: false } } });
  const after = actions.applyPack(before, { kind: 'everywhere' }, 'sci-fi');
  assert.equal(after.defaultsPack, 'sci-fi');
  assert.equal(after.events.finished.sound, undefined);
  assert.equal(after.events.finished.enabled, false);
  assert.equal(after.events.finished.pauseMedia, false);
  assert.equal(resolveSound(after, 'error', {}).sound, 'bundled:Sci-Fi/Aggressive static rip glitch');
  // The result is still a valid settings document.
  assert.deepEqual(plain(parse(plain(after))), plain(after));
});

test('a 0.3 document whose stored sounds equal the defaults has nothing to replace', () => {
  const stored = parse({});
  for (const event of SOUND_EVENT_IDS) stored.events[event].sound = BUILTIN_PACKS[0].sounds[event];
  assert.equal(actions.overridesAt(stored, { kind: 'everywhere' }), 0);
  stored.events.finished.sound = 'builtin:bell';
  assert.equal(actions.overridesAt(stored, { kind: 'everywhere' }), 1);
});

test('applying a pack to a project, provider, or group replaces its sounds and unmutes it', () => {
  let settings = parse({ projectRules: { p: { name: 'P', mode: 'muted', events: { finished: 'builtin:bell' } } }, projectGroups: { g: { name: 'G', projectIds: ['x'], mode: 'muted' } } });
  assert.equal(actions.overridesAt(settings, { kind: 'project', id: 'p', name: 'P' }), 1);
  settings = actions.applyPack(settings, { kind: 'project', id: 'p', name: 'P' }, 'subtle');
  settings = actions.applyPack(settings, { kind: 'provider', id: 'codex', name: 'Codex' }, 'musical');
  settings = actions.applyPack(settings, { kind: 'group', id: 'g' }, 'minimal');
  assert.deepEqual(plain(settings.projectRules.p), { name: 'P', mode: 'custom', events: {}, pack: 'subtle' });
  assert.equal(settings.providerRules.codex.pack, 'musical');
  assert.deepEqual(plain(settings.projectGroups.g.projectIds), ['x']);
  assert.equal(settings.projectGroups.g.mode, 'custom');
  assert.deepEqual(plain(actions.packUses(settings, 'subtle')), { everywhere: false, projects: ['P'], groups: [], providers: [] });
});

test('deleting a user pack unlinks it everywhere and restores the Default pack', () => {
  let settings = parse({ packs: { 'user:mine': MY_PACK } });
  settings = actions.applyPack(settings, { kind: 'everywhere' }, 'user:mine');
  settings = actions.applyPack(settings, { kind: 'provider', id: 'claude', name: 'Claude Code' }, 'user:mine');
  assert.equal(actions.countUses(actions.packUses(settings, 'user:mine')), 2);
  settings = actions.deletePack(settings, 'user:mine');
  assert.equal(settings.packs['user:mine'], undefined);
  assert.equal(settings.defaultsPack, 'default');
  assert.equal(settings.providerRules.claude.pack, undefined);
  assert.equal(actions.deletePack(settings, 'subtle'), settings, 'built-in packs cannot be deleted');
});

test('saving current sounds as a pack captures what each event plays', () => {
  const settings = parse({ defaultsPack: 'retro-arcade', events: { finished: { sound: 'builtin:bell' } } });
  const pack = actions.currentSoundsAsPack(settings, 'Snapshot');
  assert.equal(pack.sounds.finished, 'builtin:bell');
  assert.equal(pack.sounds.error, 'bundled:Game/Descending arcade defeat fanfare');
  const { settings: next, id } = actions.addPack(settings, pack);
  assert.equal(id, 'user:snapshot');
  assert.equal(actions.addPack(next, pack).id, 'user:snapshot-2');
});

test('the first-run picker shows only when nothing is customized', () => {
  assert.equal(actions.isUntouched(parse({})), true);
  assert.equal(actions.isUntouched(parse({ volume: 30 })), true);
  // A 0.3 user who saved anything has a stored sound for every event, even unchanged ones.
  const stored = parse({});
  for (const event of SOUND_EVENT_IDS) stored.events[event].sound = BUILTIN_PACKS[0].sounds[event];
  assert.equal(actions.isUntouched(stored), false);
  assert.equal(actions.isUntouched(parse(JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, 'fixtures/settings-0.3-real.json'), 'utf8')))), false);
  assert.equal(actions.isUntouched(parse({ events: { turnStarted: { enabled: true } } })), false);
  assert.equal(actions.isUntouched(parse({ providerRules: { codex: { mode: 'muted' } } })), false);
});

test('a pack in a rule never turns on an event that is off', () => {
  const document = { projectRules: { p: { pack: 'subtle' } }, events: { error: { enabled: false } } };
  assert.equal(sound(document, 'turnStarted', { projectId: 'p' }).sound, 'none', 'off by default');
  assert.equal(sound(document, 'error', { projectId: 'p' }).sound, 'none', 'switched off');
  assert.equal(sound(document, 'finished', { projectId: 'p' }).sound, 'bundled:UI/Soft flute completed two-tone');
  // A sound the rule picks itself still plays for an event that is off, as in 0.3.
  const own = { projectRules: { p: { pack: 'subtle', events: { turnStarted: 'builtin:pop' } } } };
  assert.equal(sound(own, 'turnStarted', { projectId: 'p' }).sound, 'builtin:pop');
});

test('switching a rule or group from a pack to its own sounds removes the pack', () => {
  const ruleActions = load('shared/rule-actions');
  const group = parse({ projectGroups: { g: { name: 'G', projectIds: ['a'], pack: 'subtle' } } }).projectGroups.g;
  const custom = ruleActions.setRuleBehavior(group, 'custom', 'default');
  assert.equal(custom.pack, undefined);
  assert.deepEqual(plain(custom.projectIds), ['a']);
  assert.equal(ruleActions.ruleBehavior(custom), 'custom');
  assert.equal(ruleActions.setRuleBehavior(custom, 'pack', 'musical').pack, 'musical');
  assert.equal(ruleActions.ruleBehavior(ruleActions.setRuleBehavior(group, 'muted', 'default')), 'muted');
});

test('applying a pack to a muted rule is reported as an unmute', () => {
  const settings = parse({ projectRules: { p: { name: 'P', mode: 'muted' } }, projectGroups: { g: { mode: 'muted' } } });
  assert.equal(actions.mutedAt(settings, { kind: 'project', id: 'p', name: 'P' }), true);
  assert.equal(actions.mutedAt(settings, { kind: 'group', id: 'g' }), true);
  assert.equal(actions.mutedAt(settings, { kind: 'provider', id: 'codex', name: 'Codex' }), false);
  assert.equal(actions.mutedAt(settings, { kind: 'everywhere' }), false);
});

test('only groups with projects make the watcher look up the project', () => {
  assert.equal(usesProjectContext(parse({ projectGroups: { g: { projectIds: [] } } })), false);
  assert.equal(usesProjectContext(parse({ projectGroups: { g: { projectIds: ['a'] } } })), true);
});
