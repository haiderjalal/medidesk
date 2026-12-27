const MINUTE = 60_000;

/** Time without mouse, keyboard or touch input before someone is signed out. */
export const IDLE_LIMIT_MS = 30 * MINUTE;
/** How long before that the warning appears. */
export const IDLE_WARNING_MS = 2 * MINUTE;
/** While someone is active, the browser tells the server at most this often. */
export const ACTIVITY_PING_MS = MINUTE;
/** The server allows slightly longer, because its record can lag by one ping. */
export const SERVER_IDLE_LIMIT_MS = IDLE_LIMIT_MS + 2 * MINUTE;
