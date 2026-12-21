type UmamiWindow = Window & {
  umami?: {
    track?: (eventName: string, eventData?: Record<string, unknown>) => void;
  };
};

export function trackEvent(
  eventName: string,
  eventData?: Record<string, unknown>,
) {
  if (typeof window === "undefined") return;

  const umami = (window as UmamiWindow).umami;
  if (typeof umami?.track !== "function") return;

  try {
    umami.track(eventName, eventData);
  } catch {
    // Never let analytics break UX
  }
}


/**
 * Inline bootstrap loaded before Umami. It keeps the self-hosted tracker and recorder
 * privacy-preserving without changing the Umami dashboard or its historical website id:
 * - strips query strings and fragments from URLs sent to analytics and recordings
 * - suppresses tracker events and recorder startup on shared-reading payload URLs
 * - redacts shared-reading paths if they appear as a referrer/referring URL
 */
export const UMAMI_PRIVACY_BOOTSTRAP = `
(function () {
  if (typeof window === "undefined") return;
  var origin = window.location.origin;
  function isShared(pathname) {
    return typeof pathname === "string" && pathname.indexOf("/read/shared/") === 0;
  }
  function sanitizeUrl(value) {
    if (typeof value !== "string" || !value) return value;
    try {
      var url = new URL(value, origin);
      url.search = "";
      url.hash = "";
      if (isShared(url.pathname)) url.pathname = "/read/shared";
      return url.toString();
    } catch (e) {
      return value;
    }
  }
  function sanitizePayload(value) {
    if (!value || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map(sanitizePayload);
    var result = {};
    for (var key in value) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
      var item = value[key];
      if (
        (key === "url" || key === "href" || key === "referrer" || key === "referrerUrl" || key === "src" || key === "path" || key === "pathname") &&
        typeof item === "string"
      ) {
        result[key] = sanitizeUrl(item);
      } else if (item && typeof item === "object") {
        result[key] = sanitizePayload(item);
      } else {
        result[key] = item;
      }
    }
    return result;
  }
  // Umami calls before-send as (eventType, payload) and sends the returned object.
  window.__umamiBeforeSend = function (type, payload) {
    try {
      if (isShared(window.location.pathname)) return false;
      return sanitizePayload(payload);
    } catch (e) {
      return payload;
    }
  };
  if (typeof window.fetch === "function") {
    var originalFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      try {
        var rawUrl = typeof input === "string" ? input : input && input.url ? input.url : "";
        var gstat = "https://gstat.up.railway.app";
        if (rawUrl.indexOf(gstat + "/") === 0) {
          var endpoint = rawUrl.slice(gstat.length);
          if (isShared(window.location.pathname)) {
            if (endpoint.indexOf("/api/websites/") === 0 && endpoint.indexOf("/recorder") !== -1) {
              return Promise.resolve(new Response(JSON.stringify({ enabled: false, replayEnabled: false, heatmapEnabled: false }), { status: 200, headers: { "Content-Type": "application/json" } }));
            }
            if (endpoint.indexOf("/api/send") === 0 || endpoint.indexOf("/api/record") === 0) {
              return Promise.resolve(new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }));
            }
          }
          if ((endpoint.indexOf("/api/record") === 0 || endpoint.indexOf("/api/send") === 0) && init && typeof init.body === "string") {
            try {
              var parsed = JSON.parse(init.body);
              init = Object.assign({}, init, { body: JSON.stringify(sanitizePayload(parsed)) });
            } catch (e) {}
          }
        }
      } catch (e) {}
      return originalFetch(input, init);
    };
  }
})();
`;
