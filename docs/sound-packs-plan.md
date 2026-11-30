# Sound packs and settings redesign (0.4 and 0.5)

Status: 0.4 built 2026-11-29 (uncommitted); built-in packs await listening approval. 0.5 not started.

## Goals

- One-click sound packs, built in and user made, linked to where they are applied.
- Packs apply everywhere, to a project, to a group of projects, or to a provider.
- Packs can be exported to a folder and imported on another computer.
- Per-device settings: mute, volume, snooze, and quiet hours.
- A cleaner settings screen with fewer tabs and shorter text, plus a first-run pack picker.

## Compatibility rules

Existing users must hear exactly the same sounds after upgrading.

1. Only additive schema changes inside settings version 1. Every new field has a default, so a
   stored version 1 document parses unchanged.
2. Sound references (`bundled:`, `builtin:`, `custom:`, `none`) never change format. A renamed or
   moved bundled sound gets an alias entry so old references still resolve.
3. If a change cannot be additive, bump to version 2 with `migrate`, never a silent reshape.
4. Every edit the screens save without a sound choice (event switch, "From pack" on a sound
   equal to the pack, mute and unmute, empty rules and groups, pack round trips) lives in
   `shared/rule-actions.ts` or `shared/pack-actions.ts`, and the compat test runs each one against
   every fixture and requires identical sounds, also after a downgrade to 0.3.
5. A golden test resolves every event for every project, group, and provider context against a
   fixture copied from a real version 1 document, before and after, and requires identical sounds.
6. Known limit: an older plugin version strips fields it does not know when it saves (Zod strips
   unknown keys). Downgrading keeps sounds and rules but loses packs and groups. Say so in the
   release notes.

## Data model (host settings, still version 1)

- `events[e].sound` becomes optional and means "override". Stored documents have a sound for
  every event, so for current users every event stays an override and nothing changes. An event
  with no override takes its sound from the defaults pack.
- `defaultsPack: string`, default `builtin:default`. The built-in Default pack holds today's
  default sounds, so new users hear what they hear today.
- `packs: Record<id, { name, description, sounds: Partial<Record<event, ref>> }>` for user packs.
  Built-in packs live in code with ids `builtin:<slug>`; user packs use `user:<slug>`.
- `SoundRule` gains `pack?: string`. Within a rule: muted wins, then the rule's per-event
  override, then its pack, then the next layer. A rule's own sound plays even for an event that
  is off (as in 0.3), but a pack only fills events that are on, so linking a pack never turns on
  an event the user switched off.
- `projectGroups: Record<id, SoundRule & { projectIds: string[] }>`: the rule fields sit on the
  group, and its `name` is the group name. A project belongs to at most one group. Precedence: project rule, then group rule, then provider rule, then
  defaults.
- `onboardingDismissed: boolean`, default false. The first-run card shows only when no event
  has a stored sound, every event switch is at its default, and there are no rules, groups, or
  packs. 0.3 stored a sound for every event whenever it saved, so existing users never see it;
  only a 0.3 user who never saved anything does, and "Keep Default" changes nothing.
- Applying a pack everywhere clears the event overrides after a confirmation that names how many
  custom sounds it replaces.

Deleting a user pack that is in use asks first and falls back to the next layer.

## Device settings (separate document, `scope: "device"`)

`{ muted, volume: number | null, snoozeUntil: string | null, quietHours: { enabled, start, end } }`.
It is stored apart from the host document, so it cannot affect shared settings.

Risk: device settings can only be read through `useSettings` inside a component, and the watcher
runs outside React. Plan: the snooze header button component, which renders in every workspace,
reads the device document and publishes it to a module store that the watcher reads. Until it
has rendered once after launch, the watcher assumes "not muted". Spike this on desktop and on
Android before building the UI.

## Sharing packs

Export writes `<sound folder>/packs/<slug>/pack.json`
(`{ format: 1, name, description, sounds }`) and copies any `custom:` sounds the pack uses into
`packs/<slug>/sounds/`. Bundled sounds are referenced by name and never copied, so the Envato
licence (distribution only with this plugin) is respected. Import copies those files into the
sound folder under `Imported/<pack name>/`, rewrites the references, and skips unknown references
with a summary.

## Settings layout

- Tabs as built: Sounds, Packs, Rules, Sound library, Settings. The library stays its own tab
  because it also manages your files and favorites.
- **Sounds**: the current pack with a picker and a "play through" preview, then compact event
  rows (switch, sound, play) grouped as Needs you, Done, and a collapsed More events.
- **Packs**: built-in and your packs; apply, duplicate, edit, rename, delete, export, import,
  and "Save current sounds as a pack".
- **Rules**: Projects, Groups, and Providers behind one switcher. Lists only existing rules plus
  "Add rule"; each rule picks a pack, mute, or custom sounds.
- **Settings**: general, this device, snooze and quiet hours, media pausing, your sound files,
  and About at the bottom.
- Every hint fits on one line; platform details move behind a "Details" disclosure.
- Snooze: a header button (bell or bell-off) with 30 minutes, 1 hour, until tomorrow, and resume,
  each for "this device" or "all devices", plus matching Command Center items.

## Phases

- **0.4.0**: resolver and data model with golden tests, built-in and user packs, linked
  application everywhere, to projects, groups, and providers, the new tab layout, and first run.
- **0.5.0**: device settings spike, then device mute and volume, snooze, quiet hours, and pack
  export and import.

## Open points

- Decided 2026-11-29: snooze and quiet hours are per device, plus a "Snooze all devices" option.
  That option stores `snoozeAllUntil: string | null` (default null) in the host document, so it
  needs no device bridge. A sound plays only if neither the host snooze nor this device's snooze
  or quiet hours is active.
- Decided 2026-11-29: I draft 6 to 8 built-in packs from the bundled sounds. The user approves
  each pack by previewing it with "play through" in a dev build before 0.4 ships.
