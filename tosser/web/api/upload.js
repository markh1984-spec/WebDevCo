// Hands the phone a short-lived permit to put one file straight into private storage.
import { handleUpload } from '@vercel/blob/client';
import { keyOk, json } from '../lib/auth.js';

const PATH = /^inbox\/[0-9a-f-]{36}\.(photo|json)$/;

export async function POST(request) {
  try {
    const body = await request.json();
    return json(await handleUpload({
      body, request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (!keyOk(clientPayload)) throw new Error('Wrong key');
        if (!PATH.test(pathname)) throw new Error('Bad path');
        return {
          allowedContentTypes: pathname.endsWith('.json') ? ['application/json'] : ['image/*'],
          maximumSizeInBytes: pathname.endsWith('.json') ? 20000 : 60 * 1024 * 1024,
          validUntil: Date.now() + 15 * 60000,
          addRandomSuffix: false,
        };
      },
    }));
  } catch (err) {
    return json({ error: err.message }, err.message === 'Wrong key' ? 401 : 400);
  }
}
