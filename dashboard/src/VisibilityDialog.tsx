export default function VisibilityDialog({
  changed = false,
  onClose,
  post: { published, title },
}: {
  changed?: boolean;
  onClose: (confirmed: boolean) => void;
  post: { published: boolean; title: string };
}) {
  const action = published ? "Unpublish" : "Publish";
  return (
    <dialog
      aria-describedby="visibility-description"
      aria-labelledby="visibility-title"
      className="m-auto w-96 p-6 text-left text-base backdrop:bg-black/40"
      onClose={(event) =>
        onClose(event.currentTarget.returnValue === "confirm")
      }
      ref={(dialog) => dialog?.showModal()}
    >
      <h2 className="my-0!" id="visibility-title">
        {action} “{title}”?
      </h2>
      <p className="py-4" id="visibility-description">
        {published
          ? "Readers will no longer see the post or its discussion."
          : "Anyone can read the post and join the discussion."}
        {changed &&
          (published
            ? " Your edits will remain unsaved."
            : " Your edits will be saved and published.")}
      </p>
      <form method="dialog">
        <div className="grid grid-cols-2 gap-4 pt-4">
          <button className="px-4 py-2" value="confirm">
            {action}
          </button>
          <button className="px-4 py-2">Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
