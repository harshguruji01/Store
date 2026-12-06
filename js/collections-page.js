import { supabase } from './supabase.js';
import {
  initGuruStoreShell,
  fetchPublishedApps,
  renderAppCard,
  renderEmptyState,
  escapeHtml
} from './gurustore-core.js';

const DEFAULT_COLLECTIONS = [
  { slug: 'productivity-apps', title: 'Best Productivity Apps', description: 'Tools and productivity apps for daily workflows.', category_filter: 'Productivity' },
  { slug: 'student-essentials', title: 'Essential Student Applications', description: 'Educational and study companions for learners.', category_filter: 'Educational' },
  { slug: 'android-games', title: 'Popular Android Games', description: 'Action, strategy, arcade, and casual titles.', category_filter: 'Game' },
  { slug: 'photography-tools', title: 'Best Photography Tools', description: 'Camera, gallery, and photo editing utilities.', category_filter: 'Photography' },
  { slug: 'developer-tools', title: 'Useful Developer Tools', description: 'Utilities and tools built for developers.', category_filter: 'Developer Tools' },
  { slug: 'utility-apps', title: 'Recommended Utility Apps', description: 'Essential Android utilities and system helpers.', category_filter: 'Utilities' }
];

document.addEventListener('DOMContentLoaded', async () => {
  initGuruStoreShell('collections');

  const apps = await fetchPublishedApps();
  let collections = [];

  if (supabase) {
    try {
      const { data } = await supabase.from('store_collections').select('*').eq('is_published', true).order('updated_at', { ascending: false });
      if (Array.isArray(data) && data.length > 0) collections = data;
    } catch (_) {}
  }
  if (collections.length === 0) collections = DEFAULT_COLLECTIONS;

  const params = new URLSearchParams(window.location.search);
  const activeSlug = params.get('slug');
  const mount = document.getElementById('collections-mount');

  if (activeSlug) {
    const col = collections.find(c => c.slug === activeSlug);
    if (!col) {
      mount.innerHTML = renderEmptyState('Collection Not Found', 'Explore all curated GuruStore collections.', '/collections/', 'All Collections');
      return;
    }
    const matching = apps.filter(a => {
      if (Array.isArray(col.app_ids) && col.app_ids.includes(a.id)) return true;
      if (col.category_filter) {
        return String(a.category || '').toLowerCase().includes(col.category_filter.toLowerCase());
      }
      return false;
    });
    mount.innerHTML = `
      <div style="margin-bottom:20px;">
        <a href="/collections/" style="color:var(--gs-cyan);font-size:0.88rem;">&larr; All Collections</a>
        <h2 style="margin:8px 0 4px;">${escapeHtml(col.title)}</h2>
        <p style="margin:0;color:var(--gs-text-muted);">${escapeHtml(col.description || '')}</p>
      </div>
      ${matching.length > 0 ? `<div class="gs-grid">${matching.map(renderAppCard).join('')}</div>` : renderEmptyState('No Apps in This Collection Yet', 'Published apps matching this collection will appear here automatically.', '/apps/', 'Browse Catalog')}
    `;
    return;
  }

  mount.innerHTML = `<div class="gs-grid">${collections.map(c => {
    const count = apps.filter(a => (Array.isArray(c.app_ids) && c.app_ids.includes(a.id)) || (c.category_filter && String(a.category || '').toLowerCase().includes(c.category_filter.toLowerCase()))).length;
    return `
      <a href="/collections/?slug=${encodeURIComponent(c.slug)}" class="gs-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="gs-badge category">Collection</span>
          <span class="gs-badge">${count} Apps</span>
        </div>
        <div>
          <h2 style="margin:0 0 6px;font-size:1.1rem;">${escapeHtml(c.title)}</h2>
          <p style="margin:0;color:var(--gs-text-muted);font-size:0.85rem;">${escapeHtml(c.description || '')}</p>
        </div>
        <div class="gs-card-meta">
          <span>Updated ${c.updated_at ? new Date(c.updated_at).toLocaleDateString() : 'Recently'}</span>
          <span style="color:var(--gs-primary);font-weight:600;">Explore &rarr;</span>
        </div>
      </a>
    `;
  }).join('')}</div>`;
});
