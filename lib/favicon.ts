/** Content-derived revision for the static favicon set (first 12 hex chars). */
export const FAVICON_REVISION = "fd6115f8d601";

const versioned = (path: string) => `${path}?v=${FAVICON_REVISION}`;

export const FAVICON_PATHS = {
  ico: versioned("/favicon.ico"),
  svg: versioned("/favicon.svg"),
  png32: versioned("/favicon-32x32.png"),
  png192: versioned("/favicon-192.png"),
  png512: versioned("/favicon-512.png"),
} as const;
