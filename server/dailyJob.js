/* Shared by the two Netlify functions of the daily question job (netlify/functions/daily-questions-*.mjs).
   The run endpoint is public, so the scheduler signs its call with a token made from the Gemini key:
   only something that knows the key can start a run. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getAiKey } from './secrets.js';

export const RUN_PATH = '/api/daily-questions-run';

export const geminiKey = async () => (await getAiKey({ envKey: process.env.GEMINI_API_KEY })).trim();

export const runToken = (key) => createHmac('sha256', key).update('gyan-seedhi daily questions').digest('hex');

export function tokenMatches(key, token) {
  if (!key || typeof token !== 'string') return false;
  const a = Buffer.from(runToken(key));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
