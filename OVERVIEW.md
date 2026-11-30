Notification sounds plays a sound inside the Paseo app when something happens to one of your agents. Each event can have its own sound, picked from built-in sounds or from audio files you add. It does not depend on the operating system's notification sound, so it also works where Paseo's built-in notification sound stays silent, such as GNOME on Linux.

Open Settings, Plugins, Notification sounds to configure it. The page has five tabs: Sounds, Packs, Rules, Sound library, and Settings. Settings also holds the About section with the plugin version, author, source and support links, and sound credits. You can also reach the settings from the Command Center with "Notification sounds: settings" and "Notification sounds: project rules".

## Sound packs

A sound pack sets the sound for every event at once. Eight packs are built in: Default, Subtle, Musical, Retro arcade, Sci-fi, Voices, Classic synth, and Minimal. Each has a "Play through" button that plays all of its sounds in turn. New users see a one-time card that suggests picking a pack.

On the Packs tab you can use a pack everywhere, or apply it to a project, a group of projects, or a provider. Packs stay linked: edit a pack and every place that uses it changes. Make your own pack from scratch, duplicate a built-in one, or save your current sounds as a pack. Deleting a pack that is in use asks first; the places that used it fall back to their next layer.

## Events

The Sounds tab shows the pack used everywhere and every event, grouped into Needs you, Done, and More events. Each event can be turned on or off and given its own sound instead of the pack's, with a preview button.

- Agent finished: an agent completes its turn and is waiting for you. On by default.
- Agent failed: an agent stops because of an error. On by default.
- Permission needed: an agent asks to run a tool or change modes. On by default.
- Question asked: an agent asks you a question. On by default.
- Plan ready: an agent proposes a plan for you to approve. On by default.
- Agent started working, agent created, and agent archived. Off by default.

Subagents started by other agents are ignored unless you turn on "Include subagents". A repeat limit keeps several agents that finish together from playing the same sound many times.

By default, no sound plays for the agent you are looking at while the Paseo app is in front, the same rule Paseo uses for its own notifications. Turn off "Stay quiet for the agent you're viewing" in the Settings tab to hear every sound. The check runs on each device, so a phone or second computer that is not showing that agent still plays.

## With Paseo notifications

Paseo 0.18 added its own notifications, configured per device in Settings, Notifications. They work alongside this plugin and do not replace it:

- If Paseo's "Play sound" switch is on, a desktop notification plays the operating system's sound as well as this plugin's sound. Turn off "Play sound" to hear only the plugin. Plugins cannot read or change Paseo's notification settings, so this is a manual step.
- Paseo's "Agent needs permission" covers approvals, plans, and questions together. This plugin gives each of them its own sound.
- Paseo also notifies when a terminal needs input or finishes. The plugin API does not expose terminal events, so this plugin has no sounds for them.
- Paseo can push notifications to a phone while the app is closed. This plugin only plays while the app is open.

## Rules

Rules change the sounds for one project, a group of projects, or one agent provider, such as Claude Code or Codex. A rule uses a sound pack, sets sounds for the events you choose, or mutes every sound. With a pack, single events can still get their own sound. Events a rule leaves alone use the next layer. A project rule wins over its group, a group wins over a provider rule, and a provider rule wins over the Sounds tab. A project rule covers every workspace and worktree in that project, and a project can be in one group.

The Rules tab switches between Projects, Groups, and Providers and lists only the rules you have made, each with a short summary such as "Subtle", "Muted", or "2 custom sounds". Use "Add project rule", "Add provider rule", or "New group" to make one, and select a rule to edit it in place. From a workspace, the Command Center items "Notification sounds: mute this project" and "Notification sounds: unmute this project" do the same without opening settings.

## Sounds

Every sound row has a play button and a picker. The picker opens a searchable list grouped into sections, with a play button on each sound so you can listen before choosing. Star a sound to add it to Favorites, which appears at the top of the picker and of the Sound library tab; favorites are saved with the host's settings. While one preview plays, only your latest pick waits to play next. Disabling or unloading the plugin cancels its audio through Paseo. Built-in sounds are trimmed of silence so previews end promptly.

