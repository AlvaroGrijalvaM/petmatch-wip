import { env } from "@/config/env";
import { supabase } from "@/lib/supabaseClient";

export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** Permite omitir el token Bearer en endpoints públicos si se desea explícitamente. */
  skipAuth?: boolean;
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${env.API_URL}${cleanPath}`;
}

async function parseResponseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return response.json().catch(() => null);
  }
  const text = await response.text().catch(() => "");
  return text || null;
}

async function request<TResponse>(path: string, options: ApiRequestOptions = {}): Promise<TResponse> {
  const { body, headers: customHeaders, skipAuth = false, ...rest } = options;
  const headers = new Headers(customHeaders);

  if (!skipAuth && !headers.has("Authorization")) {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  let preparedBody: BodyInit | undefined;
  if (body instanceof FormData) {
    preparedBody = body;
  } else if (body !== undefined && body !== null) {
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    preparedBody = typeof body === "string" ? body : JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      ...rest,
      headers,
      body: preparedBody,
    });
  } catch (err) {
    throw new ApiError(
      "No se pudo conectar con el servidor. Verifica tu conexión e inténtalo de nuevo.",
      0,
      err
    );
  }

  const parsedBody = await parseResponseBody(response);

  if (!response.ok) {
    const payload = (parsedBody && typeof parsedBody === "object" ? parsedBody : null) as {
      error?: string;
      message?: string;
    } | null;

    const message =
      payload?.error ||
      payload?.message ||
      "Ocurrió un error al procesar la solicitud. Intenta de nuevo.";

    throw new ApiError(message, response.status, parsedBody);
  }

  return parsedBody as TResponse;
}

export const apiClient = {
  request,
  get<TResponse>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) {
    return request<TResponse>(path, { ...options, method: "GET" });
  },
  post<TResponse>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) {
    return request<TResponse>(path, { ...options, method: "POST", body });
  },
  put<TResponse>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) {
    return request<TResponse>(path, { ...options, method: "PUT", body });
  },
  patch<TResponse>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">) {
    return request<TResponse>(path, { ...options, method: "PATCH", body });
  },
  delete<TResponse>(path: string, options?: Omit<ApiRequestOptions, "method">) {
    return request<TResponse>(path, { ...options, method: "DELETE" });
  },
};
