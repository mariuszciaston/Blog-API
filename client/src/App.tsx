import type { LoaderFunctionArgs } from "react-router-dom";

import { ArrowLeft, ArrowUpRight, BookOpen, MessageCircle } from "lucide-react";
import {
  createBrowserRouter,
  isRouteErrorResponse,
  RouterProvider,
  useLoaderData,
  useRouteError,
} from "react-router-dom";

import Discussion, { type Comment, CommentCount } from "./Discussion";
import { read } from "./read";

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
  return (
    <div className="mx-auto max-w-3xl px-5 sm:px-8">
      <header className="flex items-center gap-2 border-b border-stone-300 py-6 font-serif text-3xl font-bold">
        <BookOpen aria-hidden className="text-orange-800" /> Folio
      </header>
      <main className="py-10 wrap-anywhere sm:py-14">
        <RouterProvider router={router} />
      </main>
    </div>
  );
}
