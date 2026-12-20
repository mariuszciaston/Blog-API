import { SquareText } from "lucide-react";
import { type SubmitEvent, useEffect, useState } from "react";

import { hasStatus, request } from "./api";
import Editor, { type Editing, type SavedPost } from "./Editor";
import Footer from "./Footer";
import Posts from "./Posts";

const key = "blog.dashboard.token";
const expired = "Session expired. Sign in again.";

interface Author {
  expiresAt: number;
  id: number;
  name: string;
  token: string;
}

export default function App() {
  const [author, setAuthor] = useState<Author | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [checking, setChecking] = useState(() => !!localStorage.getItem(key));
  const [message, setMessage] = useState("");

  const dirty =
    !!editing &&
    (editing.title !== (editing.saved?.title ?? "") ||
      editing.content !== (editing.saved?.content ?? ""));

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function discard() {
    if (dirty && !window.confirm("Discard your unsaved changes?")) return false;
    setEditing(null);
    return true;
  }

  function signOut(token: string, reason = "") {
    if (localStorage.getItem(key) === token) localStorage.removeItem(key);
    setAuthor(null);
    setMessage(reason);
    setChecking(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem(key);
    if (token)
      identify(token, controller.signal).then(
        (current) => {
          if (!controller.signal.aborted) {
            setAuthor(current);
            setChecking(false);
          }
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          if (hasStatus(error, 401)) signOut(token, expired);
          else {
            setChecking(false);
            setMessage(
              "Couldn’t restore your session. Reload or sign in again.",
            );
          }
        },
      );
    function changed(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return;
      controller.abort();
      setAuthor(null);
      setChecking(false);
      setMessage("Session changed in another tab. Reload or sign in again.");
    }
    window.addEventListener("storage", changed);
    return () => {
      controller.abort();
      window.removeEventListener("storage", changed);
    };
  }, []);

  useEffect(() => {
    if (!author) return;
    const { expiresAt, token } = author;
    let timer: number;
    function checkExpiry() {
      clearTimeout(timer);
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) signOut(token, expired);
      else
        timer = window.setTimeout(
          checkExpiry,
          Math.min(remaining, 2_147_483_647),
        );
    }
    checkExpiry();
    window.addEventListener("focus", checkExpiry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", checkExpiry);
    };
  }, [author]);

  function edit(saved?: SavedPost) {
    if (author && localStorage.getItem(key) === author.token)
      setEditing({
        authorId: author.id,
        content: saved?.content ?? "",
        saved,
        title: saved?.title ?? "",
      });
  }

  function onExpired() {
    if (author && localStorage.getItem(key) === author.token)
      signOut(author.token, expired);
  }

  return (
    <>
      <header>
        <a href="/">
          <SquareText aria-hidden className="-mt-1" size={28} />
          Blog Dashboard
        </a>
        {author && (
          <>
            <span>{author.name}</span>
            <button
              onClick={() => {
                if (discard()) signOut(author.token);
              }}
            >
              Sign out
            </button>
          </>
        )}
      </header>
      <main>
        {checking ? (
          <p role="status">Checking your session…</p>
        ) : author ? (
          editing ? (
            <Editor
              author={author}
              editing={editing}
              onChange={(next) =>
                setEditing((current) => (current === editing ? next : current))
              }
              onClose={discard}
              onExpired={onExpired}
            />
          ) : (
            <Posts
              isCurrent={() =>
                localStorage.getItem(key) === author.token &&
                Date.now() < author.expiresAt
              }
              onEdit={edit}
              onExpired={onExpired}
              token={author.token}
            />
          )
        ) : (
          <Login
            message={
              dirty
                ? "Sign in as the same author to recover your unsaved changes."
                : message
            }
            onLogin={(current) => {
              if (editing && editing.authorId !== current.id && !discard())
                return;
              localStorage.setItem(key, current.token);
              setAuthor(current);
            }}
          />
        )}
      </main>
      <Footer />
    </>
  );
}

async function identify(token: string, signal?: AbortSignal) {
  const { id, name } = await request<{ id: number; name: string }>(
    "/auth/me",
    token,
    {
      signal,
    },
  );
  // Only schedule local expiry after the API has verified this JWT.
  const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  const { exp } = JSON.parse(atob(payload)) as { exp: number };
  return { expiresAt: exp * 1000, id, name, token };
}

function Login({
  message,
  onLogin,
}: {
  message: string;
  onLogin: (author: Author) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { token } = await request<{ token: string }>(
        "/auth/login",
        undefined,
        {
          body: JSON.stringify(
            Object.fromEntries(new FormData(event.currentTarget)),
          ),
          method: "POST",
        },
      );
      const author = await identify(token);
      onLogin(author);
    } catch (cause) {
      setError(
        hasStatus(cause, 401)
          ? "Incorrect email or password."
          : "Couldn’t sign in. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="max-w-md" onSubmit={submit}>
      <h1>Author dashboard</h1>
      <label>
        Email
        <input autoComplete="username" name="email" required type="email" />
      </label>
      <label>
        Password
        <input
          autoComplete="current-password"
          name="password"
          required
          type="password"
        />
      </label>
      {(error || message) && <p role="alert">{error || message}</p>}
      <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
