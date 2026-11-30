import { SOUND_EVENTS, type SoundEventId } from "./events";
import { DEFAULT_PACK_ID, packSound } from "./packs";
import type { ProjectGroup, SoundRule, SoundSettings } from "./settings";

export interface SoundContext {
  projectId?: string | null;
  /** Provider ID such as `claude`; a `provider/model` string is also accepted. */
  provider?: string | null;
}

export type SoundSource = "global" | "project" | "group" | "provider";

export interface ResolvedSound {
  /** Sound reference to play, or `none`. */
  sound: string;
  source: SoundSource;
}

export function providerIdOf(provider: string | null | undefined): string | null {
  const id = provider?.split("/")[0]?.trim();
  return id ? id : null;
}

/**
 * What one rule says about an event: a sound, `none`, or undefined to fall through. A sound the
 * rule picks for the event plays even when the event is off, as in 0.3. A pack only fills events
 * that are on, so linking a pack never turns on an event the user switched off.
 */
function fromRule(settings: SoundSettings, rule: SoundRule | undefined, event: SoundEventId): string | undefined {
  if (!rule) return undefined;
  if (rule.mode === "muted") return "none";
  const own = rule.events[event];
  if (own !== undefined) return own;
  return settings.events[event].enabled ? packSound(settings, rule.pack, event) : undefined;
}

/** The group a project belongs to. A project is in at most one group; the first match wins. */
export function groupOf(settings: SoundSettings, projectId: string | null | undefined): [string, ProjectGroup] | undefined {
  if (!projectId) return undefined;
  for (const entry of Object.entries(settings.projectGroups)) {
    if (entry[1].projectIds.includes(projectId)) return entry;
  }
  return undefined;
}

/** Whether a sound for this host can depend on the project, so the watcher must look it up. */
export function usesProjectContext(settings: SoundSettings): boolean {
  return (
    Object.keys(settings.projectRules).length > 0 ||
    Object.values(settings.projectGroups).some((group) => group.projectIds.length > 0)
  );
}

/**
 * The sound an event plays when no rule applies: the event's own sound, else the defaults pack,
 * else the Default pack (for a deleted or partial defaults pack). Ignores whether it is enabled.
 */
export function defaultSoundOf(settings: SoundSettings, event: SoundEventId): string {
  return (
    settings.events[event].sound ??
    packSound(settings, settings.defaultsPack, event) ??
    packSound(settings, DEFAULT_PACK_ID, event) ??
    SOUND_EVENTS[event].defaultSound
  );
}

/**
 * Picks the sound for one event: a project rule wins over the project's group, which wins over a
 * provider rule, which wins over the default for the event. A muted rule silences every event.
 */
export function resolveSound(settings: SoundSettings, event: SoundEventId, context: SoundContext): ResolvedSound {
  const project = context.projectId ? settings.projectRules[context.projectId] : undefined;
  const projectSound = fromRule(settings, project, event);
  if (projectSound !== undefined) return { sound: projectSound, source: "project" };

  const groupSound = fromRule(settings, groupOf(settings, context.projectId)?.[1], event);
  if (groupSound !== undefined) return { sound: groupSound, source: "group" };

  const providerId = providerIdOf(context.provider);
  const provider = providerId ? settings.providerRules[providerId] : undefined;
  const providerSound = fromRule(settings, provider, event);
  if (providerSound !== undefined) return { sound: providerSound, source: "provider" };

  const global = settings.events[event];
  return { sound: global.enabled ? defaultSoundOf(settings, event) : "none", source: "global" };
}
