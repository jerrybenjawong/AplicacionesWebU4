// En producción, VITE_API_URL puede sobrescribir el origen de Railway.
const BASE_URL = new URL(
  `${(import.meta.env.VITE_API_URL || 'https://jerrytest-production.up.railway.app/api').replace(/\/+$/, '')}/`,
  window.location.origin
).toString();

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function buildUrl(endpoint, params = {}) {
  const normalizedPath = endpoint.replace(/^\/+/, '');
  const url = new URL(normalizedPath, BASE_URL);

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });

  return url.toString();
}

async function extractErrorDetails(response) {
  const fallbackMessage = response.statusText || `Error HTTP ${response.status}`;

  try {
    const rawText = await response.text();
    if (!rawText) {
      return { message: fallbackMessage, payload: null };
    }

    try {
      const payload = JSON.parse(rawText);
      const message = payload?.message || payload?.error || fallbackMessage;
      return { message, payload };
    } catch {
      return { message: rawText.slice(0, 180), payload: rawText };
    }
  } catch {
    return { message: fallbackMessage, payload: null };
  }
}

async function request(endpoint, { signal, params, headers = {}, ...options } = {}) {
  const url = buildUrl(endpoint, params);
  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (options.body && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal,
      headers: requestHeaders,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }

    throw new ApiError(
      'No se pudo establecer comunicación con el servidor. Verifica tu conexión o el estado de la red.',
      {
        status: 0,
        code: 'NETWORK_ERROR',
        details: err?.message || null,
      }
    );
  }

  if (!response.ok) {
    const { message, payload } = await extractErrorDetails(response);
    throw new ApiError(message, {
      status: response.status,
      code: `HTTP_${response.status}`,
      details: payload,
    });
  }

  if (response.status === 204) {
    return null;
  }

  try {
    return await response.json();
  } catch (err) {
    throw new ApiError('La respuesta recibida no contiene un JSON válido.', {
      status: response.status,
      code: 'INVALID_JSON',
      details: err?.message || null,
    });
  }
}

export const apiClient = {
  get(endpoint, options = {}) {
    return request(endpoint, { ...options, method: 'GET' });
  },
};
