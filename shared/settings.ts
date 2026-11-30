import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { SOUND_EVENTS, SOUND_EVENT_IDS, type SoundEventId } from "./events";
import { DEFAULT_PACK_ID } from "./pack-ids";

/**
 * A sound reference: `bundled:<id>` (audio shipped with the plugin), `builtin:<id>` (synthesized
 * classics), `custom:<file name>`, or `none`. Custom files live in the daemon's sound folder;
 * see server/sounds.ts.
 */
export const SoundRefSchema = z.string().min(1).max(2048);

const eventSettingsSchema = (id: SoundEventId) =>
  z
    .object({
      enabled: z.boolean().default(SOUND_EVENTS[id].defaultEnabled),
      /** This event's own sound. Without one, the event uses the defaults pack (`defaultsPack`).
       *  Documents saved by 0.3 and earlier hold a sound for every event, so their sounds stay. */
      sound: SoundRefSchema.optional(),
      /** Pause other media while this event's sound plays, when `pauseMedia` allows it. Applies
       *  to every project and provider; rules change only the sound. */
      pauseMedia: z.boolean().default(true),
    })
    .prefault({});

const eventsShape = Object.fromEntries(
  SOUND_EVENT_IDS.map((id) => [id, eventSettingsSchema(id)]),
) as { [K in SoundEventId]: ReturnType<typeof eventSettingsSchema> };

const EventSoundsSchema = z.partialRecord(z.enum(SOUND_EVENT_IDS), SoundRefSchema);

/**
 * Overrides for one project, group, or provider. `events` maps an event to a sound reference;
 * `none` silences it. An event the rule leaves out comes from the rule's `pack`, and an event
 * neither covers falls through to the next layer.
 */
export const SoundRuleSchema = z.object({
  /** Display name saved with the rule, so it still reads well if the project disappears. */
  name: z.string().default(""),
  mode: z.enum(["muted", "custom"]).default("custom"),
  events: EventSoundsSchema.default({}),
  /** A linked pack: editing the pack changes every rule that uses it. */
  pack: z.string().min(1).optional(),
});

export type SoundRule = z.infer<typeof SoundRuleSchema>;

/** A rule shared by several projects. A project belongs to at most one group. */
export const ProjectGroupSchema = SoundRuleSchema.extend({
  projectIds: z.array(z.string()).default([]),
});

export type ProjectGroup = z.infer<typeof ProjectGroupSchema>;

/** A named set of event sounds. Events it leaves out fall through to the next layer. */
export const SoundPackSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().max(300).default(""),
  sounds: EventSoundsSchema.default({}),
});

export type SoundPack = z.infer<typeof SoundPackSchema>;

export const SoundSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  /** 0 to 100. Applies to built-in sounds, PCM WAV, and MP3; other formats play as recorded. */
  volume: z.number().int().min(0).max(100).default(70),
  includeSubagents: z.boolean().default(false),
  /** Stay silent for the agent the user is looking at in a foreground app, as Paseo's own
   *  notifications do. Checked on each device, so another device still plays. */
  skipFocusedAgent: z.boolean().default(true),
  /** Master switch: lets events pause other media on the daemon machine while their sound
   *  plays. Each event opts in with its own `pauseMedia`. */
  pauseMedia: z.boolean().default(false),
  /** Minimum gap between two sounds for the same event, so a burst of agents plays once. */
  cooldownMs: z.number().int().min(0).max(60_000).default(1500),
  events: z.object(eventsShape).prefault({}),
  /** Starred sound references, in the order they were starred; shown first in the picker. */
  favorites: z.array(SoundRefSchema).default([]),
  /** Keyed by Paseo project ID. Checked before provider rules. */
  projectRules: z.record(z.string(), SoundRuleSchema).default({}),
  /** Keyed by provider ID such as `claude` or `codex`. */
  providerRules: z.record(z.string(), SoundRuleSchema).default({}),
  /** Keyed by group ID. Checked after project rules and before provider rules. */
  projectGroups: z.record(z.string(), ProjectGroupSchema).default({}),
  /** The pack events use when they have no sound of their own. A built-in or user pack ID. */
  defaultsPack: z.string().min(1).default(DEFAULT_PACK_ID),
  /** User packs, keyed by an ID that starts with `user:`. Built-in packs live in code. */
  packs: z.record(z.string(), SoundPackSchema).default({}),
  /** Set once the user closes the first-run pack picker. */
  onboardingDismissed: z.boolean().default(false),
});

export type SoundSettings = z.infer<typeof SoundSettingsSchema>;

export const soundSettings = defineSettings({
  id: "sounds",
  scope: "host",
  version: 1,
  schema: SoundSettingsSchema,
});
