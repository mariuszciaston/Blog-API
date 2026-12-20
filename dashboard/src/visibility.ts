import type { SavedPost } from "./Editor";

import { request } from "./api";

export function setPublished(
  { id, version }: Pick<SavedPost, "id" | "version">,
  published: boolean,
  token: string,
) {
  return request<SavedPost>(`/posts/${id}/publish`, token, {
    body: JSON.stringify({ published, version }),
    method: "PATCH",
  });
}
