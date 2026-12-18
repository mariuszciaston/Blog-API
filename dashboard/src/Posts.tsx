import { useEffect, useEffectEvent, useState } from "react";

import { hasStatus, request } from "./api";

interface Post {
  commentCount: number;
  id: number;
  published: boolean;
  title: string;
  updatedAt: string;
  version: number;
}

const filters = ["All posts", "Drafts", "Published"] as const;
const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default function Posts({
  onExpired,
  token,
}: {
  onExpired: () => void;
  token: string;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("All posts");
  const [posts, setPosts] = useState<null | Post[]>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<null | number>(null);
  const [revision, setRevision] = useState(0);
  const expired = useEffectEvent(onExpired);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    request<Post[]>("/me/posts", token, { signal }).then(
      (result) => {
        if (!signal.aborted) setPosts(result);
      },
      (cause: unknown) => {
        if (signal.aborted) return;
        if (hasStatus(cause, 401)) expired();
        else setError("Couldn’t load your posts.");
      },
    );
    return () => controller.abort();
  }, [token, revision]);

  function reload() {
    setPosts(null);
    setError("");
    setRevision((current) => current + 1);
  }

  async function changeVisibility(post: Post) {
    const action = post.published ? "Unpublish" : "Publish";
    const consequence = post.published
      ? "Readers will no longer see the post or its discussion."
      : "Anyone can read the post and join the discussion.";
    if (!window.confirm(`${action} “${post.title}”?\n\n${consequence}`)) return;
    setSaving(post.id);
    try {
      await request(`/posts/${post.id}/publish`, token, {
        body: JSON.stringify({
          published: !post.published,
          version: post.version,
        }),
        method: "PATCH",
      });
      reload();
    } catch (cause) {
      if (hasStatus(cause, 401)) onExpired();
      else
        setError(
          hasStatus(cause, 409)
            ? "This post changed elsewhere. Reload to review the latest version."
            : "Couldn’t change visibility. Reload to check the current status.",
        );
    } finally {
      setSaving(null);
    }
  }

  const visible = posts?.filter(
    (post) =>
      filter === "All posts" || post.published === (filter === "Published"),
  );
  return (
    <>
      <h1>My posts</h1>
      <div aria-label="Filter posts" role="group">
        {filters.map((label) => (
          <button
            aria-pressed={filter === label}
            key={label}
            onClick={() => setFilter(label)}
          >
            {label}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert">
          {error} <button onClick={reload}>Reload</button>
        </p>
      ) : !visible ? (
        <p role="status">Loading posts…</p>
      ) : !visible.length ? (
        <p role="status">
          {posts?.length ? "No posts match this filter." : "No posts yet."}
        </p>
      ) : (
        visible.map((post) => (
          <article key={post.id}>
            <div>
              <span data-published={post.published}>
                {post.published ? "Published" : "Draft"}
              </span>
              <h2>{post.title}</h2>
              <footer>
                Updated{" "}
                <time dateTime={post.updatedAt}>
                  {date.format(new Date(post.updatedAt))}
                </time>{" "}
                ·{" "}
                <span>
                  {post.commentCount}{" "}
                  {post.commentCount === 1 ? "comment" : "comments"}
                </span>
              </footer>
            </div>
            <button
              disabled={saving !== null}
              onClick={() => changeVisibility(post)}
            >
              {saving === post.id
                ? "Saving…"
                : post.published
                  ? "Unpublish"
                  : "Publish"}
            </button>
          </article>
        ))
      )}
    </>
  );
}
