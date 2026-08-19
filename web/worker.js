// Cloudflare Worker for GameTable.space
// Handles domain canonicalization (www -> apex), static assets, and SPA route fallback.

async function fetchAssetFollowingRedirect(request, env, assetPath, origin) {
  const assetUrl = new URL(assetPath, origin);
  let res = await env.ASSETS.fetch(new Request(assetUrl, request));
  if (res.status >= 301 && res.status <= 308) {
    const loc = res.headers.get('location');
    if (loc) {
      res = await env.ASSETS.fetch(new Request(new URL(loc, origin), request));
    }
  }
  return res;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;

    // Canonicalize www -> apex
    if (url.hostname === 'www.gametable.space') {
      url.hostname = 'gametable.space';
      return Response.redirect(url.toString(), 301);
    }

    // Handle robots.txt
    if (p === '/robots.txt') {
      return new Response(
        'User-agent: *\nAllow: /\nSitemap: https://gametable.space/sitemap.xml\n',
        { headers: { 'content-type': 'text/plain; charset=utf-8' } }
      );
    }

    // Handle sitemap.xml
    if (p === '/sitemap.xml') {
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://gametable.space/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://gametable.space/venues</loc>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://gametable.space/v/the-gathering</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://gametable.space/operator</loc>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>
</urlset>`;
      return new Response(sitemap, {
        headers: { 'content-type': 'application/xml; charset=utf-8' },
      });
    }

    // Serve static asset from KV/Assets binding
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return res;

    // GameTable admin (a separate Angular SPA, root-mounted at /admin — see
    // dist/admin/, built by ../apps/gametable-app) has no static file for a
    // deep link like /admin/venue/:id/competition. Fall back to ITS OWN
    // index.html, not the public app's, so the mount stays a self-contained
    // SPA. Must be checked before the public-app fallback below.
    if (p === '/admin' || p.startsWith('/admin/')) {
      const adminFallbackRes = await fetchAssetFollowingRedirect(
        request,
        env,
        '/admin/index.html',
        url.origin,
      );
      if (adminFallbackRes.status === 200) {
        return new Response(adminFallbackRes.body, {
          status: 200,
          headers: adminFallbackRes.headers,
        });
      }
      return res;
    }

    // If route is a SPA deep link (e.g. /v/..., /t/..., /operator, /app), serve index.html
    const fallbackRes = await fetchAssetFollowingRedirect(request, env, '/index.html', url.origin);
    if (fallbackRes.status === 200) {
      return new Response(fallbackRes.body, {
        status: 200,
        headers: fallbackRes.headers,
      });
    }

    return res;
  },
};
