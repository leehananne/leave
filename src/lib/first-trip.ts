const KEY = "leave.first-trip";

/** Whether this browser has shown what happens after a first trip. True if it can't be remembered, so it never nags. */
export function seenFirstTrip(): boolean {
  try { return localStorage.getItem(KEY) !== null; } catch { return true; }
}
export function markFirstTripSeen() {
  try { localStorage.setItem(KEY, "1"); } catch { /* private window */ }
}
