// Edits that the settings screens and Command Center items save. They live here, apart from the
// UI, so tests/compat.test.cjs can prove that the ones that should not change a sound do not.

import type { SoundEventId } from "./events";
import type { SoundRule, SoundSettings } from "./settings";

export type RuleBehavior = "pack" | "custom" | "muted";

export function ruleBehavior(rule: SoundRule): RuleBehavior {
  return rule.mode === "muted" ? "muted" : rule.pack ? "pack" : "custom";
}

/** Turns an event on or off, keeping its sound. */
export function setEventEnabled(settings: SoundSettings, event: SoundEventId, enabled: boolean): SoundSettings {
  return { ...settings, events: { ...settings.events, [event]: { ...settings.events[event], enabled } } };
}

/** Gives an event its own sound, or with undefined, lets it follow the defaults pack. */
export function setEventSound(settings: SoundSettings, event: SoundEventId, sound: string | undefined): SoundSettings {
  const { sound: _old, ...rest } = settings.events[event];
  const next = sound === undefined ? rest : { ...rest, sound };
  return { ...settings, events: { ...settings.events, [event]: next } };
}

/** Changes what a rule does. Its own sounds and pack are kept, so switching back restores them. */
export function setRuleBehavior(rule: SoundRule, behavior: RuleBehavior, defaultsPack: string): SoundRule {
  if (behavior === "muted") return { ...rule, mode: "muted" };
  if (behavior === "pack") return { ...rule, mode: "custom", pack: rule.pack ?? defaultsPack };
  const { pack: _pack, ...rest } = rule;
  return { ...rest, mode: "custom" };
}

/** Sets a rule's sound for one event, or with undefined, lets the event fall through. */
export function setRuleEvent(rule: SoundRule, event: SoundEventId, sound: string | undefined): SoundRule {
  const events = { ...rule.events };
  if (sound === undefined) delete events[event];
  else events[event] = sound;
  return { ...rule, events };
}

/** Mutes a project, keeping any sounds and pack its rule had so unmuting restores them. */
export function muteProject(settings: SoundSettings, projectId: string, name: string): SoundSettings {
  const current = settings.projectRules[projectId];
  const rule: SoundRule = { ...current, name, events: current?.events ?? {}, mode: "muted" };
  return { ...settings, projectRules: { ...settings.projectRules, [projectId]: rule } };
}

/** Unmutes a project. A rule that was only a mute is removed. */
export function unmuteProject(settings: SoundSettings, projectId: string): SoundSettings {
  const rule = settings.projectRules[projectId];
  if (!rule || rule.mode !== "muted") return settings;
  const projectRules = { ...settings.projectRules };
  if (Object.keys(rule.events).length === 0 && !rule.pack) delete projectRules[projectId];
  else projectRules[projectId] = { ...rule, mode: "custom" };
  return { ...settings, projectRules };
}
