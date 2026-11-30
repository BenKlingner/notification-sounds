// Upgrading must never change which sound plays. Each settings document below is resolved with
// the frozen 0.3.0 code (tests/legacy) and with the current code, for every event and context,
// and the results must match exactly.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loader } = require('./load.cjs');

// Values made inside the loader's VM have other prototypes, so compare plain copies.
const plain = (value) => JSON.parse(JSON.stringify(value));

const load = loader();
const legacySettings = load('tests/legacy/settings-v03');
const legacyRules = load('tests/legacy/rules-v03');
const { SOUND_EVENT_IDS } = load('tests/legacy/events-v03');
const legacyEvents = load('tests/legacy/events-v03').SOUND_EVENTS;
const settings = load('shared/settings');
const rules = load('shared/rules');
const packs = load('shared/packs');

const real = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/settings-0.3-real.json'), 'utf8'));

// Documents as 0.3.0 could have stored them.
const DOCUMENTS = {
  'real settings from a 0.3 user': real,
  'never saved (no document)': {},
  'only a volume change': { volume: 40 },
  'some events off, custom sounds': {
    events: {
      finished: { enabled: false, sound: 'bundled:Game/Crisp coin collect ding', pauseMedia: true },
      error: { enabled: true, sound: 'none', pauseMedia: false },
      turnStarted: { enabled: true, sound: 'custom:Warnings/beep.wav', pauseMedia: true },
    },
  },
  'project and provider rules': {
    events: { question: { enabled: false } },
    projectRules: {
      muted: { name: 'Muted project', mode: 'muted', events: { finished: 'builtin:chime' } },
      custom: { name: 'Custom project', mode: 'custom', events: { finished: 'builtin:bell', question: 'builtin:pop' } },
      empty: { name: 'Empty custom', mode: 'custom', events: {} },
    },
    providerRules: {
      claude: { name: 'Claude Code', mode: 'custom', events: { finished: 'builtin:marimba', error: 'none' } },
      codex: { mode: 'muted' },
    },
  },
  'real settings with rules added, as a 0.3 user would have them': {
    ...real,
    events: { ...real.events, error: { ...real.events.error, enabled: false } },
    projectRules: {
      proj1: { name: 'Client site', mode: 'muted', events: {} },
      proj2: { name: 'Side project', mode: 'custom', events: { finished: 'bundled:Game/Crisp coin collect ding', turnStarted: 'none' } },
    },
    providerRules: { codex: { name: 'Codex', mode: 'custom', events: { error: 'bundled:UI/Short error buzz pop' } } },
  },
  'unknown sound references stay as they are': {
    events: { finished: { enabled: true, sound: 'bundled:Gone/Removed sound' } },
    providerRules: { claude: { mode: 'custom', events: { plan: 'custom:missing.mp3' } } },
  },
};

const PROJECTS = [null, 'muted', 'custom', 'empty', 'proj1', 'proj2', 'unknown-project'];
const PROVIDERS = [null, 'claude', 'claude/claude-opus-5-5', 'codex', 'opencode'];

for (const [name, document] of Object.entries(DOCUMENTS)) {
  test(`upgrade keeps every sound: ${name}`, () => {
    const before = legacySettings.SoundSettingsSchema.parse(structuredClone(document));
    const after = settings.SoundSettingsSchema.parse(structuredClone(document));
    for (const event of SOUND_EVENT_IDS) {
      for (const projectId of PROJECTS) {
        for (const provider of PROVIDERS) {
          const context = { projectId, provider };
          const old = legacyRules.resolveSound(before, event, context);
          const now = rules.resolveSound(after, event, context);
          assert.deepEqual(plain(now), plain(old), `${event} in ${JSON.stringify(context)}`);
        }
      }
      // The other settings 0.3 read for each event are unchanged too.
      assert.equal(after.events[event].enabled, before.events[event].enabled);
      assert.equal(after.events[event].pauseMedia, before.events[event].pauseMedia);
    }
    for (const key of ['enabled', 'volume', 'includeSubagents', 'pauseMedia', 'cooldownMs', 'favorites']) {
      assert.deepEqual(plain(after[key]), plain(before[key]), key);
    }
  });

  test(`a document saved after upgrading still loads in 0.3: ${name}`, () => {
    // Downgrading drops the new fields but must not lose or change the old ones.
    const after = settings.SoundSettingsSchema.parse(structuredClone(document));
    const saved = JSON.parse(JSON.stringify(after));
    const reloaded = legacySettings.SoundSettingsSchema.parse(saved);
    const before = legacySettings.SoundSettingsSchema.parse(structuredClone(document));
    assert.deepEqual(plain(reloaded), plain(before));
  });
}

