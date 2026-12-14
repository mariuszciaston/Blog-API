import cors from 'cors';
import express from 'express';

import { env } from './config/env.js';

export const app = express();

app.use(cors({ origin: [env.clientOrigin] }));

app.get('/api/health', (_req, res) => {
	res.json({ status: 'ok' });
});
