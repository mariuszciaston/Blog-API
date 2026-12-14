# Visibility before ownership in status codes

Write routes on a **Post** are restricted to its **Author**, so we split their status codes on visibility: content the caller cannot see — a missing post, or another **Author**'s **Draft** — answers `404`, while a **Published** post belonging to another **Author** answers `403`. A **Draft** is secret, so `403` would confirm its existence and let callers probe identifiers, whereas a **Published** post has nothing left to hide, making `404` misleading. The comment routes that read or create comments follow the same rule and answer `404` for any **Draft**, its own **Author** included, while comment deletion keeps its ownership rule regardless of publication so an author can still moderate their own draft.

## Considered options

- **Always `403` on a wrong owner** — leaks the existence of **Drafts**; rejected.
- **Always `404`** — hides drafts, but also hides the clear "this exists and is not yours" signal for a **Published** post; rejected.

## Consequences

- Clients read an "invisible" `404` as "this may not exist, or you may not see it" and a `403` as "this exists and is not yours".
- Ownership tests must assert both branches: a foreign published post yields `403`; a foreign draft and a missing post both yield `404`.
