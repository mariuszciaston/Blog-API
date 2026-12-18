import { BookOpen } from "lucide-react";
import { type SubmitEvent, useEffect, useState } from "react";

import { hasStatus, request } from "./api";
import Posts from "./Posts";

const key = "folio.dashboard.token";
const expired = "Session expired. Sign in again.";

interface Author {
  expiresAt: number;
  name: string;
  token: string;
}

export default function App() {
  const [author, setAuthor] = useState<Author | null>(null);
  const [checking, setChecking] = useState(() => !!localStorage.getItem(key));
  const [message, setMessage] = useState("");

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

  return (
    <>
      <header>
        <strong>
          <BookOpen aria-hidden="true" />
          Folio
        </strong>
        {author && (
          <>
            <span>{author.name}</span>
            <button onClick={() => signOut(author.token)}>Sign out</button>
          </>
        )}
      </header>
      <main>
        {checking ? (
          <p role="status">Checking your session…</p>
        ) : author ? (
          <Posts
            onExpired={() => {
              if (localStorage.getItem(key) === author.token)
                signOut(author.token, expired);
            }}
            token={author.token}
          />
        ) : (
          <Login message={message} onLogin={setAuthor} />
        )}
      </main>
    </>
  );
}

async function identify(token: string, signal?: AbortSignal) {
  const { name } = await request<{ name: string }>("/auth/me", token, {
    signal,
  });
  // Only schedule local expiry after the API has verified this JWT.
  const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  const { exp } = JSON.parse(atob(payload)) as { exp: number };
  return { expiresAt: exp * 1000, name, token };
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
      localStorage.setItem(key, token);
      onLogin(author);
    } catch (cause) {
      setError(
        hasStatus(cause, 401)
          ? "Incorrect email or password."
          : "Couldn’t sign in. Please try again.",
      );
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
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
