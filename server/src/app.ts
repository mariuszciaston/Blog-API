import type { ErrorRequestHandler, Response } from 'express';

import cors from 'cors';
import express from 'express';

import { auth } from './auth/routes.js';
import { comments } from './comments/routes.js';
import { getOrigin } from './config.js';
import { ApiError } from './lib/api-error.js';
import { posts } from './posts/routes.js';

export const app = express();

const origins = [getOrigin('BLOG_ORIGIN'), getOrigin('DASHBOARD_ORIGIN')];
app.use(cors({ origin: origins }));
// Escaped surrogate pairs can take 12 bytes per character in JSON.
const postJson = express.json({ limit: '2mb' });
app.post('/api/posts', postJson);
app.put('/api/posts/:postId', postJson);
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', auth);
app.use('/api', posts);
app.use('/api', comments);

function sendError(
	res: Response,
	status: number,
	message: string,
	fields?: Record<string, string>,
) {
	res.status(status).json({ error: { fields, message } });
}

app.use((_req, res) => {
	sendError(res, 404, 'Not found');
});

const handleError: ErrorRequestHandler = (
	error: { status?: number },
	_req,
	res,
	_next,
) => {
	if (error instanceof ApiError)
		return sendError(res, error.status, error.message, error.fields);
	if (error?.status === 400) return sendError(res, 400, 'Invalid JSON');
	if (error?.status === 413) return sendError(res, 413, 'Payload too large');
	if (error?.status === 415) return sendError(res, 415, 'Unsupported encoding');

	sendError(res, 500, 'Internal server error');
};

app.use(handleError);
