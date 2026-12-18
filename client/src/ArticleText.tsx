interface Attribution {
  authorName: string;
  publishedAt: null | string;
}

const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export default function ArticleText({
  post,
}: {
  post: Attribution & { content: string; title: string };
}) {
  return (
    <>
      <h1 className="mb-7 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">
        {post.title}
      </h1>
      <Byline post={post} />
      <p className="mt-8 font-serif text-xl leading-relaxed whitespace-pre-wrap text-stone-800">
        {post.content}
      </p>
    </>
  );
}

export function Byline({ post }: { post: Attribution }) {
  return (
    <p className="text-sm text-stone-600">
      By <strong>{post.authorName}</strong> ·{" "}
      {post.publishedAt ? (
        <time dateTime={post.publishedAt}>
          {date.format(new Date(post.publishedAt))}
        </time>
      ) : (
        "Unpublished"
      )}
    </p>
  );
}
