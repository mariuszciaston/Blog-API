export function hasStatus(error: unknown, status: number) {
  return error instanceof Response && error.status === status;
}

export async function request<T>(
  path: string,
  token?: string,
  options?: RequestInit,
) {
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options?.body) headers.set("Content-Type", "application/json");
  const response = await fetch("/api" + path, { ...options, headers });
  if (!response.ok) throw response;
  const { data } = (await response.json()) as { data: T };
  return data;
}
