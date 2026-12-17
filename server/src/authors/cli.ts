import bcrypt from 'bcryptjs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

import { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../lib/prisma.js';

class InputError extends Error {}

const action = process.argv[2];
let passwordLine = Infinity;
let answered = 0;
const input = createInterface({
	historySize: 0,
	input: process.stdin,
	output: new Writable({
		write(chunk: Buffer, _encoding, done) {
			if (answered < passwordLine) process.stdout.write(chunk);
			done();
		},
	}),
	terminal: Boolean(process.stdin.isTTY),
});
// Suppress password echo even when multiple lines arrive in a single paste.
input.on('line', () => answered++);
const lines = input[Symbol.asyncIterator]();

async function ask(prompt: string) {
	process.stdout.write(prompt);
	const line = await lines.next();
	if (line.done) throw new Error();
	return line.value;
}

async function askEmail(prompt: string) {
	const email = (await ask(prompt)).trim().toLowerCase();
	if (!email) throw new InputError('Email is required.');
	return email;
}

async function askName() {
	const name = (await ask('Display name: ')).trim();
	if (!name || [...name].length > 50)
		throw new InputError('Display name must be 1–50 characters.');
	return name;
}

async function askPasswordHash() {
	const password = await ask('Password: ');
	process.stdout.write('\n');
	if (!password || bcrypt.truncates(password))
		throw new InputError('Password must be 1–72 UTF-8 bytes.');
	return bcrypt.hash(password, 12);
}

async function create() {
	passwordLine = 2;
	const name = await askName();
	const email = await askEmail('Email: ');
	await prisma.author.create({
		data: { email, name, passwordHash: await askPasswordHash() },
	});
	console.log('Author created.');
}

try {
	if (action === 'create') {
		await create();
	} else if (action === 'reset-password') {
		passwordLine = 1;
		const email = await askEmail('Current email: ');
		await prisma.author.update({
			data: {
				passwordHash: await askPasswordHash(),
				tokenVersion: { increment: 1 },
			},
			where: { email },
		});
		console.log('Password reset.');
	} else if (action === 'rename' || action === 'email') {
		const email = await askEmail('Current email: ');
		const data =
			action === 'rename'
				? { name: await askName() }
				: { email: await askEmail('New email: ') };
		await prisma.author.update({ data, where: { email } });
		console.log('Author updated.');
	} else {
		throw new Error();
	}
} catch (error) {
	const code =
		error instanceof Prisma.PrismaClientKnownRequestError
			? error.code
			: undefined;
	if (error instanceof InputError) console.error(error.message);
	else if (code === 'P2002') console.error('Email already in use.');
	else if (code === 'P2025') console.error('Author not found.');
	else console.error('Author command failed.');
	process.exitCode = 1;
} finally {
	input.close();
	await prisma.$disconnect();
}
