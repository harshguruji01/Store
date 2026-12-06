import {
  initGuruStoreShell,
  fetchPublishedApps,
  fetchCategoriesWithCounts,
  renderAppCard,
  renderEmptyState,
  isGameApp,
  escapeHtml
} from './gurustore-core.js';

document.addEventListener('DOMContentLoaded', async () => {
  initGuruStoreShell('explore');

  const apps = await fetchPublishedApps();
  const categories = await fetchCategoriesWithCounts(apps);

  const renderSec = (id, list, emptyTitle, emptyMsg) => {
    const el = document.getElementById(id);
    if (!el) return;
    const slice = list.slice(0, 8);
    el.innerHTML = slice.length > 0
      ? `<div class="gs-grid">${slice.map(renderAppCard).join('')}</div>`
      : renderEmptyState(emptyTitle, emptyMsg, '/upload/', 'Submit APK');
  };

  renderSec('exp-recommended', apps.filter(a => a.editors_choice || (Number(a.rating) || 0) >= 4.5), 'No Recommended Apps Yet', 'Recommendations appear automatically as apps are published and rated.');
  renderSec('exp-trending', [...apps].sort((a, b) => (Number(b.downloads) || 0) - (Number(a.downloads) || 0)), 'No Trending Apps Yet', 'Trending apps are ranked by real downloads.');
  renderSec('exp-games', apps.filter(isGameApp), 'No Popular Games Yet', 'Published Android games will appear here.');
  renderSec('exp-new', [...apps].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)), 'No Newly Added Apps Yet', 'Newly approved apps appear here.');
  renderSec('exp-updated', [...apps].sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0)), 'No Recently Updated Apps Yet', 'Updated releases appear here.');
  renderSec('exp-editors', apps.filter(a => a.editors_choice || a.featured), "No Editor's Choice Apps Yet", 'Admin-curated Editor’s Choice releases appear here.');
  renderSec('exp-essential', apps.filter(a => ['Tools', 'Utilities', 'Productivity', 'Educational'].includes(a.category)), 'No Essential Apps Yet', 'Tools, Utilities, Productivity, and Educational apps appear here.');
  renderSec('exp-gems', [...apps].filter(a => (Number(a.downloads) || 0) < 500).sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0)), 'No Hidden Gems Yet', 'Newer quality apps with growing adoption appear here.');
  renderSec('exp-most-dl', [...apps].sort((a, b) => (Number(b.downloads) || 0) - (Number(a.downloads) || 0)), 'No Downloads Recorded Yet', 'Most downloaded apps ranked by real download events.');

  const catEl = document.getElementById('exp-categories');
  if (catEl) {
    catEl.innerHTML = categories.slice(0, 8).map(c => `
      <a href="/apps/?category=${encodeURIComponent(c.name)}" class="gs-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:1.5rem;">${c.icon}</span>
          <span class="gs-badge category">${c.count} Apps</span>
        </div>
        <h3 style="margin:0;font-size:1rem;">${escapeHtml(c.name)}</h3>
      </a>
    `).join('');
  }
});
