// Built-in sound packs, and lookups that cover both built-in and user packs.
// The Default pack must always equal the original default of each event (shared/events.ts):
// users who never chose a sound hear it, and tests/compat.test.cjs holds it to that.

import { SOUND_EVENTS, SOUND_EVENT_IDS, type SoundEventId } from "./events";
import { DEFAULT_PACK_ID, isUserPackId } from "./pack-ids";
import type { SoundPack, SoundSettings } from "./settings";

export { DEFAULT_PACK_ID, USER_PACK_PREFIX, isUserPackId } from "./pack-ids";

export interface BuiltinPack extends SoundPack {
  id: string;
}

type EventSounds = Record<SoundEventId, string>;

const DEFAULT_SOUNDS = Object.fromEntries(
  SOUND_EVENT_IDS.map((id) => [id, SOUND_EVENTS[id].defaultSound]),
) as EventSounds;

// Drafts, to be approved by listening before 0.4 ships.
export const BUILTIN_PACKS: readonly BuiltinPack[] = [
  {
    id: DEFAULT_PACK_ID,
    name: "Default",
    description: "The original sounds: gentle mallets and chat knocks.",
    sounds: DEFAULT_SOUNDS,
  },
  {
    id: "subtle",
    name: "Subtle",
    description: "Short, quiet pings for an open-plan office.",
    sounds: {
      finished: "bundled:UI/Soft flute completed two-tone",
      error: "bundled:UI/Short error buzz pop",
      permission: "bundled:UI/Thin app notification ping",
      question: "bundled:UI/Glassy message alert ping",
      plan: "bundled:UI/Soft flute tone alert",
      turnStarted: "bundled:UI/Soft whoosh message sent",
      agentCreated: "bundled:UI/Snappy bubble pop alert",
      agentArchived: "bundled:UI/Airy swipe message sent",
    },
  },
  {
    id: "musical",
    name: "Musical",
    description: "Warm kalimba, marimba, and flute phrases.",
    sounds: {
      finished: "bundled:UI/Warm kalimba done melody",
      error: "bundled:UI/Low bass three-note pulse",
      permission: "bundled:UI/Upbeat glockenspiel bell alert",
      question: "bundled:Musical/Playful flute trill alert",
      plan: "bundled:Musical/Plucked zither message flourish",
      turnStarted: "bundled:UI/Short wooden mallet alert",
      agentCreated: "bundled:UI/Playful xylophone message sent",
      agentArchived: "bundled:UI/Warm marimba process completed",
    },
  },
  {
    id: "retro-arcade",
    name: "Retro arcade",
    description: "Chiptune blips, coins, and level-complete fanfares.",
    sounds: {
      finished: "bundled:Game/Level completed fanfare arpeggio",
      error: "bundled:Game/Descending arcade defeat fanfare",
      permission: "bundled:Game/Retro chiptune notification blip",
      question: "bundled:Game/Retro arcade jump boing",
      plan: "bundled:Game/Bubbly arcade reveal arpeggio",
      turnStarted: "bundled:Game/Retro arcade menu close",
      agentCreated: "bundled:Game/Crisp coin collect ding",
      agentArchived: "bundled:Game/Retro arcade crunch hit",
    },
  },
  {
    id: "sci-fi",
    name: "Sci-fi",
    description: "Starship chirps, airlocks, and HUD alerts.",
    sounds: {
      finished: "bundled:Sci-Fi/Futuristic space notification arpeggio",
      error: "bundled:Sci-Fi/Aggressive static rip glitch",
      permission: "bundled:Sci-Fi/Futuristic HUD double chirp",
      question: "bundled:Sci-Fi/Space control activate chirp",
      plan: "bundled:Sci-Fi/Spacious futuristic shimmer alert",
      turnStarted: "bundled:Sci-Fi/Pneumatic space door slide",
      agentCreated: "bundled:Sci-Fi/Space airlock door unseal",
      agentArchived: "bundled:Sci-Fi/Pneumatic space hatch hiss",
    },
  },
  {
    id: "voices",
    name: "Voices",
    description: "Characters that cheer when work is done and clear their throat when they need you.",
    sounds: {
      finished: "bundled:Voice/Enthusiastic male well done",
      error: "bundled:UI/Low two-note fail thud",
      permission: "bundled:Voice/Polite attention cough",
      question: "bundled:Voice/Cartoon throat clear ahem",
      plan: "bundled:Voice/Two-note attention calling whistle",
      turnStarted: "bundled:Voice/Cartoon female good luck",
      agentCreated: "bundled:Voice/Elderly wizard it shall be done",
      agentArchived: "bundled:Voice/Country male git er done",
    },
  },
  {
    id: "classic",
    name: "Classic synth",
    description: "The original thirteen synthesized tones.",
    sounds: {
      finished: "builtin:success",
      error: "builtin:error",
      permission: "builtin:knock",
      question: "builtin:bubble",
      plan: "builtin:chime",
      turnStarted: "builtin:soft",
      agentCreated: "builtin:rise",
      agentArchived: "builtin:fall",
    },
  },
  {
    id: "minimal",
    name: "Minimal",
    description: "Sounds only when an agent finishes, fails, or needs you.",
    sounds: {
      finished: "bundled:UI/Gentle mallet task completed",
      error: "bundled:UI/Low two-note fail thud",
      permission: "bundled:UI/Crisp two-note alert chime",
      question: "bundled:UI/Crisp two-note alert chime",
      plan: "bundled:UI/Crisp two-note alert chime",
      turnStarted: "none",
      agentCreated: "none",
      agentArchived: "none",
    },
  },
];

const BUILTIN_BY_ID = new Map(BUILTIN_PACKS.map((pack) => [pack.id, pack]));

/** A built-in or user pack, or undefined when the ID names no pack (for example a deleted one). */
export function findPack(settings: Pick<SoundSettings, "packs">, id: string | undefined): SoundPack | undefined {
  if (!id) return undefined;
  return isUserPackId(id) ? settings.packs[id] : BUILTIN_BY_ID.get(id);
}

/** The pack's sound for one event, or undefined when the pack is missing or leaves it out. */
export function packSound(
  settings: Pick<SoundSettings, "packs">,
  id: string | undefined,
  event: SoundEventId,
): string | undefined {
  return findPack(settings, id)?.sounds[event];
}
