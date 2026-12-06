import {
  initGuruStoreShell,
  fetchPublishedApps,
  getCompareSlugs,
  toggleCompareApp,
  clearCompare,
  renderEmptyState,
  escapeHtml,
  getAppDetailUrl
} from './gurustore-core.js';

document.addEventListener('DOMContentLoaded', async () => {
  initGuruStoreShell('compare');
  const allApps = await fetchPublishedApps();

  const render = () => {
    const slugs = getCompareSlugs();
    const selected = slugs.map(s => allApps.find(a => String(a.slug || a.id) === s)).filter(Boolean);

    const picker = document.getElementById('compare-picker');
    if (picker) {
      picker.innerHTML = allApps.length === 0
        ? '<option value="">No published apps available yet</option>'
        : '<option value="">+ Add an app to compare...</option>' + allApps.map(a => `<option value="${escapeHtml(a.slug || a.id)}">${escapeHtml(a.name)} (v${escapeHtml(a.version || '1.0')})</option>`).join('');
    }

    const mount = document.getElementById('compare-table-mount');
    if (!mount) return;

    if (selected.length === 0) {
      mount.innerHTML = renderEmptyState(
        'No Applications Selected for Comparison',
        'Select 2 or more published applications using the picker above or the ⇄ Compare button on any app card.',
        '/apps/',
        'Browse Applications'
      );
      return;
    }

    const rows = [
      { label: 'Developer', val: a => `<a href="/developer/?name=${encodeURIComponent(a.developer_name || '')}" style="color:var(--gs-cyan);">${escapeHtml(a.developer_name || 'Developer')}</a>` },
      { label: 'Category', val: a => escapeHtml(a.category || '—') },
      { label: 'Version', val: a => 'v' + escapeHtml(a.version || '1.0') },
      { label: 'APK File Size', val: a => escapeHtml(a.file_size || '—') },
      { label: 'Min Android', val: a => escapeHtml(a.min_android || '6.0+') },
      { label: 'Last Updated', val: a => a.updated_at ? new Date(a.updated_at).toLocaleDateString() : '—' },
      { label: 'Features', val: a => Array.isArray(a.features) && a.features.length ? a.features.slice(0, 3).map(escapeHtml).join(', ') : escapeHtml(a.short_description || '—') },
      { label: 'Verified Publisher', val: a => a.verified === true ? '<span class="gs-badge verified">✓ Verified</span>' : 'Standard' },
      { label: 'Actual Rating', val: a => Number(a.rating) > 0 ? `★ ${Number(a.rating).toFixed(1)}` : 'No ratings' }
    ];

    mount.innerHTML = `
      <div class="gs-panel" style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; min-width:560px;">
          <thead>
            <tr style="border-bottom:1px solid var(--gs-border-strong);">
              <th style="text-align:left; padding:12px; color:var(--gs-text-muted); width:170px;">Specification</th>
              ${selected.map(a => `
                <th style="text-align:left; padding:12px;">
                  <div style="display:flex; align-items:center; gap:10px;">
                    <img src="${escapeHtml(a.logo_url || '/store.png?v=2')}" alt="" style="width:40px;height:40px;border-radius:10px;object-fit:cover;" onerror="this.src='/store.png?v=2'">
                    <div>
                      <a href="${getAppDetailUrl(a.slug || a.id)}" style="font-weight:800;">${escapeHtml(a.name)}</a>
                      <div><button type="button" class="cmp-remove-btn" data-slug="${escapeHtml(a.slug || a.id)}" style="background:none;border:none;color:var(--gs-danger);font-size:0.75rem;padding:0;">Remove</button></div>
                    </div>
                  </div>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr style="border-bottom:1px solid var(--gs-border);">
                <td style="padding:12px; font-weight:600; color:var(--gs-text-muted); font-size:0.88rem;">${r.label}</td>
                ${selected.map(a => `<td style="padding:12px; font-size:0.9rem;">${r.val(a)}</td>`).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    mount.querySelectorAll('.cmp-remove-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        toggleCompareApp(btn.dataset.slug);
        render();
      });
    });
  };

  document.getElementById('compare-picker')?.addEventListener('change', (e) => {
    if (e.target.value) {
      toggleCompareApp(e.target.value);
      render();
    }
  });

  document.getElementById('btn-clear-compare')?.addEventListener('click', () => {
    clearCompare();
    render();
  });

  render();
});
