/** The built-in pack that holds the original default sound of each event. */
export const DEFAULT_PACK_ID = "default";

/** User pack IDs start with this; every other pack ID names a built-in pack. */
export const USER_PACK_PREFIX = "user:";

export function isUserPackId(id: string): boolean {
  return id.startsWith(USER_PACK_PREFIX);
}
