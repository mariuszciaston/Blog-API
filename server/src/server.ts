import { app } from './app.js';

const isProduction = process.env.NODE_ENV === 'production';
const port = isProduction
	? Number(process.env.SERVER_PROD_PORT)
	: Number(process.env.SERVER_DEV_PORT);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
	throw new Error('Server port must be an integer between 1 and 65535');
}

app.listen(port, (error) => {
	if (error) throw error;
	console.log(`Server is running on http://localhost:${port}`);
});
