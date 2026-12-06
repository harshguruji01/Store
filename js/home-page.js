/**
 * home-page.js — GuruStore Homepage Controller
 * Renders Featured Spotlight + all 10 marketplace sections from live Supabase data.
 * Zero mock apps: when store_apps has 0 items, displays clean empty states.
 */

import {
  initGuruStoreShell,
  fetchPublishedApps,
  fetchCategoriesWithCounts,
  renderAppCard,
  renderEmptyState,
  isGameApp,
  escapeHtml,
  getAppDetailUrl
} from './gurustore-core.js';

document.addEventListener('DOMContentLoaded', async () => {
  initGuruStoreShell('home');

  const apps = await fetchPublishedApps();
  const categories = await fetchCategoriesWithCounts(apps);

  // Update live store stats pill
  const countEl = document.getElementById('hero-published-count');
  if (countEl) {
    countEl.textContent = `${apps.length} Published ${apps.length === 1 ? 'Application' : 'Applications'}`;
  }

  // Hero search + live suggestions
  setupHeroSearch(apps);

  // Render Category quick strip
  renderCategoryStrip(categories);

  // Render Featured Spotlight
  renderFeaturedSpotlight(apps);

  // Render the 10 Homepage Content Sections
  renderSection('sec-featured', apps.filter(a => a.featured), '/apps/?sort=featured', 'No featured applications yet', 'Applications marked as featured by GuruStore editors will appear here.');
  renderSection('sec-trending', [...apps].sort((a, b) => (Number(b.downloads) || 0) - (Number(a.downloads) || 0)), '/apps/?sort=downloads', 'No trending applications yet', 'Trending applications will appear as users download published releases.');
  renderSection('sec-games', apps.filter(isGameApp), '/games/', 'No games published yet', 'Approved Android games will appear in this section.');
  renderSection('sec-recent-added', [...apps].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)), '/apps/?sort=latest', 'No applications added yet', 'Be the first developer to submit an Android APK to GuruStore.');
  renderSection('sec-recent-updated', [...apps].sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0)), '/apps/?sort=updated', 'No recent updates yet', 'Updated releases will appear here automatically.');
  renderSection('sec-most-downloaded', [...apps].sort((a, b) => (Number(b.downloads) || 0) - (Number(a.downloads) || 0)), '/apps/?sort=downloads', 'No download activity yet', 'Most downloaded apps will be ranked here based on real downloads.');
  renderSection('sec-recommended', apps.filter(a => a.editors_choice || (Number(a.rating) || 0) >= 4.5), '/apps/?sort=rating', 'No recommended apps yet', 'Highly rated and editor-recommended apps will appear here.');
  renderSection('sec-educational', apps.filter(a => String(a.category || '').toLowerCase().includes('educat')), '/apps/?category=Educational', 'No educational apps yet', 'Study, learning, and educational APKs will appear here.');
  renderSection('sec-productivity', apps.filter(a => String(a.category || '').toLowerCase().includes('product') || String(a.category || '').toLowerCase().includes('tool')), '/apps/?category=Productivity', 'No productivity tools yet', 'Productivity and utility apps will appear here.');
  renderDeveloperSpotlight(apps);
});

function setupHeroSearch(apps) {
  const form = document.getElementById('hero-search-form');
  const input = document.getElementById('hero-search-input');
  const box = document.getElementById('hero-search-suggestions');
  if (!form || !input || !box) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    window.location.href = q ? `/apps/?q=${encodeURIComponent(q)}` : '/apps/';
  });

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (!q) {
      box.classList.remove('open');
      box.innerHTML = '';
      return;
    }
    const matches = apps.filter(a =>
      String(a.name || '').toLowerCase().includes(q) ||
      String(a.developer_name || '').toLowerCase().includes(q) ||
      String(a.category || '').toLowerCase().includes(q)
    ).slice(0, 6);

    if (matches.length === 0) {
      box.innerHTML = `<div class="gs-suggestion-item" onclick="window.location.href='/apps/?q=${encodeURIComponent(input.value.trim())}'"><span>No direct match for "<strong>${escapeHtml(input.value.trim())}</strong>" — search full catalog &rarr;</span></div>`;
    } else {
      box.innerHTML = matches.map(app => `
        <a href="${getAppDetailUrl(app.slug || app.id)}" class="gs-suggestion-item">
          <img src="${escapeHtml(app.logo_url || '/store.png')}" alt="" style="width:36px;height:36px;border-radius:8px;object-fit:cover;" onerror="this.src='/store.png'">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(app.name)}</div>
            <div style="font-size:0.78rem;color:var(--gs-text-muted);">${escapeHtml(app.developer_name || 'Developer')} · ${escapeHtml(app.category || '')}</div>
          </div>
          <span class="gs-badge">v${escapeHtml(app.version || '1.0')}</span>
        </a>
      `).join('');
    }
    box.classList.add('open');
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.gs-search-wrap')) {
      box.classList.remove('open');
    }
  });
}

