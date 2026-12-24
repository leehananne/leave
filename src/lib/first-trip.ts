/** Whether this browser has shown something once. True if that can't be remembered, so it never nags. */
const seen = (key: string): boolean => {
  try { return localStorage.getItem(key) !== null; } catch { return true; }
};
const mark = (key: string) => {
  try { localStorage.setItem(key, "1"); } catch { /* private window */ }
};

/** What happens after a first trip (first-trip.tsx). */
const GUIDE = "leave.first-trip";
export const seenFirstTrip = () => seen(GUIDE);
export const markFirstTripSeen = () => mark(GUIDE);

/** The way back to your trips (home-pointer.tsx). */
const POINTER = "leave.home-pointer";
export const seenHomePointer = () => seen(POINTER);
export const markHomePointerSeen = () => mark(POINTER);
