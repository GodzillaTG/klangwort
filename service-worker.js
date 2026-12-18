const CACHE_NAME = 'mein-deutsch-v25';
const OFFLINE_PAGE = './offline.html';
const READY_MARKER = './offline-ready-v25';
importScripts('./offline-audio-manifest.js');
const CORE_ASSETS = [
  './index.html',
  OFFLINE_PAGE,
  './style.css',
  './exam-vocabulary.js',
  './grammar-content.js',
  './app.js',
  './goethe-exams.js',
  './offline-audio-manifest.js',
  './offline-audio.js',
  './manifest.json',
  './icon.svg',
  './icon-180.png',
  './icon-512.png'
];
const AUDIO_ASSETS = (self.OFFLINE_AUDIO_SOURCES || []).map(source => `./${source}`);

const EXPECTED_CONTENT_TYPES = new Map([
  ['./index.html', 'text/html'],
  ['./offline.html', 'text/html'],
  ['./style.css', 'text/css'],
  ['./exam-vocabulary.js', 'javascript'],
  ['./grammar-content.js', 'javascript'],
  ['./app.js', 'javascript'],
  ['./goethe-exams.js', 'javascript'],
  ['./offline-audio-manifest.js', 'javascript'],
  ['./offline-audio.js', 'javascript'],
  ['./manifest.json', 'json'],
  ['./og.png', 'image/png'],
  ['./icon.svg', 'image/svg+xml'],
  ['./icon-180.png', 'image/png'],
  ['./icon-512.png', 'image/png']
]);
AUDIO_ASSETS.forEach(asset => EXPECTED_CONTENT_TYPES.set(asset,'m4a'));

function assetUrl(asset) {
  return new URL(asset, self.location.href);
}

function isValidAssetResponse(asset, response) {
  if (!response.ok) return false;

  const requestedUrl = assetUrl(asset);
  const finalUrl = response.url ? new URL(response.url) : requestedUrl;
  if (finalUrl.origin !== self.location.origin) return false;

  const expectedType = EXPECTED_CONTENT_TYPES.get(asset);
  const contentType = response.headers.get('content-type') || '';
  const canonicalHtmlPath = requestedUrl.pathname.endsWith('/index.html')
    ? requestedUrl.pathname.slice(0,-'index.html'.length)
    : requestedUrl.pathname.endsWith('.html')
      ? requestedUrl.pathname.slice(0,-'.html'.length)
      : requestedUrl.pathname;
  const acceptedPath = finalUrl.pathname === requestedUrl.pathname
    || (expectedType === 'text/html' && finalUrl.pathname === canonicalHtmlPath);
  if (!acceptedPath) return false;
  if (expectedType === 'm4a') return contentType.includes('audio/') || contentType.includes('application/octet-stream');
  return !expectedType || contentType.includes(expectedType);
}

async function cloneAsCleanResponse(response) {
  const headers = new Headers(response.headers);
  ['content-encoding', 'content-length', 'location', 'transfer-encoding'].forEach(name => headers.delete(name));
  return new Response(await response.arrayBuffer(), {
    status: 200,
    statusText: 'OK',
    headers
  });
}

async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME);

  for (const asset of CORE_ASSETS) {
    if (await cache.match(assetUrl(asset))) continue;
    const request = new Request(assetUrl(asset), { cache: 'reload', credentials: 'same-origin' });
    const response = await fetch(request);
    if (!isValidAssetResponse(asset, response)) {
      throw new Error(`Refused redirected or invalid offline asset: ${asset}`);
    }
    await cache.put(request, await cloneAsCleanResponse(response));
  }
}

async function notifyClients(message) {
  const clients = await self.clients.matchAll({type:'window',includeUncontrolled:true});
  clients.forEach(client => client.postMessage(message));
}

async function fetchWithTimeout(request,timeoutMs=45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(),timeoutMs);
  try { return await fetch(request,{signal:controller.signal}); }
  finally { clearTimeout(timer); }
}

async function migratePartialAudio() {
  const keys = await caches.keys();
  const cache = await caches.open(CACHE_NAME);
  for (const key of keys.filter(key => key !== CACHE_NAME && key.startsWith('mein-deutsch-v'))) {
    const oldCache = await caches.open(key);
    for (const asset of AUDIO_ASSETS) {
      const url = assetUrl(asset);
      if (await cache.match(url)) continue;
      const response = await oldCache.match(url,{ignoreSearch:true});
      if (response?.ok) await cache.put(url,response.clone());
    }
  }
  await Promise.all(
    keys
      .filter(key => key !== CACHE_NAME && (key.startsWith('mein-deutsch-v') || key.startsWith('klangwort-v')))
      .map(key => caches.delete(key))
  );
}

