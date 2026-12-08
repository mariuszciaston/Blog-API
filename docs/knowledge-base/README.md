# Knowledge base — Blog API

Reference material for building this project. Nothing here is executable code; it is the
source spec plus a repo-specific checklist.

## Contents

| File                                                 | What it is                                                                                                                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [`requirements.md`](./requirements.md)               | **Start here.** The Blog API spec mapped onto this repo: target models, route map, auth design, and the plumbing that has to be fixed first. |
| [`01-api-basics.md`](./01-api-basics.md)             | _API Basics_ — REST resource URIs, HTTP verbs, Same-Origin Policy, CORS in Express.                                                          |
| [`02-api-security.md`](./02-api-security.md)         | _API Security_ — token vs. session auth, JSON Web Tokens, `Authorization` header.                                                            |
| [`03-blog-api-project.md`](./03-blog-api-project.md) | _Project: Blog API_ — the assignment: models, routes, JWT-protected endpoints, two front-ends.                                               |

## How to use it

1. Read `requirements.md` for what this repo needs to become.
2. Use the three lesson files for the _reasoning_ — why REST URIs look the way they do,
   why the token goes in a header, what the project expects you to decide for yourself.
3. Lesson 1 and 2 are mostly orientation: their real assignments are external links (see
   [Outbound links](#outbound-links)). Lesson 3 is the actual spec.

The lessons deliberately leave design choices open (comment identity, timestamps, publish
workflow). `requirements.md` records which choices this project has made and which are
still open, so those decisions are not re-litigated on every change.

## Outbound links

Not captured here — the lessons point at these, follow them in a browser:

- RESTful API design best practices — https://stackoverflow.blog/2020/03/02/best-practices-for-rest-api-design
- Setting up a REST API in Express (robinwieruch) — https://www.robinwieruch.de/node-express-server-rest-api/
- JWT creation/verification video — https://www.youtube.com/watch?v=7nafaH9SddU
- JWT use cases video — https://www.youtube.com/watch?v=7Q17ubqLfaM
- `jsonwebtoken` — https://github.com/auth0/node-jsonwebtoken
- Passport JWT strategy — https://github.com/mikenicholson/passport-jwt
- Express `cors` middleware — https://expressjs.com/en/resources/middleware/cors.html
- Same-origin policy (MDN) — https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy

## Refreshing the lesson copies

The three lesson files are verbatim copies of the curriculum sources, fetched 2026-12-08:

```sh
base=https://raw.githubusercontent.com/TheOdinProject/curriculum/main/nodeJS/apis
curl -fsSL "$base/api_basics.md"        # → 01-api-basics.md
curl -fsSL "$base/api_security.md"      # → 02-api-security.md
curl -fsSL "$base/project_blog_api.md"  # → 03-blog-api-project.md
```

Each file carries a provenance header; the content below it is unmodified, so a refreshed
copy diffs cleanly against upstream.

## Attribution and license

The three lesson files are © [The Odin Project](https://www.theodinproject.com/),
curriculum author Erik Trautman, licensed under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). They are included
here unmodified for non-commercial reference, with source links preserved. The
ShareAlike condition applies to those copies: keep the attribution and license notice if
you redistribute or adapt them. `requirements.md` in this folder is original to this
repository.
