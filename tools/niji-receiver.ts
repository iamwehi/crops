/**
 * Receives images that the signed-in Niji tab fetched from its own CDN and
 * writes them to refs/incoming/. The CDN refuses requests from outside the
 * browser, and the in-app browser does not save downloads, so the page POSTs
 * the bytes to this loopback-only endpoint instead.
 *
 *   bun tools/niji-receiver.ts          # listens on 127.0.0.1:8787
 *   POST /save?name=<file>.{png,webp}   body = image bytes
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(import.meta.dir, '..', 'refs', 'incoming');
mkdirSync(OUT, { recursive: true });
const CORS = {
  'Access-Control-Allow-Origin': 'https://nijijourney.com',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Private-Network': 'true',
};

Bun.serve({
  hostname: '127.0.0.1',
  port: 8787,
  maxRequestBodySize: 64 * 1024 * 1024,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST' || url.pathname !== '/save') return new Response('not found', { status: 404, headers: CORS });
    const name = url.searchParams.get('name') ?? '';
    if (!/^[a-z0-9][a-z0-9._-]{0,120}\.(png|webp)$/i.test(name)) return new Response('bad name', { status: 400, headers: CORS });
    const bytes = new Uint8Array(await req.arrayBuffer());
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
    const isWebp = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57;
    if (!isPng && !isWebp) return new Response('not an image', { status: 415, headers: CORS });
    writeFileSync(join(OUT, name), bytes);
    console.log(`saved ${name} ${bytes.length}`);
    return new Response(JSON.stringify({ name, bytes: bytes.length }), { headers: { ...CORS, 'content-type': 'application/json' } });
  },
});
console.log('niji receiver on http://127.0.0.1:8787 ->', OUT);
