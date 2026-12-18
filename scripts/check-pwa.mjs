#!/usr/bin/env node
/** Scripted PWA check: manifest fields, PNG icon dimensions, CSP + built sw.js. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const results = [];
let failed = 0;
function check(name, fn) {
  try {
    const detail = fn();
    results.push(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (error) {
    failed += 1;
    results.push(`FAIL  ${name} — ${error instanceof Error ? error.message : String(error)}`);
  }
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function pngSize(path) {
  const buffer = readFileSync(path);
  assert(
    buffer.length > 24 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'not a PNG file',
  );
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

const manifestPath = join(ROOT, 'public/manifest.webmanifest');
let manifest = null;

check('manifest exists and is valid JSON', () => {
  assert(existsSync(manifestPath), 'public/manifest.webmanifest missing');
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  return 'parsed';
});

check('manifest name/short_name/display/colors', () => {
  assert(manifest?.name === 'MHZALY', `name=${manifest?.name}`);
  assert(manifest?.short_name === 'MHZALY', `short_name=${manifest?.short_name}`);
  assert(manifest?.display === 'standalone', `display=${manifest?.display}`);
  assert(manifest?.background_color === '#05080F', `background_color=${manifest?.background_color}`);
  assert(manifest?.theme_color === '#05080F', `theme_color=${manifest?.theme_color}`);
  assert(manifest?.start_url === '/', `start_url=${manifest?.start_url}`);
  assert(manifest?.scope === '/', `scope=${manifest?.scope}`);
  return 'MHZALY / standalone / #05080F';
});

check('manifest has 192 + 512 PNG icons (correct pixel sizes)', () => {
  assert(Array.isArray(manifest?.icons), 'icons array missing');
  for (const [size, expected] of [[192, '192x192'], [512, '512x512']]) {
    const icon = manifest.icons.find((item) => item.sizes === expected);
    assert(icon, `missing ${expected} icon entry`);
    assert(icon.type === 'image/png', `${expected} type=${icon.type}`);
    assert(icon.purpose === 'any', `${expected} purpose=${icon.purpose}`);
    const file = join(ROOT, 'public', icon.src.replace(/^\//, ''));
    assert(existsSync(file), `${icon.src} missing`);
    const actual = pngSize(file);
    assert(actual.width === size && actual.height === size, `${icon.src} is ${actual.width}x${actual.height}`);
    assert(statSync(file).size > 1000, `${icon.src} unexpectedly tiny`);
  }
  return 'icon-192.png + icon-512.png verified';
});

check('index.html links manifest + apple touch icon', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert(/<link rel="manifest" href="\/manifest\.webmanifest"\s*\/?>/.test(html), 'manifest link missing');
  assert(/<link rel="apple-touch-icon" href="\/icons\/icon-192\.png"\s*\/?>/.test(html), 'apple-touch-icon missing');
  return 'linked';
});

check('CSP allows same-origin service worker and DoH, no unsafe-eval/wildcard', () => {
  const headers = readFileSync(join(ROOT, 'public/_headers'), 'utf8');
  const cspLine = headers.split('\n').find((line) => line.trim().startsWith('Content-Security-Policy:'));
  assert(cspLine, 'CSP header missing');
  const csp = cspLine.slice(cspLine.indexOf(':') + 1);
  assert(csp.includes("default-src 'self'"), 'default-src self missing');
  assert(csp.includes("worker-src 'self'"), 'worker-src self missing');
  assert(csp.includes("manifest-src 'self'"), 'manifest-src self missing');
  assert(csp.includes('https://cloudflare-dns.com') && csp.includes('https://dns.google'), 'DoH connect-src missing');
  assert(!/unsafe-eval|\*/.test(csp), 'CSP contains unsafe-eval or wildcard');
  assert(/\/sw\.js[\s\S]*?Cache-Control:\s*no-cache/.test(headers), '/sw.js no-cache missing');
  return 'worker-src self + DoH allowed';
});

const distIndex = join(ROOT, 'dist/index.html');
const swPath = join(ROOT, 'dist/sw.js');
if (existsSync(distIndex) && existsSync(swPath)) {
  check('built index.html keeps manifest link', () => {
    const html = readFileSync(distIndex, 'utf8');
    assert(html.includes('rel="manifest"') && html.includes('/manifest.webmanifest'), 'manifest link missing in dist');
    return 'dist/index.html linked';
  });

  const sw = readFileSync(swPath, 'utf8');
  check('built sw.js precaches the app shell and is versioned', () => {
    const match = sw.match(/const CACHE_NAME = "mhzaly-shell-([a-f0-9]+)";/);
    assert(match, 'versioned cache name missing');
    const urlsMatch = sw.match(/const PRECACHE_URLS = (\[[\s\S]*?\]);/);
    assert(urlsMatch, 'PRECACHE_URLS missing');
    const urls = JSON.parse(urlsMatch[1]);
    assert(urls.includes('/'), 'shell "/" missing from precache');
    assert(urls.some((url) => url.startsWith('/assets/') && url.endsWith('.js')), 'built JS missing');
    assert(urls.some((url) => url.startsWith('/assets/') && url.endsWith('.css')), 'built CSS missing');
    assert(urls.includes('/manifest.webmanifest'), 'manifest missing');
    assert(urls.includes('/icons/icon-192.png') && urls.includes('/icons/icon-512.png'), 'icons missing');
    assert(urls.some((url) => url.startsWith('/fonts/')), 'fonts missing');
    assert(!urls.some((url) => url.startsWith('/api/')), 'API URL must never be precached');
    for (const url of urls) {
      if (url === '/') continue;
      assert(existsSync(join(ROOT, 'dist', url.replace(/^\//, ''))), `missing built file ${url}`);
    }
    return `mhzaly-shell-${match[1]}, ${urls.length} URLs`;
  });

  check('built sw.js offline-safe + update behavior', () => {
    assert(sw.includes('self.skipWaiting()'), 'skipWaiting missing');
    assert(sw.includes('self.clients.claim()'), 'clients.claim missing');
    assert(sw.includes("url.pathname.startsWith('/api/')"), 'API bypass missing');
    assert(sw.includes("url.origin !== self.location.origin"), 'cross-origin bypass missing');
    assert(sw.includes("request.mode === 'navigate'"), 'navigation handling missing');
    assert(sw.includes("cache.match('/')"), 'offline shell fallback missing');
    assert(sw.includes('mhzaly-shell-'), 'cache version prefix missing');
    assert(!sw.includes("cache.put('/api"), 'API cache.put found');
    return 'skipWaiting + clients.claim + network-first navigation + API bypass';
  });
} else {
  results.push('SKIP  dist/sw.js not built yet (run npm run build, then re-run)');
}

console.log(results.join('\n'));
console.log(`\nPWA CHECK: ${results.filter((line) => line.startsWith('PASS')).length} PASS, ${failed} FAIL`);
if (failed > 0) process.exit(1);
