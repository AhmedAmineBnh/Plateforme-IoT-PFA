let accessToken: string | null = null;
const listeners = new Set<() => void>();

export function getAccessToken() {
  return accessToken;
}

export function subscribeToAccessToken(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setAccessToken(token: string | null) {
  if (accessToken === token) return;

  accessToken = token;
  listeners.forEach((listener) => listener());
}