const actions = load('shared/rule-actions');
const packActions = load('shared/pack-actions');

/** Every sound for every event and context, as plain data for comparison. */
function allSounds(values) {
  const result = {};
  for (const event of SOUND_EVENT_IDS) for (const projectId of PROJECTS) for (const provider of PROVIDERS) {
    result[`${event}|${projectId}|${provider}`] = rules.resolveSound(values, event, { projectId, provider }).sound;
  }
  return result;
}

// Saves the screens make without the user choosing a different sound. None may change a sound.
const NEUTRAL_EDITS = {
  'switch an event off and on again': (v) => actions.setEventEnabled(actions.setEventEnabled(v, 'finished', false), 'finished', v.events.finished.enabled),
  'pick "From pack" where the stored sound equals the pack': (v) =>
    SOUND_EVENT_IDS.reduce((next, event) => (next.events[event].sound === packs.BUILTIN_PACKS[0].sounds[event] ? actions.setEventSound(next, event, undefined) : next), v),
  'mute then unmute a project without a rule': (v) => actions.unmuteProject(actions.muteProject(v, 'fresh', 'Fresh'), 'fresh'),
  'mute then unmute a project with a rule': (v) => actions.unmuteProject(actions.muteProject(v, 'proj2', 'Side project'), 'proj2'),
  'add an empty project rule and an empty group': (v) => ({
    ...v,
    projectRules: { ...v.projectRules, fresh: { name: 'Fresh', mode: 'custom', events: {} } },
    projectGroups: { g: { name: 'Group 1', mode: 'custom', events: {}, projectIds: ['proj2', 'custom'] } },
  }),
  'switch a rule to a pack and back to its own sounds': (v) => {
    const rule = v.projectRules.proj2;
    if (!rule) return v;
    const there = actions.setRuleBehavior(rule, 'pack', v.defaultsPack);
    return { ...v, projectRules: { ...v.projectRules, proj2: actions.setRuleBehavior(there, 'custom', v.defaultsPack) } };
  },
  'create, edit, and delete a user pack': (v) => {
    const { settings, id } = packActions.addPack(v, packActions.currentSoundsAsPack(v, 'Mine'));
    return packActions.deletePack({ ...settings, packs: { ...settings.packs, [id]: { ...settings.packs[id], name: 'Renamed' } } }, id);
  },
};

for (const [name, document] of Object.entries(DOCUMENTS)) {
  for (const [edit, apply] of Object.entries(NEUTRAL_EDITS)) {
    test(`"${edit}" keeps every sound: ${name}`, () => {
      const before = settings.SoundSettingsSchema.parse(structuredClone(document));
      // Round-trip through JSON and the schema, as a real save and reload does.
      const after = settings.SoundSettingsSchema.parse(JSON.parse(JSON.stringify(apply(structuredClone(before)))));
      assert.deepEqual(allSounds(after), allSounds(before));
      // Going back to 0.3 after the edit still gives 0.3's sounds for the original document.
      const legacyBefore = legacySettings.SoundSettingsSchema.parse(structuredClone(document));
      const legacyAfter = legacySettings.SoundSettingsSchema.parse(JSON.parse(JSON.stringify(after)));
      for (const event of SOUND_EVENT_IDS) for (const projectId of PROJECTS) for (const provider of PROVIDERS) {
        if (projectId === 'fresh') continue;
        const context = { projectId, provider };
        assert.equal(legacyRules.resolveSound(legacyAfter, event, context).sound, legacyRules.resolveSound(legacyBefore, event, context).sound, `${event} ${JSON.stringify(context)} after downgrade`);
      }
    });
  }
}

test('the Default pack is the original default sound of every event', () => {
  const pack = packs.BUILTIN_PACKS.find((candidate) => candidate.id === packs.DEFAULT_PACK_ID);
  for (const event of SOUND_EVENT_IDS) assert.equal(pack.sounds[event], legacyEvents[event].defaultSound, event);
});
