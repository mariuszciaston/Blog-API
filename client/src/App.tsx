import type { LoaderFunctionArgs } from "react-router-dom";

import { SquareText } from "lucide-react";
import { type SubmitEvent, use, useState } from "react";
import {
  createBrowserRouter,
  isRouteErrorResponse,
  RouterProvider,
  useLoaderData,
  useRouteError,
} from "react-router-dom";

import ArticleText, { Byline } from "./ArticleText";
import Discussion, { type Comment, CommentCount } from "./Discussion";
import Footer from "./Footer";
import { read } from "./read";
import { SessionContext, useSession } from "./session";

interface Article extends Post {
  content: string;
}

interface FeedPost extends Post {
  commentCount: number;
  excerpt: string;
}

interface Post {
  authorName: string;
  id: number;
  publishedAt: string;
  title: string;
}

function ArticlePage() {
  const { comments, post } = useLoaderData<typeof loadArticle>();
  return (
    <>
      <article>
        <title>{post.title + " | Blog"}</title>
        <BackLink />
        <ArticleText post={post} />
      </article>
      {comments ? (
        <Discussion initialComments={comments} key={post.id} postId={post.id} />
      ) : (
        <p className="mt-12 border-t border-stone-300 pt-8" role="alert">
          Couldn’t load the discussion. <a href={window.location.href}>Retry</a>
        </p>
      )}
    </>
  );
}

function BackLink() {
  return (
    <a className="mb-6 inline-block text-sm" href="/">
      All posts
    </a>
  );
}

function Feed() {
  const posts = useLoaderData<typeof loadPosts>();
  return (
    <>
      <title>Latest posts | Blog</title>
      <h1>Latest posts</h1>
      {posts.length === 0 && <p>No posts yet</p>}
      {posts.map((post) => (
        <article
          className="relative border-t border-stone-200 py-6"
          key={post.id}
        >
          <h2 className="mb-1 text-lg font-bold">
            <a href={`/posts/${post.id}`}>{post.title}</a>
          </h2>
          <Byline post={post} />
          <p className="my-2 line-clamp-3 text-ellipsis">{post.excerpt}</p>
          <p className="text-sm text-stone-600">
            <CommentCount count={post.commentCount} />
          </p>
        </article>
      ))}
    </>
  );
}

async function loadArticle({ params }: LoaderFunctionArgs) {
  const id = params.postId;
  if (!id || !/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    throw new Response(null, { status: 404 });
  }
  const path = `/api/posts/${id}`;
  const [post, comments] = await Promise.all([
    read<Article>(path),
    read<Comment[]>(path + "/comments").catch((error: unknown) => {
      if (error instanceof Response && error.status === 404) throw error;
      return null;
    }),
  ]);
  return { comments, post };
}

function loadPosts() {
  return read<FeedPost[]>("/api/posts");
}

function ReadError() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  const message = missing ? "Post not found" : "Couldn’t load posts";
  return (
    <>
      <BackLink />
      <title>{message + " | Blog"}</title>
      <h1>{message}</h1>
      {!missing && <a href={window.location.href}>Try again</a>}
    </>
  );
}

const router = createBrowserRouter([
  {
    children: [
      { Component: Feed, loader: loadPosts, path: "/" },
      { Component: ArticlePage, loader: loadArticle, path: "/posts/:postId" },
    ],
    ErrorBoundary: ReadError,
    hydrateFallbackElement: <p role="status">Loading…</p>,
  },
]);

export default function App() {
  const session = useSession();
  return (
    <SessionContext value={session}>
      <div className="mx-auto w-full max-w-2xl px-5">
        <header className="flex items-center gap-3 py-6">
          <a
            className="flex shrink-0 items-center gap-2 text-2xl font-bold"
            href="/"
          >
            <SquareText aria-hidden className="-mt-1" size={28} /> Blog
          </a>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 wrap-anywhere">
            <Account />
          </div>
        </header>
        <main className="-mx-5 bg-white px-5 py-6 wrap-anywhere">
          <RouterProvider router={router} />
        </main>
      </div>
      <Footer />
    </SessionContext>
  );
}

const signInButtonClass =
  "cursor-pointer border px-4 py-2 enabled:hover:bg-gray-100";

function Account() {
  const { dialog, session, showLogin, signIn, signOut } = use(SessionContext)!;
  const [error, setError] = useState("");
  const [pending, setPending] = useState<AbortController | null>(null);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    const controller = new AbortController();
    setPending(controller);
    try {
      await signIn(new FormData(event.currentTarget), controller.signal);
    } catch (reason) {
      if (controller.signal.aborted) return;
      const status = reason instanceof Response && reason.status;
      setError(
        status === 401
          ? "Incorrect email or password."
          : status === 429
            ? "Too many attempts. Please wait before trying again."
            : "Couldn’t sign in. Please try again.",
      );
    } finally {
      setPending(null);
    }
  }

  if (session === "checking")
    return <span role="status">Checking sign-in…</span>;
  if (session && session !== "expired") {
    return (
      <>
        {session.name}{" "}
        <button
          className="min-h-10 cursor-pointer border px-3 enabled:hover:bg-gray-100"
          onClick={signOut}
        >
          Sign out
        </button>
      </>
    );
  }
  return (
    <>
      <button className={signInButtonClass} onClick={showLogin}>
        Author sign in
      </button>
      {session === "expired" && (
        <button className="cursor-pointer py-2 underline" onClick={signOut}>
          Continue as guest
        </button>
      )}
      <dialog
        aria-labelledby="login-title"
        className="m-auto w-96 p-6 backdrop:bg-black/40"
        onClose={() => {
          pending?.abort();
          setError("");
          dialog.current?.querySelector("form")?.reset();
        }}
        ref={dialog}
      >
        <form className="space-y-4 text-left text-base" onSubmit={submit}>
          <h2 className="text-lg font-bold" id="login-title">
            Author sign in
          </h2>
          <label className="block">
            Email
            <input
              autoComplete="username"
              className="mt-1 block w-full border border-stone-500 p-2"
              name="email"
              required
              type="email"
            />
          </label>
          <label className="block">
            Password
            <input
              autoComplete="current-password"
              className="mt-1 block w-full border border-stone-500 p-2"
              name="password"
              required
              type="password"
            />
          </label>
          {error && (
            <p className="text-red-800" role="alert">
              {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-4 pt-4">
            <button
              className={signInButtonClass}
              disabled={!!pending}
              type="submit"
            >
              {pending ? "Signing in…" : "Sign in"}
            </button>
            <button
              className={signInButtonClass}
              onClick={() => dialog.current?.close()}
              type="button"
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
