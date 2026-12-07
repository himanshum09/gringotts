export interface ApiErrorPayload {
  statusCode?: number;
  message?: string | string[];
  error?: string;
  details?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

function extractErrorMessage(payload: ApiErrorPayload | null, fallback: string): string {
  if (!payload?.message) {
    return fallback;
  }
  if (Array.isArray(payload.message)) {
    return payload.message.join(', ');
  }
  return payload.message;
}

export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, headers: inputHeaders, ...rest } = options;
  const headers = new Headers(inputHeaders);

  let serializedBody: BodyInit | undefined;
  if (body !== undefined) {
    if (body instanceof FormData || typeof body === 'string' || body instanceof Blob) {
      serializedBody = body;
    } else {
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      serializedBody = JSON.stringify(body);
    }
  }

  const response = await fetch(path, {
    ...rest,
    headers,
    body: serializedBody,
    credentials: 'include',
  });

  if (!response.ok) {
    let payload: ApiErrorPayload | null = null;
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      payload = null;
    }

    const fallback = response.statusText || `Request failed with status ${String(response.status)}`;
    const message = extractErrorMessage(payload, fallback);
    throw new ApiError(response.status, message, payload?.details ?? payload ?? undefined);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    return (await response.json()) as T;
  }

  return (await response.text()) as unknown as T;
}

export interface HealthResponse {
  status: string;
}

export function checkApiHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/health');
}
