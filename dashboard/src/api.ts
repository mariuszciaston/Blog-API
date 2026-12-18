export function hasStatus(error: unknown, status: number) {
  return error instanceof Response && error.status === status;
}

export async function remove(
  path: string,
  token: string,
  expectedCount?: number,
) {
  const response = await send(path, token, {
    headers:
      expectedCount === undefined
        ? undefined
        : { "Expected-Comment-Count": String(expectedCount) },
    method: "DELETE",
  });
  if (response.status !== 204) throw response;
}

export async function request<T>(
  path: string,
  token?: string,
  options?: RequestInit,
) {
  const response = await send(path, token, options);
  const { data } = (await response.json()) as { data: T };
  return data;
}

async function send(path: string, token?: string, options?: RequestInit) {
  const headers = new Headers(options?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options?.body) headers.set("Content-Type", "application/json");
  const response = await fetch("/api" + path, { ...options, headers });
  if (!response.ok) throw response;
  return response;
}
