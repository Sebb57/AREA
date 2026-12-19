const apiUrl = import.meta.env.VITE_API_URL;

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
  signal?: AbortSignal;
};

export class ApiError extends Error {
  code?: string;
  nodeId?: string;

  constructor(message: string, code?: string, nodeId?: string) {
    super(message);
    this.code = code;
    this.nodeId = nodeId;
  }
}

export async function request<T>(
  path: string,
  { method = "GET", body, signal }: RequestOptions = {},
): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, {
    credentials: "include",
    method,
    signal,
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const detail =
      error?.reason ?? error?.message ?? "Request failed. Please try again.";
    throw new ApiError(
      error?.path ? `${error.path} — ${detail}` : detail,
      error?.reason ?? error?.code,
      error?.nodeId,
    );
  }
  return response.json() as Promise<T>;
}
