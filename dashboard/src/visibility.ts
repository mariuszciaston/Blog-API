import type { SavedPost } from "./Editor";

import { request } from "./api";

export function confirmVisibility(title: string, published: boolean) {
  const action = published ? "Publish" : "Unpublish";
  const consequence = published
    ? "Anyone can read the post and join the discussion."
    : "Readers will no longer see the post or its discussion.";
  return window.confirm(`${action} “${title}”?\n\n${consequence}`);
}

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
