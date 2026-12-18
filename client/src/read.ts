export async function read<T>(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw response;
  const { data } = (await response.json()) as { data: T };
  return data;
}
