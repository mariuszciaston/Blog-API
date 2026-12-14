import type { AuthenticatedUser } from '../middleware/authenticate.js';

declare module 'express-serve-static-core' {
	interface Request {
		user?: AuthenticatedUser;
	}
}
