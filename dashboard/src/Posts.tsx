import { useEffect, useEffectEvent, useState } from "react";

import type { Comment } from "../../client/src/Discussion";
import type { SavedPost } from "./Editor";

import { hasStatus, remove, request } from "./api";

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
  isCurrent,
  onEdit,
  onExpired,
  token,
}: {
  isCurrent: () => boolean;
  onEdit: (post?: SavedPost) => void;
  onExpired: () => void;
  token: string;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("All posts");
  const [posts, setPosts] = useState<null | Post[]>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<null | {
    action: "comments" | "deleteComment" | "deletePost" | "edit" | "visibility";
    id: number;
  }>(null);
  const [discussion, setDiscussion] = useState<null | {
    comments: Comment[];
    id: number;
  }>(null);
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
    setDiscussion(null);
    setPosts(null);
    setError("");
    setRevision((current) => current + 1);
  }

  async function showComments(id: number) {
    setPending({ action: "comments", id });
    try {
      const comments = await request<Comment[]>(
        `/me/posts/${id}/comments`,
        token,
      );
      setDiscussion({ comments, id });
      setPosts(
        (current) =>
          current?.map((post) =>
            post.id === id ? { ...post, commentCount: comments.length } : post,
          ) ?? null,
      );
    } catch (cause) {
      moderationError(cause, "Couldn’t load this discussion.");
    } finally {
      setPending(null);
    }
  }

  function moderationError(cause: unknown, fallback: string) {
    if (hasStatus(cause, 401)) onExpired();
    else if (hasStatus(cause, 403))
      setError("You no longer have permission for this action.");
    else if (hasStatus(cause, 404))
      setError("This post or comment is no longer available.");
    else setError(fallback);
  }

  async function deleteComment(postId: number, commentId: number) {
    if (!window.confirm("Permanently delete this comment?")) return;
    if (!isCurrent()) return;
    setPending({ action: "deleteComment", id: postId });
    try {
      await remove(`/posts/${postId}/comments/${commentId}`, token);
      await showComments(postId);
    } catch (cause) {
      moderationError(cause, "Couldn’t confirm comment deletion.");
      setPending(null);
    }
  }

  async function deletePost(id: number) {
    setPending({ action: "deletePost", id });
    try {
      const latest = await request<Post[]>("/me/posts", token);
      if (!isCurrent()) return;
      const post = latest.find((item) => item.id === id);
      if (!post) return setError("This post is no longer available.");
      if (
        !window.confirm(
          `Permanently delete “${post.title}” and ${commentCount(post.commentCount)}?\n\nThis cannot be undone.`,
        )
      )
        return;
      if (!isCurrent()) return;
      await remove(`/posts/${id}`, token, post.commentCount);
      reload();
    } catch (cause) {
      if (hasStatus(cause, 409))
        setError(
          "The comment count changed. Reload to review the discussion before deleting.",
        );
      else moderationError(cause, "Couldn’t confirm post deletion.");
    } finally {
      setPending(null);
    }
  }

  async function openPost(id: number) {
    setPending({ action: "edit", id });
    try {
      onEdit(await request<SavedPost>(`/me/posts/${id}`, token));
    } catch (cause) {
      if (hasStatus(cause, 401)) onExpired();
      else setError("Couldn’t open this post.");
    } finally {
      setPending(null);
    }
  }

  async function changeVisibility(post: Post) {
    const action = post.published ? "Unpublish" : "Publish";
    const consequence = post.published
      ? "Readers will no longer see the post or its discussion."
      : "Anyone can read the post and join the discussion.";
    if (!window.confirm(`${action} “${post.title}”?\n\n${consequence}`)) return;
    setPending({ action: "visibility", id: post.id });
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
      setPending(null);
    }
  }

  const visible = posts?.filter(
    (post) =>
      filter === "All posts" || post.published === (filter === "Published"),
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>My posts</h1>
        <button disabled={pending !== null} onClick={() => onEdit()}>
          New post
        </button>
      </div>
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
                <button
                  aria-expanded={discussion?.id === post.id}
                  className="border-0 px-1 underline"
                  disabled={pending !== null}
                  onClick={() =>
                    discussion?.id === post.id
                      ? setDiscussion(null)
                      : showComments(post.id)
                  }
                >
                  {commentCount(post.commentCount)}
                  {pending?.id === post.id &&
                    pending.action === "comments" &&
                    " · Loading…"}
                </button>
              </footer>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                aria-label={`Edit ${post.title}`}
                disabled={pending !== null}
                onClick={() => openPost(post.id)}
              >
                {pending?.id === post.id && pending.action === "edit"
                  ? "Opening…"
                  : "Edit"}
              </button>
              <button
                disabled={pending !== null}
                onClick={() => changeVisibility(post)}
              >
                {pending?.id === post.id && pending.action === "visibility"
                  ? "Saving…"
                  : post.published
                    ? "Unpublish"
                    : "Publish"}
              </button>
              <button
                className="border-red-800 text-red-800 hover:bg-red-50"
                disabled={pending !== null}
                onClick={() => deletePost(post.id)}
              >
                {pending?.id === post.id && pending.action === "deletePost"
                  ? "Please wait…"
                  : "Delete post"}
              </button>
            </div>
            {discussion?.id === post.id && (
              <section aria-label="Discussion" className="col-span-full">
                {!discussion.comments.length && (
                  <p role="status">No comments yet.</p>
                )}
                {pending?.action === "deleteComment" && (
                  <p role="status">Deleting comment…</p>
                )}
                <ol className="divide-y divide-stone-200">
                  {discussion.comments.map(
                    ({ authorName, badge, content, createdAt, id }) => (
                      <li className="py-4" key={id}>
                        <strong>{authorName}</strong> · {badge ?? "Guest"} ·{" "}
                        <time dateTime={createdAt}>
                          {date.format(new Date(createdAt))}
                        </time>
                        <p className="my-2 whitespace-pre-wrap">{content}</p>
                        <button
                          disabled={pending !== null}
                          onClick={() => deleteComment(post.id, id)}
                        >
                          Delete comment
                        </button>
                      </li>
                    ),
                  )}
                </ol>
              </section>
            )}
          </article>
        ))
      )}
    </>
  );
}

function commentCount(count: number) {
  return `${count} ${count === 1 ? "comment" : "comments"}`;
}
