import { type SubmitEvent, useState } from "react";

import ArticleText from "../../client/src/ArticleText";
import { hasStatus, request } from "./api";
import { setPublished } from "./visibility";
import VisibilityDialog from "./VisibilityDialog";

export interface Editing extends Fields {
  authorId: number;
  saved?: SavedPost;
}
export interface SavedPost extends Fields {
  id: number;
  published: boolean;
  publishedAt: null | string;
  version: number;
}
interface Fields {
  content: string;
  title: string;
}

export default function Editor({
  author,
  editing,
  onChange,
  onClose,
  onExpired,
}: {
  author: { name: string; token: string };
  editing: Editing;
  onChange: (value: Editing) => void;
  onClose: () => void;
  onExpired: () => void;
}) {
  const { content, saved, title } = editing;
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const changed = title !== saved?.title || content !== saved?.content;
  const titleError = validate(title, "title", 200);
  const bodyError = validate(content, "body", 100_000);

  async function reload() {
    if (
      !saved ||
      !window.confirm("Discard your changes and reload the latest version?")
    )
      return;
    setBusy(true);
    setError("");
    try {
      const latest = await request<SavedPost>(
        `/me/posts/${saved.id}`,
        author.token,
      );
      onChange({
        authorId: editing.authorId,
        content: latest.content,
        saved: latest,
        title: latest.title,
      });
      setConflict(false);
      setSubmitted(false);
      setMessage("Latest version loaded.");
    } catch (cause) {
      if (hasStatus(cause, 401)) onExpired();
      else setError("Couldn’t reload. Your changes are still here.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (conflict || busy) return;
    const action = event.nativeEvent.submitter?.id;
    const unpublish = action === "unpublish";
    if (!unpublish && (titleError || bodyError)) {
      setSubmitted(true);
      event.currentTarget
        .querySelector<HTMLElement>(titleError ? "#title" : "#body")
        ?.focus();
      return;
    }
    if (action === "publish" || unpublish) setConfirming(true);
    else void save("save");
  }

  async function save(action: "publish" | "save" | "unpublish") {
    const publish = action === "publish";
    const unpublish = action === "unpublish";
    setBusy(true);
    setError("");
    setMessage("");
    let post = saved;
    try {
      if (unpublish && post) {
        post = await setPublished(post, false, author.token);
      } else if (!post || !publish || changed) {
        post = await request<SavedPost>(
          saved ? `/posts/${saved.id}` : "/posts",
          author.token,
          {
            body: JSON.stringify({ content, title, version: saved?.version }),
            method: saved ? "PUT" : "POST",
          },
        );
      }
      if (publish) post = await setPublished(post, true, author.token);
      setSubmitted(false);
      onChange({ ...editing, saved: post });
      if (unpublish) {
        setMessage(
          changed
            ? "Post unpublished. Your edits are still unsaved."
            : "Post unpublished.",
        );
      } else
        setMessage(
          post.published
            ? "Changes saved and visible to readers."
            : "Draft saved.",
        );
    } catch (cause) {
      if (post !== saved) onChange({ ...editing, saved: post });
      if (hasStatus(cause, 401)) onExpired();
      else if (hasStatus(cause, 409)) setConflict(true);
      else if (hasStatus(cause, 404))
        setError("Post no longer available. Copy your changes before leaving.");
      else if (publish) setError("Couldn’t publish. Please try again.");
      else if (unpublish) setError("Couldn’t unpublish. Please try again.");
      else setError("Couldn’t save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function update(fields: Partial<Fields>) {
    setMessage("");
    onChange({ ...editing, ...fields });
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button disabled={busy} onClick={onClose}>
          My posts
        </button>
        <button disabled={busy} onClick={() => setPreview(!preview)}>
          {preview ? "Back to editing" : "Preview"}
        </button>
      </div>
      {preview ? (
        <div className="-mx-5">
          <article className="mx-auto max-w-3xl px-5 sm:px-8">
            <p className="my-7 text-sm text-stone-600" role="status">
              Private preview
            </p>
            <ArticleText
              post={{
                authorName: author.name,
                content,
                id: saved?.id,
                publishedAt: saved?.publishedAt ?? null,
                title,
              }}
            />
          </article>
        </div>
      ) : (
        <form className="mt-5" noValidate onSubmit={submit}>
          <h1>
            {saved?.published
              ? "Edit published post"
              : saved
                ? "Edit draft"
                : "New post"}
          </h1>
          <div className="grid gap-2">
            <label htmlFor="title">Title</label>
            <input
              aria-describedby="title-help"
              aria-invalid={submitted && !!titleError}
              disabled={busy}
              id="title"
              onChange={(e) => update({ title: e.target.value })}
              required
              value={title}
            />
            <small
              id="title-help"
              role={submitted && titleError ? "alert" : undefined}
            >
              {(submitted && titleError) || "Up to 200 characters"}
            </small>
          </div>
          <div className="grid gap-2">
            <label htmlFor="body">Body</label>
            <textarea
              aria-describedby="body-help"
              aria-invalid={submitted && !!bodyError}
              disabled={busy}
              id="body"
              onChange={(e) => update({ content: e.target.value })}
              required
              rows={12}
              value={content}
            />
            <small
              id="body-help"
              role={submitted && bodyError ? "alert" : undefined}
            >
              {(submitted && bodyError) || "Up to 100,000 characters"}
            </small>
          </div>
          {conflict && (
            <div role="alert">
              This post changed elsewhere. Copy your changes before reloading.{" "}
              <button disabled={busy} onClick={reload} type="button">
                Reload
              </button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <p className="empty:hidden" role="status">
            {message ||
              (saved?.published &&
                "Saving changes makes them public immediately.")}
          </p>
          <div className="grid auto-cols-fr grid-flow-col gap-3">
            <button disabled={busy || conflict}>
              {busy
                ? "Working…"
                : saved?.published
                  ? "Save changes"
                  : "Save draft"}
            </button>
            {saved && (
              <button
                disabled={busy || conflict}
                id={saved.published ? "unpublish" : "publish"}
              >
                {saved.published ? "Unpublish" : "Publish"}
              </button>
            )}
          </div>
        </form>
      )}
      {confirming && saved && (
        <VisibilityDialog
          changed={changed}
          onClose={(confirmed) => {
            setConfirming(false);
            if (confirmed) void save(saved.published ? "unpublish" : "publish");
          }}
          post={saved.published ? saved : { published: false, title }}
        />
      )}
    </>
  );
}

function validate(value: string, field: string, limit: number) {
  if (!value.trim()) return `Enter a ${field}.`;
  if (value.includes("\0")) return `Remove null characters from the ${field}.`;
  if (Array.from(value).length > limit)
    return `Shorten the ${field} to ${limit.toLocaleString("en")} characters or fewer.`;
}
