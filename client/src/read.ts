export async function read<T>(path: string, options?: RequestInit) {
  const response = await fetch(path, options);
  if (!response.ok) throw response;
  const { data } = (await response.json()) as { data: T };
  return data;
}
