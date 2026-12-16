# Invalidate outstanding tokens on password reset

A password reset must end access through previously issued tokens, even if they have hours left before expiry. We check the token version against the author's current version on each authenticated request and increment it with the password change. This costs a database lookup but avoids keeping a list of revoked tokens. Ordinary logout still removes only the local token.
