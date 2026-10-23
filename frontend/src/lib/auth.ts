// Reads the `role` claim from a JWT without verifying it.
// UI hint only — the backend enforces roles on every protected endpoint.
export function getTokenRole(token: string | null): string | null {
  if (!token) return null;
  try {
    const payload = token.split('.')[1];
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const role = JSON.parse(atob(padded)).role;
    return typeof role === 'string' ? role : null;
  } catch {
    return null;
  }
}

export function logout(): void {
  localStorage.removeItem('access_token');
  window.location.href = '/login';
}
