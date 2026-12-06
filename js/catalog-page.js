/**
 * catalog-page.js — GuruStore Catalog & Games Controller
 * Supports search, 6 sorting modes, multi-attribute filtering, pagination, and URL state sync.
 */

import {
  initGuruStoreShell,
  fetchPublishedApps,
  fetchCategoriesWithCounts,
  renderAppCard,
  renderEmptyState,
  isGameApp,
  escapeHtml
} from './gurustore-core.js';

const PAGE_SIZE = 12;

export async function initCatalogPage({ mode = 'apps' } = {}) {
  initGuruStoreShell(mode === 'games' ? 'games' : 'apps');

  const allPublished = await fetchPublishedApps();
  const baseApps = mode === 'games' ? allPublished.filter(isGameApp) : allPublished;
  const categories = await fetchCategoriesWithCounts(allPublished);

  const params = new URLSearchParams(window.location.search);
  const state = {
    q: params.get('q') || '',
    category: params.get('category') || '',
    platform: params.get('platform') || '',
    sort: params.get('sort') || 'latest',
    minSize: params.get('minSize') || '',
    maxSize: params.get('maxSize') || '',
    android: params.get('android') || '',
    developer: params.get('developer') || '',
    verified: params.get('verified') === '1',
    license: params.get('license') || '',
    page: Math.max(1, parseInt(params.get('page') || '1', 10) || 1)
  };

  // Populate category select
  const catSel = document.getElementById('filter-category');
  if (catSel) {
    const relevantCats = mode === 'games' ? categories.filter(c => c.group === 'Game') : categories;
    catSel.innerHTML = '<option value="">All Categories</option>' +
      relevantCats.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)} (${c.count})</option>`).join('');
    catSel.value = state.category;
  }

  // Hydrate inputs
  const qInput = document.getElementById('catalog-search');
  const sortSel = document.getElementById('filter-sort');
  const platSel = document.getElementById('filter-platform');
  const minEl = document.getElementById('filter-min-size');
  const maxEl = document.getElementById('filter-max-size');
  const andEl = document.getElementById('filter-android');
  const devEl = document.getElementById('filter-developer');
  const verEl = document.getElementById('filter-verified');
  const licEl = document.getElementById('filter-license');

  if (qInput) qInput.value = state.q;
  if (sortSel) sortSel.value = state.sort;
  if (platSel) platSel.value = state.platform;
  if (minEl) minEl.value = state.minSize;
  if (maxEl) maxEl.value = state.maxSize;
  if (andEl) andEl.value = state.android;
  if (devEl) devEl.value = state.developer;
  if (verEl) verEl.checked = state.verified;
  if (licEl) licEl.value = state.license;

  const parseSizeMb = (sizeStr) => {
    if (!sizeStr) return 0;
    const m = String(sizeStr).match(/([\d.]+)\s*(kb|mb|gb)?/i);
    if (!m) return 0;
    const val = parseFloat(m[1]) || 0;
    const unit = (m[2] || 'mb').toLowerCase();
    if (unit === 'kb') return val / 1024;
    if (unit === 'gb') return val * 1024;
    return val;
  };

  const syncUrl = () => {
    const next = new URLSearchParams();
    if (state.q) next.set('q', state.q);
    if (state.category) next.set('category', state.category);
    if (state.platform) next.set('platform', state.platform);
    if (state.sort && state.sort !== 'latest') next.set('sort', state.sort);
    if (state.minSize) next.set('minSize', state.minSize);
    if (state.maxSize) next.set('maxSize', state.maxSize);
    if (state.android) next.set('android', state.android);
    if (state.developer) next.set('developer', state.developer);
    if (state.verified) next.set('verified', '1');
    if (state.license) next.set('license', state.license);
    if (state.page > 1) next.set('page', String(state.page));
    const qs = next.toString();
    window.history.replaceState({}, '', qs ? `?${qs}` : window.location.pathname);
  };

  const applyAndRender = () => {
    let list = [...baseApps];

    if (state.q) {
      const q = state.q.toLowerCase();
      list = list.filter(a =>
        String(a.name || '').toLowerCase().includes(q) ||
        String(a.developer_name || '').toLowerCase().includes(q) ||
        String(a.category || '').toLowerCase().includes(q) ||
        String(a.short_description || '').toLowerCase().includes(q)
      );
    }
    if (state.category) {
      const c = state.category.toLowerCase();
      list = list.filter(a => String(a.category || '').toLowerCase() === c);
    }
    if (state.platform) {
      const p = state.platform.toLowerCase();
      list = list.filter(a => String(a.platform || 'Android').toLowerCase() === p);
    }
    if (state.minSize !== '') {
      const min = parseFloat(state.minSize);
      if (!isNaN(min)) list = list.filter(a => parseSizeMb(a.file_size) >= min);
    }
    if (state.maxSize !== '') {
      const max = parseFloat(state.maxSize);
      if (!isNaN(max)) list = list.filter(a => parseSizeMb(a.file_size) <= max);
    }
    if (state.android) {
      list = list.filter(a => String(a.min_android || '6.0+').toLowerCase().includes(state.android.toLowerCase()));
    }
    if (state.developer) {
      const d = state.developer.toLowerCase();
      list = list.filter(a => String(a.developer_name || '').toLowerCase().includes(d));
    }
    if (state.verified) {
      list = list.filter(a => a.verified === true);
    }
    if (state.license) {
      const l = state.license.toLowerCase();
      list = list.filter(a => String(a.license || 'Free').toLowerCase() === l);
    }

    // Sorting
    switch (state.sort) {
      case 'updated':
        list.sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));
        break;
      case 'downloads':
        list.sort((a, b) => (Number(b.downloads) || 0) - (Number(a.downloads) || 0));
        break;
      case 'rating':
        list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
        break;
      case 'alpha':
        list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
        break;
      case 'featured':
        list.sort((a, b) => Number(Boolean(b.editors_choice || b.featured)) - Number(Boolean(a.editors_choice || a.featured)));
        break;
      case 'latest':
      default:
        list.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
        break;
    }

    const totalEl = document.getElementById('catalog-total-count');
    if (totalEl) totalEl.textContent = `${list.length} Published ${list.length === 1 ? 'Application' : 'Applications'}`;

    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * PAGE_SIZE;
    const pageItems = list.slice(start, start + PAGE_SIZE);

    const gridEl = document.getElementById('catalog-grid');
    if (gridEl) {
      if (pageItems.length === 0) {
        const msg = baseApps.length === 0
          ? 'No applications have been published to GuruStore yet. Developers can submit an APK (up to 50 MB) for review.'
          : 'Try clearing some filters or searching for another term.';
        gridEl.innerHTML = renderEmptyState('No matching applications found', msg, '/upload/', 'Upload an APK');
      } else {
        gridEl.innerHTML = `<div class="gs-grid">${pageItems.map(renderAppCard).join('')}</div>`;
      }
    }

    const pagEl = document.getElementById('catalog-pagination');
    if (pagEl) {
      if (list.length <= PAGE_SIZE) {
        pagEl.innerHTML = '';
      } else {
        pagEl.innerHTML = `
          <div style="display:flex; justify-content:center; align-items:center; gap:10px; margin-top:24px;">
            <button type="button" class="gs-btn-outline" id="pg-prev" ${state.page <= 1 ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>&larr; Previous</button>
            <span style="color:var(--gs-text-muted); font-size:0.9rem;">Page ${state.page} of ${totalPages}</span>
            <button type="button" class="gs-btn-outline" id="pg-next" ${state.page >= totalPages ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>Next &rarr;</button>
          </div>
        `;
        document.getElementById('pg-prev')?.addEventListener('click', () => {
          if (state.page > 1) { state.page--; syncUrl(); applyAndRender(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
        });
        document.getElementById('pg-next')?.addEventListener('click', () => {
          if (state.page < totalPages) { state.page++; syncUrl(); applyAndRender(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
        });
      }
    }

    syncUrl();
  };

  const onFilterChange = () => {
    state.q = qInput?.value.trim() || '';
    state.category = catSel?.value || '';
    state.platform = platSel?.value || '';
    state.sort = sortSel?.value || 'latest';
    state.minSize = minEl?.value || '';
    state.maxSize = maxEl?.value || '';
    state.android = andEl?.value || '';
    state.developer = devEl?.value.trim() || '';
    state.verified = Boolean(verEl?.checked);
    state.license = licEl?.value || '';
    state.page = 1;
    applyAndRender();
  };

  [qInput, devEl, minEl, maxEl].forEach(el => el?.addEventListener('input', onFilterChange));
  [catSel, platSel, sortSel, andEl, verEl, licEl].forEach(el => el?.addEventListener('change', onFilterChange));

  document.getElementById('btn-clear-filters')?.addEventListener('click', () => {
    state.q = ''; state.category = ''; state.platform = ''; state.sort = 'latest';
    state.minSize = ''; state.maxSize = ''; state.android = ''; state.developer = '';
    state.verified = false; state.license = ''; state.page = 1;
    if (qInput) qInput.value = '';
    if (catSel) catSel.value = '';
    if (platSel) platSel.value = '';
    if (sortSel) sortSel.value = 'latest';
    if (minEl) minEl.value = '';
    if (maxEl) maxEl.value = '';
    if (andEl) andEl.value = '';
    if (devEl) devEl.value = '';
    if (verEl) verEl.checked = false;
    if (licEl) licEl.value = '';
    applyAndRender();
  });

  applyAndRender();
}
