// Safe wrappers around Web Storage. Private browsing, blocked cookies or
// a full quota must never break the app, so every access is guarded.
function safe(kind) {
  let area = null;
  try {
    area = window[kind];
    const probe = "__jarvis_probe__";
    area.setItem(probe, "1");
    area.removeItem(probe);
  } catch {
    area = null;
  }
  const memory = new Map();
  return {
    get(key, fallback = null) {
      try {
        const raw = area ? area.getItem(`jarvis.${key}`) : memory.get(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      const raw = JSON.stringify(value);
      try {
        if (area) area.setItem(`jarvis.${key}`, raw);
        else memory.set(key, raw);
      } catch {
        memory.set(key, raw);
      }
    },
    remove(key) {
      try {
        if (area) area.removeItem(`jarvis.${key}`);
      } catch {
        /* ignore */
      }
      memory.delete(key);
    },
  };
}

export const store = safe("localStorage");
export const sessionStore = safe("sessionStorage");
