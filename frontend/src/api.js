export async function apiFetch(input, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = sessionStorage.getItem('slm_access_token');
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(input, { ...options, headers });
  const url = String(input);
  if (response.status === 401 && !url.includes('/api/v1/auth/login') && !url.includes('/api/v1/auth/status')) {
    sessionStorage.removeItem('slm_access_token');
    window.dispatchEvent(new Event('slm-auth-expired'));
  }
  return response;
}
