import configHandler from './_routes/_config.js';
import purgeTrashHandler from './_routes/_purge-trash.js';

import driveAccessTokenHandler from './_routes/google/drive/_access-token.js';
import driveCallbackHandler from './_routes/google/drive/_callback.js';
import driveClearMetadataHandler from './_routes/google/drive/_clear-metadata.js';
import driveConnectHandler from './_routes/google/drive/_connect.js';
import driveDisconnectHandler from './_routes/google/drive/_disconnect.js';
import driveImportHandler from './_routes/google/drive/_import.js';
import driveStatusHandler from './_routes/google/drive/_status.js';

import photosCheckSessionHandler from './_routes/google/photos/_check-session.js';
import photosCompleteSessionHandler from './_routes/google/photos/_complete-session.js';
import photosCreateSessionHandler from './_routes/google/photos/_create-session.js';

import tigrisDeleteHandler from './_routes/storage/tigris/_delete.js';
import tigrisSignHandler from './_routes/storage/tigris/_sign.js';
import tigrisUploadUrlHandler from './_routes/storage/tigris/_upload-url.js';

// Each former /api/*.js or nested API endpoint remains available at the same URL.
// Vercel rewrites /api/:path* to this single function using the __route query.
export const routeHandlers = Object.freeze({
  'config': configHandler,
  'purge-trash': purgeTrashHandler,
  'google/drive/access-token': driveAccessTokenHandler,
  'google/drive/callback': driveCallbackHandler,
  'google/drive/clear-metadata': driveClearMetadataHandler,
  'google/drive/connect': driveConnectHandler,
  'google/drive/disconnect': driveDisconnectHandler,
  'google/drive/import': driveImportHandler,
  'google/drive/status': driveStatusHandler,
  'google/photos/check-session': photosCheckSessionHandler,
  'google/photos/complete-session': photosCompleteSessionHandler,
  'google/photos/create-session': photosCreateSessionHandler,
  'storage/tigris/delete': tigrisDeleteHandler,
  'storage/tigris/sign': tigrisSignHandler,
  'storage/tigris/upload-url': tigrisUploadUrlHandler
});

function makeQuery(req) {
  const query = { ...(req.query || {}) };
  let requestUrl;
  try {
    requestUrl = new URL(req.url || '/', `https://${req.headers?.host || 'localhost'}`);
  } catch {
    requestUrl = new URL('/', 'https://localhost');
  }
  for (const [key, value] of requestUrl.searchParams.entries()) {
    if (query[key] === undefined) query[key] = value;
  }
  return { query, requestUrl };
}

export default async function handler(req, res) {
  const { query } = makeQuery(req);
  let route = query.__route ?? query.route ?? '';
  if (Array.isArray(route)) route = route.join('/');
  route = String(route).replace(/^\/+|\/+$/g, '').replace(/\\/g, '/');

  const target = routeHandlers[route];
  if (!target) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(404).json({ error: 'API route not found.' });
  }

  // Preserve the original Vercel request while exposing all original query values
  // (including OAuth callback code/state and Google Photos sessionId) to handlers.
  const routedRequest = new Proxy(req, {
    get(request, property) {
      if (property === 'query') return query;
      return Reflect.get(request, property, request);
    }
  });

  try {
    return await target(routedRequest, res);
  } catch (error) {
    console.error('API router error:', error?.message || 'unknown error');
    if (!res.headersSent) {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      return res.status(500).json({ error: 'Internal server error.' });
    }
    return undefined;
  }
}
