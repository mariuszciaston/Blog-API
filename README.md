# Blog-API

Work in progress...

## Development accounts

`npm run prisma:seed -w server` creates two authors (idempotently):

| Email               | Password      |
| ------------------- | ------------- |
| `alice@example.com` | `password123` |
| `bob@example.com`   | `password123` |

Log in with `POST /api/auth/login` and send the returned token as `Authorization: Bearer <token>`.
