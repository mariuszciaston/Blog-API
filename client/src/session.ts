import { createContext, useEffect, useRef, useState } from "react";

import { read } from "./read";

interface Author {
  id: number;
  name: string;
  token: string;
}

const key = "folio.token";

export function useSession() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState<
    "checking" | "expired" | Author | null
  >(() => (localStorage.getItem(key) ? "checking" : null));

  useEffect(() => {
    const token = localStorage.getItem(key);
    let active = true;
    function onStorage(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return;
      active = false;
      setSession((current) => (current ? "expired" : null));
    }
    window.addEventListener("storage", onStorage);
    if (token)
      identify(token).then(
        (author) => {
          if (active) setSession(author);
        },
        (error: unknown) => {
          if (!active) return;
          if (error instanceof Response && error.status === 401)
            localStorage.removeItem(key);
          setSession("expired");
        },
      );
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  async function signIn(fields: FormData, signal: AbortSignal) {
    const { token } = await read<{ token: string }>("/api/auth/login", {
      body: JSON.stringify(Object.fromEntries(fields)),
      headers: { "Content-Type": "application/json" },
      method: "POST",
      signal,
    });
    const author = await identify(token, signal);
    if (!dialog.current?.open || signal.aborted) return;
    localStorage.setItem(key, token);
    setSession(author);
    dialog.current?.close();
  }

  function signOut() {
    localStorage.removeItem(key);
    setSession(null);
  }

  async function request(path: string, options: RequestInit) {
    if (typeof session === "string") return null;
    if (!session) return fetch(path, options);
    const headers = new Headers(options.headers);
    headers.set("Authorization", `Bearer ${session.token}`);
    const response = await fetch(path, { ...options, headers });
    if (response.status !== 401) return response;
    if (localStorage.getItem(key) === session.token)
      localStorage.removeItem(key);
    setSession((current) => (current === session ? "expired" : current));
    return null;
  }

  return {
    dialog,
    request,
    session,
    showLogin: () => dialog.current?.showModal(),
    signIn,
    signOut,
  };
}

async function identify(token: string, signal?: AbortSignal) {
  const { id, name } = await read<{ id: number; name: string }>(
    "/api/auth/me",
    {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    },
  );
  return { id, name, token };
}

export const SessionContext = createContext<null | ReturnType<
  typeof useSession
>>(null);
