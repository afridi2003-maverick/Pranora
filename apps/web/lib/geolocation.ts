/** Middle of Dhaka, used to search for clinics when the person's place is unknown. */
export const DHAKA_CENTER = { lat: 23.7465, lng: 90.3752 };

/** The browser's current position, or null when it is refused, missing or slow. */
export function getCurrentCoords(timeoutMs = 5000): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    // The browser's own timeout does not count time spent on its permission prompt.
    const timer = setTimeout(() => resolve(null), timeoutMs);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { timeout: timeoutMs }
    );
  });
}
