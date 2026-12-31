import type { PluginClientContext } from "@getpaseo/plugin/client";
import { createFocusCheck } from "./client/focus";
import { createSoundPlayer } from "./client/player";
import { soundSettingsPage } from "./client/settings/common";
import { requestRuleTab } from "./client/settings/rules-page";
import { requestSettingsTab, SettingsTabs } from "./client/settings/tabs";
import { updateSettings } from "./client/settings-store";
import { watchAgents } from "./client/watcher";
import { SOUND_EVENTS } from "./shared/events";
import { muteProject, unmuteProject } from "./shared/rule-actions";
import { defaultSoundOf } from "./shared/rules";

const SETTINGS_ID = "sounds";

export default function contribute(client: PluginClientContext) {
  const player = createSoundPlayer(client);
  const stopWatching = watchAgents(client, player, createFocusCheck(client));

  client.addSettingsScreen({
    id: SETTINGS_ID,
    title: "Notification sounds",
    icon: "Volume2",
    Component: soundSettingsPage(player, SettingsTabs),
  });

  client.addCommandCenterItem({
    id: "open-settings",
    title: "Notification sounds: settings",
    icon: "Volume2",
    context: "global",
    onSelect({ openSettings }) {
      requestSettingsTab("sounds");
      openSettings(SETTINGS_ID);
    },
  });

  client.addCommandCenterItem({
    id: "open-project-rules",
    title: "Notification sounds: project rules",
    icon: "FolderGit2",
    context: "global",
    onSelect({ openSettings }) {
      requestRuleTab("projects");
      requestSettingsTab("rules");
      openSettings(SETTINGS_ID);
    },
  });

  client.addCommandCenterItem({
    id: "mute-project",
    title: "Notification sounds: mute this project",
    icon: "VolumeX",
    context: "workspace",
    async onSelect({ rpc, workspace }) {
      const projectId = workspace.projectId;
      if (!projectId) return; // A workspace without a project has nothing to mute.
      await updateSettings(rpc, (current) => muteProject(current, projectId, workspace.projectDisplayName ?? projectId));
      player.invalidate();
    },
  });

  client.addCommandCenterItem({
    id: "unmute-project",
    title: "Notification sounds: unmute this project",
    icon: "Volume2",
    context: "workspace",
    async onSelect({ rpc, workspace }) {
      const projectId = workspace.projectId;
      if (!projectId) return;
      await updateSettings(rpc, (current) => unmuteProject(current, projectId));
      player.invalidate();
    },
  });

  client.addCommandCenterItem({
    id: "test-sound",
    title: "Notification sounds: play the finished sound",
    icon: "BellRing",
    context: "global",
    async onSelect() {
      const settings = await player.readSettings();
      await player.play(
        settings ? defaultSoundOf(settings, "finished") : SOUND_EVENTS.finished.defaultSound,
        settings?.volume ?? 70,
        Boolean(settings?.pauseMedia && settings.events.finished.pauseMedia),
      );
    },
  });

  return () => {
    stopWatching();
    player.dispose();
  };
}
