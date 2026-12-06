import {
  initGuruStoreShell,
  fetchPublishedApps,
  renderAppCard,
  renderEmptyState,
  escapeHtml
} from './gurustore-core.js';

document.addEventListener('DOMContentLoaded', async () => {
  initGuruStoreShell('developers');
  const params = new URLSearchParams(window.location.search);
  const devName = (params.get('name') || '').trim();
  const mount = document.getElementById('developer-profile-mount');

  if (!devName) {
    window.location.replace('/developers/');
    return;
  }

  const allApps = await fetchPublishedApps();
  const devApps = allApps.filter(a => String(a.developer_name || '').trim().toLowerCase() === devName.toLowerCase());

  document.title = `${devName} — Developer Profile | GuruStore`;

  if (devApps.length === 0) {
    mount.innerHTML = renderEmptyState(
      `No Published Apps by ${devName}`,
      'This developer currently has no approved public applications on GuruStore.',
      '/developers/',
      'View Developer Directory'
    );
    return;
  }

  const verifiedCount = devApps.filter(a => a.verified === true).length;
  const categories = Array.from(new Set(devApps.map(a => a.category).filter(Boolean)));
  const totalDls = devApps.reduce((s, a) => s + (Number(a.downloads) || 0), 0);

  mount.innerHTML = `
    <section class="gs-panel" style="margin-bottom:24px;">
      <div style="display:flex; flex-wrap:wrap; gap:18px; align-items:center; justify-content:space-between;">
        <div style="display:flex; gap:16px; align-items:center;">
          <img src="${escapeHtml(devApps[0].logo_url || '/store.png?v=2')}" alt="${escapeHtml(devName)}" style="width:76px;height:76px;border-radius:18px;object-fit:cover;border:1px solid var(--gs-border-strong);" onerror="this.src='/store.png?v=2'">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h1 style="margin:0;font-size:1.65rem;font-weight:800;">${escapeHtml(devName)}</h1>
              ${verifiedCount > 0 ? '<span class="gs-badge verified">✓ Verified Publisher</span>' : ''}
            </div>
            <p style="margin:4px 0 8px;color:var(--gs-text-muted);font-size:0.9rem;">
              ${devApps.length} published ${devApps.length === 1 ? 'application' : 'applications'} &middot; ${verifiedCount} verified &middot; ${totalDls.toLocaleString()} total downloads
            </p>
            <div class="gs-badges">
              ${categories.map(c => `<span class="gs-badge category">${escapeHtml(c)}</span>`).join('')}
            </div>
          </div>
        </div>
        <a href="/developers/" class="gs-btn-outline">&larr; All Developers</a>
      </div>
    </section>

    <h2 class="gs-section-title" style="margin-bottom:16px;">Published Applications by ${escapeHtml(devName)}</h2>
    <div class="gs-grid">${devApps.map(renderAppCard).join('')}</div>
  `;
});
