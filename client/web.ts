import { Platform } from "react-native";

// The only module that touches DOM globals. tsconfig has no DOM lib, so they are typed here.
interface WebDocument {
  visibilityState?: string;
  hasFocus?: () => boolean;
}

/**
 * On web and desktop, whether the Paseo window is visible and has focus. Paseo uses the same
 * test before it suppresses a notification for the agent on screen. Always true on native,
 * where `AppState` alone decides.
 */
export function isWebWindowActive(): boolean {
  if (Platform.OS !== "web") return true;
  const document = (globalThis as { document?: WebDocument }).document;
  if (!document) return true;
  if (document.visibilityState !== undefined && document.visibilityState !== "visible") return false;
  return typeof document.hasFocus === "function" ? document.hasFocus() : true;
}
