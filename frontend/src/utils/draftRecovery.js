// Only unacknowledged edits live here. Read after an authenticated resume GET.
const prefix = 'haveResume:pending:';
const ttl = 7 * 86400000;

function keyFor(id) {
  const user = JSON.parse(localStorage.getItem('userInfo'));
  const owner = user?._id || user?.id;
  return owner && id ? prefix + encodeURIComponent(owner) + ':' + encodeURIComponent(id) : null;
}

export function checkpoint(id, payload) {
  try {
    const key = keyFor(id);
    if (!key) return null;
    const record = JSON.stringify({ savedAt: Date.now(), payload });
    localStorage.setItem(key, record);
    return { key, record };
  } catch { return null; } // Disabled or full storage must never block autosave.
}

export function forgetDraft(ticket) {
  try {
    if (ticket && localStorage.getItem(ticket.key) === ticket.record) {
      localStorage.removeItem(ticket.key);
    }
  } catch {}
}

export function readDraft(id) {
  try {
    const key = keyFor(id);
    const record = key && localStorage.getItem(key);
    if (!record) return null;
    const { savedAt, payload } = JSON.parse(record);
    const ticket = { key, record };
    if (!(savedAt > Date.now() - ttl) || !Array.isArray(payload?.resumeData?.sections)) {
      forgetDraft(ticket);
      return null;
    }
    return { savedAt, payload, ticket };
  } catch { return null; }
}

export function clearDrafts(expiredOnly = false) {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      if (expiredOnly) {
        try {
          if (JSON.parse(localStorage.getItem(key)).savedAt > Date.now() - ttl) continue;
        } catch {}
      }
      localStorage.removeItem(key);
    }
  } catch {}
}
