import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, appendFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = '0.0.0.0';
const PORT = 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.jsonl');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const fastify = Fastify({
  logger: true,
  bodyLimit: 10 * 1024
});

await fastify.register(fastifyStatic, {
  root: PUBLIC_DIR
});

fastify.post('/api/contact', async (request, reply) => {
  const body = request.body;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return reply.code(400).send({
      ok: false,
      error: 'Request body must be a JSON object.'
    });
  }

  const { name, email, subject, message, rating } = body;

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof subject !== 'string' ||
    typeof message !== 'string'
  ) {
    return reply.code(400).send({
      ok: false,
      error: 'Fields name, email, subject, and message must be strings.'
    });
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim();
  const cleanSubject = subject.trim();
  const cleanMessage = message.trim();

  if (!cleanName || cleanName.length > 100) {
    return reply.code(400).send({
      ok: false,
      error: 'Name is required and must be at most 100 characters.'
    });
  }

  if (!cleanEmail || cleanEmail.length > 254 || !EMAIL_REGEX.test(cleanEmail)) {
    return reply.code(400).send({
      ok: false,
      error: 'A valid email address is required.'
    });
  }

  if (!cleanSubject || cleanSubject.length > 150) {
    return reply.code(400).send({
      ok: false,
      error: 'Subject is required and must be at most 150 characters.'
    });
  }

  if (!cleanMessage || cleanMessage.length > 2000) {
    return reply.code(400).send({
      ok: false,
      error: 'Message is required and must be at most 2000 characters.'
    });
  }

  if (
    typeof rating !== 'number' ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5
  ) {
    return reply.code(400).send({
      ok: false,
      error: 'Rating is required and must be an integer between 1 and 5.'
    });
  }

  const record = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    name: cleanName,
    email: cleanEmail,
    subject: cleanSubject,
    message: cleanMessage,
    rating
  };

  try {
    await mkdir(DATA_DIR, { recursive: true });
    await appendFile(FEEDBACK_FILE, JSON.stringify(record) + '\n', 'utf8');

    return reply.code(201).send({
      ok: true,
      message: 'Feedback saved locally.',
      id: record.id
    });
  } catch (err) {
    request.log.error(err, 'Failed to write feedback to file');
    return reply.code(500).send({
      ok: false,
      error: 'Internal server error.'
    });
  }
});

fastify.setErrorHandler((error, request, reply) => {
  if (error.statusCode === 400 || error.statusCode === 413) {
    return reply.code(error.statusCode).send({
      ok: false,
      error: error.message
    });
  }
  request.log.error(error);
  return reply.code(500).send({
    ok: false,
    error: 'Internal server error.'
  });
});

try {
  await fastify.listen({ host: HOST, port: PORT });
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}