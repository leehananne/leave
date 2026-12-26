export type SettingsStatus = "loading" | "ready" | "error";

/**
 * Whose settings are loaded, seen from who's signed in now. On the first render after signing in, the store still says
 * "ready" about being signed out. Taking that as this person's would read as "never set up" and send them through setup again.
 */
export const statusFor = (status: SettingsStatus, userId: string | null, loadedFor: string | null): SettingsStatus =>
  status === "ready" && userId !== null && userId !== loadedFor ? "loading" : status;
