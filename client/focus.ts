import type { PluginClientContext } from "@getpaseo/plugin/client";
import { AppState } from "react-native";
import { isWebWindowActive } from "./web";

export type IsViewingAgent = (agentId: string) => boolean;

/**
 * Builds the check for "the user is looking at this agent right now": the app is in the
 * foreground (and, on web and desktop, its window is visible and focused), and the focused
 * composer belongs to the agent. This matches when Paseo suppresses its own notification.
 *
 * `PluginComposer` carries no agent ID. Paseo hands out one composer object per agent state, so
 * the focused composer and the agent's composer are the same object when they are the same agent.
 * If that ever stops holding, the check answers false and the sound plays, which is the safe side.
 */
export function createFocusCheck(client: PluginClientContext): IsViewingAgent {
  return (agentId) => {
    if (typeof client.composers !== "function") return false;
    if (AppState.currentState !== "active" || !isWebWindowActive()) return false;
    try {
      const focused = client.composers({ focused: true })[0];
      if (!focused) return false;
      return client.composers({ agentId })[0] === focused;
    } catch {
      return false;
    }
  };
}