About 140 recorded sounds are built in, grouped into UI, Musical, Game, Voice, Sci-Fi, Impacts, and Whooshes sections, and the default for each event comes from them. They ship inside the plugin as compact MP3 data, so nothing is downloaded. The original thirteen synthesized sounds are still available under the Classic sections.

The bundled recorded sounds are licensed for distribution with Notification sounds only. Installing this plugin does not grant permission to redistribute those recordings separately or as part of another project. The source, author, and license of each sound are listed in `SOUND-LICENSES.md`.

Your own sounds live in the sound folder, `notification-sounds` inside the Paseo home directory (usually `~/.paseo/notification-sounds`). Each subfolder becomes a section, so a library organized into folders such as Warnings or Success keeps that structure. WAV, MP3, OGG, M4A, AAC, and FLAC files up to 5 MB are accepted. WAV and MP3 are the most portable; other formats depend on your device’s decoder. Imports are limited to 5,000 sounds and 256 MB total, with at most four section levels. Oversized or overly deep files are skipped, and partial imports show a summary. Symbolic links inside the sound folder are not supported. Use the Sound library tab to open the folder, or paste the path of a file or a whole folder on the host machine to copy it in, optionally into a named section. The volume setting applies to built-in sounds, supported PCM/32-bit float WAV files, and MP3 files without CRC protection. Other formats play at their recorded level.

## Pausing other media

Turn on "Allow sounds to pause media" in the Settings tab to let notifications pause music and videos while they play, then resume them afterward. Turning it on reveals a switch for each event, on by default, so you can pause for "Agent finished" but not for "Agent failed", for example. These per-event choices apply to every project and provider; rules change only which sound plays. Players that were already paused are left alone. The plugin attempts to resume only players it successfully paused that are still paused afterward. It cannot distinguish every manual playback change or player restart during a notification. Overlapping sounds share a pause; a disconnected client’s hold expires after one minute. It acts on the computer running the Paseo daemon, even when you listen to the notification on a different device. The setting shows how many supported media players it can see. Up to 16 players are controlled per notification. Media may remain paused while a sound waits behind other Paseo audio.

- **Linux:** Requires `gdbus`, a logged-in desktop session, and MPRIS players, such as most browsers, Spotify, and VLC.
- **Windows:** Requires Windows 10 version 1809 or later (including Windows 11), Windows PowerShell 5.1, and a logged-in desktop session. Controls apps that expose Windows media controls. If an app exposes multiple sessions with the same identifier, those sessions are skipped to avoid controlling the wrong one. With media pausing on, each notification starts several PowerShell processes first, so its sound can be delayed by a few seconds, or longer on a busy computer.
- **macOS:** Supports the Apple Music and Spotify desktop apps. Allow Automation access when macOS asks to control them. If access was denied, review System Settings → Privacy & Security → Automation for the app hosting the Paseo daemon. Closed apps are not launched. Browser videos and other players are not supported.

If media control is unavailable or denied, notification sounds still play. Windows and macOS support is new and has not been tested with real media players yet.

## Limits

Requires Paseo 0.13.0 or later. Browsers may require a click or a sound preview before allowing audio. Custom audio is transferred from the daemon to the connected client for playback; the plugin does not send it to third-party services.

Sounds play on every device where the Paseo app is open and connected to the host, including phones. Nothing plays while the app is closed or suspended; use Paseo's own notifications for that. Settings are shared by every client of the host. Sounds are queued with other Paseo audio, such as voice playback, and play in order. Adding files by path and opening the sound folder act on the machine running the daemon.

## Bug reports and feature requests

Report a bug or request a feature on the [GitHub issues page](https://github.com/BenKlingner/notification-sounds/issues), which is also linked from the About tab. For bugs, include your Paseo version, operating system, and the steps that cause the problem. Reports from Windows and macOS are especially helpful for media pausing.