function renderCategoryStrip(categories) {
  const el = document.getElementById('home-category-strip');
  if (!el) return;
  el.innerHTML = categories.slice(0, 10).map(c => `
    <a href="/apps/?category=${encodeURIComponent(c.name)}" class="gs-term-chip" style="padding:7px 14px; font-size:0.82rem;">
      <span>${c.icon || '📱'}</span> ${escapeHtml(c.name)} <span style="opacity:0.65;">(${c.count})</span>
    </a>
  `).join('') + `<a href="/categories/" class="gs-term-chip" style="padding:7px 14px; font-size:0.82rem; border-color:var(--gs-accent); color:var(--gs-accent);">All 20 Categories &rarr;</a>`;
}

function renderFeaturedSpotlight(apps) {
  const mount = document.getElementById('featured-spotlight');
  if (!mount) return;
  const featured = apps.find(a => a.featured) || apps[0];
  if (!featured) {
    mount.innerHTML = renderEmptyState(
      'Welcome to GuruStore — Ready for Launch',
      'No applications are published yet. Submit your first Android APK (up to 50 MB) for security review and publication.',
      '/upload/',
      'Upload First APK'
    );
    return;
  }

  const updated = featured.updated_at ? new Date(featured.updated_at).toLocaleDateString() : 'Recently';
  const artwork = featured.promo_image_url || (Array.isArray(featured.screenshots) && featured.screenshots[0]) || featured.logo_url || '/harshguruji-store-apps.webp';
  mount.innerHTML = `
    <div class="gs-featured-card">
      <div>
        <div style="display:flex; align-items:center; gap:14px; margin-bottom:14px;">
          <img src="${escapeHtml(featured.logo_url || '/store.png')}" alt="${escapeHtml(featured.name)}" style="width:68px;height:68px;border-radius:16px;object-fit:cover;border:1px solid var(--gs-border-strong);" onerror="this.src='/store.png'">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h2 style="margin:0;font-size:1.5rem;font-weight:800;">${escapeHtml(featured.name)}</h2>
              ${featured.verified === true ? '<span class="gs-badge verified">✓ Verified</span>' : ''}
            </div>
            <div style="color:var(--gs-text-muted);font-size:0.9rem;">${escapeHtml(featured.developer_name || 'Developer')} · ${escapeHtml(featured.category || '')}</div>
          </div>
        </div>
        <p style="color:var(--gs-text-muted); margin:0 0 16px; font-size:0.95rem;">${escapeHtml(featured.short_description || featured.description || '')}</p>
        <div class="gs-badges" style="margin-bottom:18px;">
          <span class="gs-badge">Version ${escapeHtml(featured.version || '1.0')}</span>
          <span class="gs-badge">Size ${escapeHtml(featured.file_size || '—')}</span>
          <span class="gs-badge">Updated ${escapeHtml(updated)}</span>
        </div>
        <a href="${getAppDetailUrl(featured.slug || featured.id)}" class="gs-btn-primary">View Details &rarr;</a>
      </div>
      <div style="border-radius:14px;overflow:hidden;border:1px solid var(--gs-border);background:var(--gs-bg-elevated);aspect-ratio:16/9;">
        <img src="${escapeHtml(artwork)}" alt="${escapeHtml(featured.name)} artwork" style="width:100%;height:100%;object-fit:cover;" onerror="this.src='/harshguruji-store-apps.webp'">
      </div>
    </div>
  `;
}

function renderSection(containerId, items, viewAllHref, emptyTitle, emptyMsg) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const list = (items || []).slice(0, 8);
  if (list.length === 0) {
    container.innerHTML = renderEmptyState(emptyTitle, emptyMsg, '/upload/', 'Submit Application');
    return;
  }
  container.innerHTML = `<div class="gs-grid">${list.map(renderAppCard).join('')}</div>`;
}

function renderDeveloperSpotlight(apps) {
  const container = document.getElementById('sec-developers');
  if (!container) return;
  const map = new Map();
  apps.forEach(a => {
    const dev = (a.developer_name || 'Developer').trim();
    if (!map.has(dev)) map.set(dev, { name: dev, count: 0, downloads: 0, verified: false });
    const entry = map.get(dev);
    entry.count += 1;
    entry.downloads += Number(a.downloads) || 0;
    if (a.verified) entry.verified = true;
  });
  const devs = Array.from(map.values()).slice(0, 6);
  if (devs.length === 0) {
    container.innerHTML = renderEmptyState('Developer Spotlight is Open', 'Verified Android developers who publish on GuruStore will be featured here.', '/developers/', 'View Developer Directory');
    return;
  }
  container.innerHTML = `
    <div class="gs-grid">
      ${devs.map(d => `
        <article class="gs-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <h3 style="margin:0;font-size:1.05rem;">${escapeHtml(d.name)}</h3>
            ${d.verified ? '<span class="gs-badge verified">✓ Verified</span>' : ''}
          </div>
          <div style="color:var(--gs-text-muted);font-size:0.86rem;">${d.count} published ${d.count === 1 ? 'app' : 'apps'} · ${d.downloads.toLocaleString()} total downloads</div>
          <a href="/apps/?developer=${encodeURIComponent(d.name)}" class="gs-btn-outline" style="align-self:flex-start;padding:6px 12px;font-size:0.8rem;">View Apps</a>
        </article>
      `).join('')}
    </div>
  `;
}
