// Changes to settings that involve packs. Each takes settings and returns new settings, so the
// UI and the tests share one implementation.

import { SOUND_EVENTS, SOUND_EVENT_IDS, type SoundEventId } from "./events";
import { DEFAULT_PACK_ID, USER_PACK_PREFIX, findPack, packSound } from "./packs";
import { defaultSoundOf } from "./rules";
import type { ProjectGroup, SoundPack, SoundRule, SoundSettings } from "./settings";

/** Where a pack can apply. Project and provider targets carry a display name for the rule. */
export type PackTarget =
  | { kind: "everywhere" }
  | { kind: "project"; id: string; name: string }
  | { kind: "group"; id: string }
  | { kind: "provider"; id: string; name: string };

type RuleKey = "projectRules" | "providerRules";

const ruleKey = (kind: "project" | "provider"): RuleKey => (kind === "project" ? "projectRules" : "providerRules");

/** Whether applying a pack at the target would also unmute it. */
export function mutedAt(settings: SoundSettings, target: PackTarget): boolean {
  if (target.kind === "everywhere") return false;
  const rule = target.kind === "group" ? settings.projectGroups[target.id] : settings[ruleKey(target.kind)][target.id];
  return rule?.mode === "muted";
}

/** Sounds at the target that a pack applied there would replace. */
export function overridesAt(settings: SoundSettings, target: PackTarget): number {
  if (target.kind === "everywhere") {
    // 0.3 saved a sound for every event, even unchanged ones; a sound equal to what the current
    // defaults pack gives is not a real customization.
    return SOUND_EVENT_IDS.filter((event) => {
      const sound = settings.events[event].sound;
      const fromPack = packSound(settings, settings.defaultsPack, event) ?? packSound(settings, DEFAULT_PACK_ID, event);
      return sound !== undefined && sound !== fromPack;
    }).length;
  }
  const rule = target.kind === "group" ? settings.projectGroups[target.id] : settings[ruleKey(target.kind)][target.id];
  return rule ? Object.keys(rule.events).length : 0;
}

/**
 * Links a pack to a target and clears that target's own sounds, so every event comes from the
 * pack. A muted rule becomes unmuted. A group keeps its name and projects.
 */
export function applyPack(settings: SoundSettings, target: PackTarget, packId: string): SoundSettings {
  if (target.kind === "everywhere") {
    const events = { ...settings.events };
    for (const event of SOUND_EVENT_IDS) {
      const { sound: _sound, ...rest } = events[event];
      events[event] = rest;
    }
    return { ...settings, defaultsPack: packId, events };
  }
  if (target.kind === "group") {
    const group = settings.projectGroups[target.id];
    if (!group) return settings;
    const next: ProjectGroup = { ...group, mode: "custom", events: {}, pack: packId };
    return { ...settings, projectGroups: { ...settings.projectGroups, [target.id]: next } };
  }
  const key = ruleKey(target.kind);
  const rule: SoundRule = { name: target.name, mode: "custom", events: {}, pack: packId };
  return { ...settings, [key]: { ...settings[key], [target.id]: rule } };
}

export interface PackUses {
  everywhere: boolean;
  projects: string[];
  groups: string[];
  providers: string[];
}

/** Where a pack is linked, by display name. */
export function packUses(settings: SoundSettings, packId: string): PackUses {
  const names = (rules: Record<string, { name: string; pack?: string }>) =>
    Object.entries(rules)
      .filter(([, rule]) => rule.pack === packId)
      .map(([id, rule]) => rule.name || id);
  return {
    everywhere: settings.defaultsPack === packId,
    projects: names(settings.projectRules),
    groups: names(settings.projectGroups),
    providers: names(settings.providerRules),
  };
}

export function countUses(uses: PackUses): number {
  return (uses.everywhere ? 1 : 0) + uses.projects.length + uses.groups.length + uses.providers.length;
}

/**
 * Deletes a user pack. Rules that used it fall through to the next layer, and if it was the
 * defaults pack, the Default pack takes over. Built-in packs cannot be deleted.
 */
export function deletePack(settings: SoundSettings, packId: string): SoundSettings {
  if (!packId.startsWith(USER_PACK_PREFIX) || !settings.packs[packId]) return settings;
  const unlink = <Rule extends SoundRule>(rules: Record<string, Rule>): Record<string, Rule> =>
    Object.fromEntries(
      Object.entries(rules).map(([id, rule]) => {
        if (rule.pack !== packId) return [id, rule];
        const { pack: _pack, ...rest } = rule;
        return [id, rest as Rule];
      }),
    );
  const { [packId]: _removed, ...packs } = settings.packs;
  return {
    ...settings,
    packs,
    defaultsPack: settings.defaultsPack === packId ? DEFAULT_PACK_ID : settings.defaultsPack,
    projectRules: unlink(settings.projectRules),
    providerRules: unlink(settings.providerRules),
    projectGroups: unlink(settings.projectGroups),
  };
}

/** A new user pack ID from a name, unique among the host's packs. */
export function newPackId(settings: SoundSettings, name: string): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "pack";
  let id = `${USER_PACK_PREFIX}${slug}`;
  for (let n = 2; settings.packs[id]; n++) id = `${USER_PACK_PREFIX}${slug}-${n}`;
  return id;
}

/** Saves a pack under a new ID and returns the settings and the ID. */
export function addPack(settings: SoundSettings, pack: SoundPack): { settings: SoundSettings; id: string } {
  const id = newPackId(settings, pack.name);
  return { settings: { ...settings, packs: { ...settings.packs, [id]: pack } }, id };
}

/** The sound each event plays by default right now, as a pack. */
export function currentSoundsAsPack(settings: SoundSettings, name: string): SoundPack {
  const sounds: Partial<Record<SoundEventId, string>> = {};
  for (const event of SOUND_EVENT_IDS) sounds[event] = defaultSoundOf(settings, event);
  return { name, description: "", sounds };
}

/** A copy of any pack, for editing. */
export function duplicatePack(settings: SoundSettings, packId: string, name: string): SoundPack | undefined {
  const pack = findPack(settings, packId);
  return pack ? { name, description: pack.description, sounds: { ...pack.sounds } } : undefined;
}

/**
 * True for a new install where nothing a pack would replace is customized, so the first-run pack
 * picker may show. Volume and other general switches do not count. 0.3 stored a sound for every
 * event whenever it saved, so any stored event sound marks an existing install.
 */
export function isUntouched(settings: SoundSettings): boolean {
  if (settings.defaultsPack !== DEFAULT_PACK_ID) return false;
  if (Object.keys(settings.projectRules).length || Object.keys(settings.providerRules).length) return false;
  if (Object.keys(settings.projectGroups).length || Object.keys(settings.packs).length) return false;
  return SOUND_EVENT_IDS.every((event) => {
    const config = settings.events[event];
    return config.enabled === SOUND_EVENTS[event].defaultEnabled && config.sound === undefined;
  });
}
