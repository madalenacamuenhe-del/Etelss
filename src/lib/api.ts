let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'ESTUDA-SPA');
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await response.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { error: text || 'Resposta inválida do servidor.' };
  }

  if (!response.ok) {
    const errMsg =
      typeof data.error === 'string'
        ? data.error
        : `Erro ${response.status} ao comunicar com o servidor.`;
    const err = new Error(errMsg) as Error & { status?: number; payload?: Record<string, unknown> };
    err.status = response.status;
    err.payload = data;
    throw err;
  }

  return data as T;
}
