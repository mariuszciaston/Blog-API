import { type SubmitEvent, use, useState } from "react";

import { read } from "./read";
import { SessionContext } from "./session";

export interface Comment {
  authorId?: number;
  authorName: string;
  badge?: "Author" | "Post author";
  content: string;
  createdAt: string;
  id: number;
}

type Pending = "deleting" | "posting" | null;

const timestamp = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function CommentCount({ count }: { count: number }) {
  return (
    <>
      {count} {count === 1 ? "comment" : "comments"}
    </>
  );
}

export default function Discussion({
  initialComments,
  postId,
}: {
  initialComments: Comment[];
  postId: number;
}) {
  const [comments, setComments] = useState(initialComments);
  const path = `/api/posts/${postId}/comments`;

  const { request, session } = use(SessionContext)!;
  const author = typeof session === "object" ? session : null;
  const [pending, setPending] = useState<Pending>(null);
  const [notice, setNotice] = useState("");

  async function refresh(change: Comment | number) {
    try {
      setComments(await read<Comment[]>(path));
      return "";
    } catch {
      setComments(
        typeof change === "number"
          ? comments.filter((comment) => comment.id !== change)
          : [...comments, change],
      );
      return " Reload to see the latest discussion.";
    }
  }

  async function remove(id: number) {
    if (
      !author ||
      pending ||
      !window.confirm("Permanently delete your comment?")
    )
      return;
    setPending("deleting");
    setNotice("Deleting comment…");
    try {
      const response = await request(path + "/" + id, {
        method: "DELETE",
      });
      if (!response) {
        setNotice("Sign in again to delete your comment.");
        return;
      }
      if (!response.ok) {
        setNotice(
          "Couldn’t delete this comment. It may no longer be available.",
        );
        return;
      }
      setNotice("Comment deleted." + (await refresh(id)));
    } catch {
      setNotice("Couldn’t confirm deletion. Check your connection.");
    } finally {
      setPending(null);
    }
  }

  return (
    <section
      aria-labelledby="discussion"
      className="mt-12 border-t border-stone-300 pt-8"
    >
      <h2 className="mb-5 font-serif text-3xl font-semibold" id="discussion">
        <CommentCount count={comments.length} />
      </h2>
      {comments.length === 0 && <p>No comments yet.</p>}
      <ol className="divide-y divide-stone-200">
        {comments.map(
          ({ authorId, authorName, badge, content, createdAt, id }) => (
            <li className="py-5" key={id}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <strong>{authorName}</strong>
                <span className="text-sm font-medium text-orange-800">
                  {badge ?? "Guest"}
                </span>
                <time className="text-sm text-stone-600" dateTime={createdAt}>
                  {timestamp.format(new Date(createdAt))}
                </time>
                {author && author.id === authorId && (
                  <button
                    className="cursor-pointer py-2 text-sm text-orange-800 underline"
                    disabled={!!pending}
                    onClick={() => remove(id)}
                    type="button"
                  >
                    Delete
                  </button>
                )}
              </div>
              <p className="mt-2 whitespace-pre-wrap text-stone-800">
                {content}
              </p>
            </li>
          ),
        )}
      </ol>
      <p role="status">{notice}</p>
      <CommentForm
        path={path}
        pending={pending}
        refresh={refresh}
        setPending={setPending}
      />
    </section>
  );
}

function CommentForm({
  path,
  pending,
  refresh,
  setPending,
}: {
  path: string;
  pending: Pending;
  refresh: (saved: Comment) => Promise<string>;
  setPending: (pending: Pending) => void;
}) {
  const { request, session, showLogin } = use(SessionContext)!;
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || typeof session === "string") return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const authorName = session ? "" : String(fields.get("authorName")).trim();
    const content = String(fields.get("content"));
    setStatus("");
    if (!content.trim() || Array.from(content).length > 2000) {
      setError(
        "Enter a comment of up to 2,000 characters, including at least one non-space character.",
      );
      return;
    }
    if (Array.from(authorName).length > 50) {
      setError("Use 50 characters or fewer for your display name.");
      return;
    }

    setError("");
    setPending("posting");
    try {
      const response = await request(path, {
        body: JSON.stringify({ authorName: authorName || undefined, content }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      if (!response) return;
      if (!response.ok) {
        setError(submissionError(response.status));
        return;
      }
      const { data } = (await response.json()) as { data: Comment };
      form.reset();
      setStatus("Comment posted." + (await refresh(data)));
    } catch {
      setError(
        "Couldn’t confirm your submission. Check your connection before trying again.",
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <form
      className="mt-8 space-y-4 rounded-xl bg-stone-100 p-5 sm:p-7"
      onChange={() => {
        setStatus("");
        setError("");
      }}
      onInvalid={() => setStatus("")}
      onSubmit={submit}
    >
      <h3 className="font-serif text-2xl font-semibold">Leave a comment</h3>
      {session === null ? (
        <>
          <label className="block font-medium">
            Display name (optional)
            <input
              aria-describedby="name-help"
              className="mt-2 block w-full rounded-md border border-stone-500 bg-white p-3"
              name="authorName"
              readOnly={pending === "posting"}
            />
          </label>
          <p className="text-sm text-stone-600" id="name-help">
            Up to 50 characters. Leave blank to appear as Anonymous.
          </p>
        </>
      ) : session === "checking" ? (
        <p role="status">Checking sign-in…</p>
      ) : session === "expired" ? (
        <p role="alert">
          Couldn’t verify your session.{" "}
          <button
            className="cursor-pointer underline"
            onClick={showLogin}
            type="button"
          >
            Sign in again
          </button>{" "}
          to comment.
        </p>
      ) : (
        <p>
          Commenting as <strong>{session.name}</strong>
        </p>
      )}
      <label className="block font-medium">
        Comment (required)
        <textarea
          aria-describedby="comment-help"
          className="mt-2 block w-full rounded-md border border-stone-500 bg-white p-3"
          name="content"
          readOnly={pending === "posting"}
          required
          rows={5}
        />
      </label>
      <p className="text-sm text-stone-600" id="comment-help">
        Up to 2,000 characters.
        {session === null &&
          " As a guest, you can’t edit or delete your comment after posting."}
      </p>
      {typeof session !== "string" && (
        <button
          aria-disabled={!!pending}
          className="cursor-pointer rounded-md bg-orange-800 px-5 py-3 font-medium text-white hover:bg-orange-900 aria-disabled:opacity-60"
          type="submit"
        >
          {pending === "posting" ? "Posting…" : "Post comment"}
        </button>
      )}
      {error && (
        <p className="text-red-800" role="alert">
          {error}
        </p>
      )}
      <p role="status">{status}</p>
    </form>
  );
}

function submissionError(status: number) {
  switch (status) {
    case 400:
    case 413:
      return "Check your display name and comment for invalid characters or excessive length.";
    case 404:
      return "This article is no longer available. You can still copy your comment.";
    case 429:
      return "Too many comments. Please wait before trying again.";
    default:
      return "Couldn’t post your comment. Please try again later.";
  }
}
