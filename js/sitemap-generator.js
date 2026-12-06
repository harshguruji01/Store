/**
 * sitemap-generator.js — Automatic GuruStore Sitemap Generator & Sync
 * Generates valid sitemap.xml from live Published apps in store_apps,
 * uploads a live copy to Supabase Storage, and optionally commits sitemap.xml
 * directly to GitHub Pages via GitHub REST API.
 */

const STATIC_URLS = [
  { loc: 'https://store.webguruji.online/', changefreq: 'daily', priority: '1.0' },
  { loc: 'https://store.webguruji.online/explore/', changefreq: 'daily', priority: '0.9' },
  { loc: 'https://store.webguruji.online/apps/', changefreq: 'daily', priority: '0.9' },
  { loc: 'https://store.webguruji.online/games/', changefreq: 'daily', priority: '0.9' },
  { loc: 'https://store.webguruji.online/collections/', changefreq: 'weekly', priority: '0.8' },
  { loc: 'https://store.webguruji.online/categories/', changefreq: 'weekly', priority: '0.8' },
  { loc: 'https://store.webguruji.online/compare/', changefreq: 'weekly', priority: '0.7' },
  { loc: 'https://store.webguruji.online/developers/', changefreq: 'weekly', priority: '0.7' },
  { loc: 'https://store.webguruji.online/upload/', changefreq: 'monthly', priority: '0.7' },
  { loc: 'https://store.webguruji.online/news/', changefreq: 'weekly', priority: '0.6' },
  { loc: 'https://store.webguruji.online/about/', changefreq: 'monthly', priority: '0.5' },
  { loc: 'https://store.webguruji.online/contact/', changefreq: 'monthly', priority: '0.5' },
  { loc: 'https://store.webguruji.online/privacy-policy/', changefreq: 'monthly', priority: '0.4' },
  { loc: 'https://store.webguruji.online/terms/', changefreq: 'monthly', priority: '0.4' },
  { loc: 'https://store.webguruji.online/disclaimer/', changefreq: 'monthly', priority: '0.4' },
  { loc: 'https://store.webguruji.online/cookie-policy/', changefreq: 'monthly', priority: '0.4' }
];

function xmlEscape(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildGuruStoreSitemapXml(publishedApps = []) {
  const today = new Date().toISOString().split('T')[0];
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
  ];

  for (const item of STATIC_URLS) {
    lines.push('  <url>');
    lines.push(`    <loc>${xmlEscape(item.loc)}</loc>`);
    lines.push(`    <lastmod>${today}</lastmod>`);
    lines.push(`    <changefreq>${item.changefreq}</changefreq>`);
    lines.push(`    <priority>${item.priority}</priority>`);
    lines.push('  </url>');
  }

  for (const app of publishedApps) {
    if (!app || app.status !== 'Published' || app.is_quarantined === true) continue;
    const slug = app.slug || app.id;
    if (!slug) continue;
    const modDate = (app.updated_at || app.published_at || app.created_at || today).toString().split('T')[0];
    lines.push('  <url>');
    lines.push(`    <loc>${xmlEscape(`https://store.webguruji.online/app/?slug=${encodeURIComponent(slug)}`)}</loc>`);
    lines.push(`    <lastmod>${xmlEscape(modDate)}</lastmod>`);
    lines.push('    <changefreq>weekly</changefreq>');
    lines.push('    <priority>0.8</priority>');
    lines.push('  </url>');
  }

  lines.push('</urlset>');
  return lines.join('\n') + '\n';
}

export async function syncStoreSitemap(supabaseClient) {
  if (!supabaseClient) return { xml: '', appCount: 0, storageUrl: null, githubSynced: false };

  const { data } = await supabaseClient
    .from('store_apps')
    .select('id, slug, status, is_quarantined, updated_at, published_at, created_at')
    .eq('status', 'Published')
    .order('updated_at', { ascending: false });

  const published = (data || []).filter(a => a.status === 'Published' && a.is_quarantined !== true);
  const xml = buildGuruStoreSitemapXml(published);

  // 1. Upload live XML to Supabase Storage (instant public URL)
  let storageUrl = null;
  try {
    const blob = new Blob([xml], { type: 'application/xml' });
    const up = await supabaseClient.storage.from('app-logos').upload('sitemap.xml', blob, {
      upsert: true,
      contentType: 'application/xml'
    });
    if (!up.error) {
      storageUrl = supabaseClient.storage.from('app-logos').getPublicUrl('sitemap.xml').data.publicUrl;
    }
  } catch (_) {}

  // 2. Optional automatic GitHub Pages commit if admin configured PAT + repo
  let githubSynced = false;
  try {
    const token = localStorage.getItem('gs_github_pat');
    const repo = localStorage.getItem('gs_github_repo'); // e.g. "HarshGuruJi/store"
    if (token && repo && repo.includes('/')) {
      const apiUrl = `https://api.github.com/repos/${repo.trim()}/contents/sitemap.xml`;
      const headers = {
        'Authorization': `Bearer ${token.trim()}`,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
      };
      let sha = undefined;
      const getRes = await fetch(apiUrl, { headers });
      if (getRes.ok) {
        const info = await getRes.json();
        sha = info.sha;
      }
      const contentB64 = btoa(unescape(encodeURIComponent(xml)));
      const putRes = await fetch(apiUrl, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: `chore(seo): auto-update sitemap.xml (${published.length} published apps)`,
          content: contentB64,
          sha
        })
      });
      if (putRes.ok) githubSynced = true;
    }
  } catch (_) {}

  return { xml, appCount: published.length, storageUrl, githubSynced };
}

// Expose globally for non-module scripts like admin-gurustore.js
if (typeof window !== 'undefined') {
  window.buildGuruStoreSitemapXml = buildGuruStoreSitemapXml;
  window.syncStoreSitemap = syncStoreSitemap;
}
