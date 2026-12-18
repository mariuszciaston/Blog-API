import type { LoaderFunctionArgs } from "react-router-dom";

import { ArrowLeft, ArrowUpRight, BookOpen, MessageCircle } from "lucide-react";
import { type SubmitEvent, use, useState } from "react";
import {
  createBrowserRouter,
  isRouteErrorResponse,
  RouterProvider,
  useLoaderData,
  useRouteError,
} from "react-router-dom";

import Discussion, { type Comment, CommentCount } from "./Discussion";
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

const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function ArticlePage() {
  const { comments, post } = useLoaderData<typeof loadArticle>();
  return (
    <>
      <article>
        <title>{post.title + " | Folio"}</title>
        <BackLink />
        <h1>{post.title}</h1>
        <Byline post={post} />
        <p className="mt-8 font-serif text-xl leading-relaxed whitespace-pre-wrap text-stone-800">
          {post.content}
        </p>
      </article>
      {comments ? (
        <Discussion initialComments={comments} key={post.id} postId={post.id} />
      ) : (
        <p className="mt-12 border-t border-stone-300 pt-8" role="alert">
          Couldn’t load the discussion.{" "}
          <a className="underline" href={window.location.href}>
            Retry
          </a>
        </p>
      )}
    </>
  );
}

function BackLink() {
  return (
    <a
      className="mb-7 inline-flex items-center gap-2 py-2 text-sm font-medium text-orange-800"
      href="/"
    >
      <ArrowLeft aria-hidden size={18} />
      All posts
    </a>
  );
}

function Byline({ post }: { post: Post }) {
  return (
    <p className="text-sm text-stone-600">
      By <strong>{post.authorName}</strong> ·{" "}
      <time dateTime={post.publishedAt}>
        {date.format(new Date(post.publishedAt))}
      </time>
    </p>
  );
}

function Feed() {
  const posts = useLoaderData<typeof loadPosts>();
  return (
    <>
      <title>Latest posts | Folio</title>
      <h1>Latest posts</h1>
      {posts.length === 0 && <p>No posts yet</p>}
      {posts.map((post) => (
        <article className="border-t border-stone-300 py-8" key={post.id}>
          <Byline post={post} />
          <h2 className="my-3 font-serif text-3xl font-semibold sm:text-4xl">
            <a
              className="flex items-start justify-between gap-4"
              href={`/posts/${post.id}`}
            >
              {post.title}
              <ArrowUpRight
                aria-hidden
                className="mt-1 shrink-0 text-orange-800"
              />
            </a>
          </h2>
          <p className="text-lg leading-relaxed text-stone-700">
            {post.excerpt}
          </p>
          <p className="mt-5 flex items-center gap-2 text-sm text-stone-600">
            <MessageCircle aria-hidden size={16} />{" "}
            <CommentCount count={post.commentCount} />
          </p>
        </article>
      ))}
    </>
  );
}

function ReadError() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  const message = missing ? "Post not found" : "Couldn’t load posts";
  return (
    <>
      <BackLink />
      <title>{message + " | Folio"}</title>
      <h1>{message}</h1>
      {!missing && (
        <a className="underline" href={window.location.href}>
          Try again
        </a>
      )}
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
      <div className="mx-auto max-w-3xl px-5 sm:px-8">
        <header className="flex items-center gap-2 border-b border-stone-300 py-6 font-serif text-3xl font-bold">
          <BookOpen aria-hidden className="text-orange-800" /> Folio
          <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 font-sans text-sm font-medium wrap-anywhere text-orange-800">
            <Account />
          </div>
        </header>
        <main className="py-10 wrap-anywhere sm:py-14">
          <RouterProvider router={router} />
        </main>
      </div>
    </SessionContext>
  );
}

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
        <button className="cursor-pointer py-2 underline" onClick={signOut}>
          Sign out
        </button>
      </>
    );
  }
  return (
    <>
      <button className="cursor-pointer py-2 underline" onClick={showLogin}>
        Author sign in
      </button>
      {session === "expired" && (
        <button className="cursor-pointer py-2 underline" onClick={signOut}>
          Continue as guest
        </button>
      )}
      <dialog
        aria-labelledby="login-title"
        className="m-auto w-96 rounded-xl p-6 text-emerald-950 backdrop:bg-black/40"
        onClose={() => {
          pending?.abort();
          setError("");
          dialog.current?.querySelector("form")?.reset();
        }}
        ref={dialog}
      >
        <form className="space-y-4 text-left text-base" onSubmit={submit}>
          <h2 className="font-serif text-2xl font-semibold" id="login-title">
            Author sign in
          </h2>
          <label className="block">
            Email
            <input
              autoComplete="username"
              className="mt-1 block w-full rounded-md border p-2"
              name="email"
              required
              type="email"
            />
          </label>
          <label className="block">
            Password
            <input
              autoComplete="current-password"
              className="mt-1 block w-full rounded-md border p-2"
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
          <button
            className="cursor-pointer rounded-md bg-orange-800 px-5 py-3 text-white"
            disabled={!!pending}
            type="submit"
          >
            {pending ? "Signing in…" : "Sign in"}
          </button>
          <button
            className="ml-4 cursor-pointer underline"
            onClick={() => dialog.current?.close()}
            type="button"
          >
            Cancel
          </button>
        </form>
      </dialog>
    </>
  );
}
