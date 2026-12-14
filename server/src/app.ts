import cors from 'cors';
import express from 'express';

import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { authRouter } from './routes/auth.js';
import { postsRouter } from './routes/posts.js';

export const app = express();

app.use(cors({ origin: [env.clientOrigin] }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
	res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/posts', postsRouter);

app.use(notFoundHandler);
app.use(errorHandler);
