const TOKEN_KEY = 'blind-tasting.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';

  const res = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return data;
}

let pollTimer = null;
let lastRev = null;

export function startPolling(onChange, intervalMs = 4000) {
  stopPolling();
  const tick = async () => {
    try {
      const { rev } = await api('/api/poll');
      if (lastRev !== null && rev !== lastRev) onChange();
      lastRev = rev;
    } catch (err) {
      if (err.status === 401) {
        clearToken();
        stopPolling();
        onChange();
      }
    }
  };
  tick();
  pollTimer = setInterval(tick, intervalMs);
}

export function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  lastRev = null;
}