let audioCachingPromise = null;
async function cacheOfflineAudio() {
  const cache = await caches.open(CACHE_NAME);
  let completed = 0;

  for (const asset of AUDIO_ASSETS) {
    const url = assetUrl(asset);
    if (await cache.match(url)) {
      completed += 1;
      await notifyClients({type:'OFFLINE_AUDIO_PROGRESS',completed,total:AUDIO_ASSETS.length});
      continue;
    }

    try {
      const request = new Request(url,{cache:'reload',credentials:'same-origin'});
      const response = await fetchWithTimeout(request);
      if (!isValidAssetResponse(asset,response)) throw new Error(`Invalid offline audio: ${asset}`);
      await cache.put(request,await cloneAsCleanResponse(response));
      completed += 1;
      await notifyClients({type:'OFFLINE_AUDIO_PROGRESS',completed,total:AUDIO_ASSETS.length});
    } catch {
      await notifyClients({type:'OFFLINE_AUDIO_PAUSED',completed,total:AUDIO_ASSETS.length});
      return false;
    }
  }

  await cache.put(assetUrl(READY_MARKER), new Response('ready', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  }));
  await notifyClients({type:'OFFLINE_AUDIO_READY',completed:AUDIO_ASSETS.length,total:AUDIO_ASSETS.length});
  return true;
}

function ensureOfflineAudio() {
  if (!audioCachingPromise) {
    audioCachingPromise = cacheOfflineAudio().finally(() => { audioCachingPromise = null; });
  }
  return audioCachingPromise;
}

async function offlineFallback() {
  const cached = await caches.match(assetUrl(OFFLINE_PAGE), { ignoreSearch: true });
  if (cached) return cached;

  return new Response(
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Mein Deutsch</title><body><h1>暂时无法打开</h1><p>请连接网络完成首次离线缓存，之后即可离线使用。</p></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetchWithTimeout(request,12000);
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || response.redirected || !contentType.includes('text/html')) {
      throw new Error('Invalid navigation response');
    }
    await cache.put(assetUrl('./index.html'),await cloneAsCleanResponse(response.clone()));
    return response;
  } catch {
    const cached = await cache.match(assetUrl('./index.html'),{ignoreSearch:true});
    return cached || offlineFallback();
  }
}

async function serveRangeRequest(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (!cached) return fetch(request);
  const match = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') || '');
  if (!match) return cached;
  const bytes = await cached.arrayBuffer();
  const total = bytes.byteLength;
  const suffixLength = !match[1] ? Number(match[2] || 0) : 0;
  const start = match[1] ? Number(match[1]) : Math.max(0,total - suffixLength);
  const end = match[1] && match[2] ? Math.min(Number(match[2]),total - 1) : total - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
    return new Response(null,{status:416,headers:{'Content-Range':`bytes */${total}`}});
  }
  const headers = new Headers(cached.headers);
  headers.set('Accept-Ranges','bytes');
  headers.set('Content-Range',`bytes ${start}-${end}/${total}`);
  headers.set('Content-Length',String(end - start + 1));
  return new Response(bytes.slice(start,end + 1),{status:206,statusText:'Partial Content',headers});
}

async function cacheFirstAsset(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok && !response.redirected) {
    const copy = response.clone();
    caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
  }
  return response;
}

self.addEventListener('install', event => {
  event.waitUntil(precacheAppShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    migratePartialAudio().then(() => self.clients.claim())
  );
});

self.addEventListener('message',event => {
  if (event.data?.type === 'CACHE_OFFLINE_AUDIO') event.waitUntil(ensureOfflineAudio());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const scopePath = new URL(self.registration.scope).pathname.replace(/\/$/, '');
  const scopedPath = scopePath && url.pathname.startsWith(`${scopePath}/`)
    ? url.pathname.slice(scopePath.length)
    : url.pathname;
  if (scopedPath === '/tonmeister' || scopedPath.startsWith('/tonmeister/')) return;
  if (scopedPath === '/815' || scopedPath.startsWith('/815/')) return;
  if (scopedPath === '/studio' || scopedPath.startsWith('/studio/')) return;
  if (scopedPath === '/kaoyan-politics-study-app' || scopedPath.startsWith('/kaoyan-politics-study-app/')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(event.request));
    return;
  }

  if (event.request.headers.has('range')) {
    event.respondWith(serveRangeRequest(event.request));
    return;
  }
  event.respondWith(cacheFirstAsset(event.request));
});
