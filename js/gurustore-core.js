/**
 * gurustore-core.js — Shared GuruStore Marketplace Engine
 * 100% database-driven via Supabase (store_apps, store_categories, app_downloads).
 * Zero mock apps. Strictly enforces Published & non-quarantined visibility.
 */

import { supabase } from './supabase.js';
import { AuthManager } from './auth.js';

export const MAX_APK_BYTES = 50 * 1024 * 1024; // Exactly 50 MB (52,428,800 bytes)

export const GURUSTORE_CATEGORIES = [
  { slug: 'action', name: 'Action', group: 'Game', icon: '⚔️', description: 'Fast-paced combat, battle, and action Android games.' },
  { slug: 'adventure', name: 'Adventure', group: 'Game', icon: '🧭', description: 'Story-driven exploration and quest games.' },
  { slug: 'arcade', name: 'Arcade', group: 'Game', icon: '🕹️', description: 'Classic and modern arcade challenges.' },
  { slug: 'casual', name: 'Casual', group: 'Game', icon: '🎲', description: 'Easy-to-play games for quick sessions.' },
  { slug: 'educational', name: 'Educational', group: 'App', icon: '🎓', description: 'Learning, NCERT study tools, and educational apps.' },
  { slug: 'entertainment', name: 'Entertainment', group: 'App', icon: '🎬', description: 'Media, streaming, and entertainment experiences.' },
  { slug: 'music-audio', name: 'Music & Audio', group: 'App', icon: '🎵', description: 'Players, audio editors, and sound utilities.' },
  { slug: 'photography', name: 'Photography', group: 'App', icon: '📷', description: 'Camera, photo editing, and gallery tools.' },
  { slug: 'productivity', name: 'Productivity', group: 'App', icon: '⚡', description: 'Notes, tasks, documents, and workflow boosters.' },
  { slug: 'social', name: 'Social', group: 'App', icon: '💬', description: 'Communities, social networks, and sharing apps.' },
  { slug: 'sports', name: 'Sports', group: 'Game', icon: '⚽', description: 'Sports games, live scores, and trackers.' },
  { slug: 'strategy', name: 'Strategy', group: 'Game', icon: '♟️', description: 'Chess, tactical, and strategy titles.' },
  { slug: 'tools', name: 'Tools', group: 'App', icon: '🛠️', description: 'Essential Android system and everyday tools.' },
  { slug: 'utilities', name: 'Utilities', group: 'App', icon: '🧰', description: 'File managers, cleaners, and utility apps.' },
  { slug: 'personalization', name: 'Personalization', group: 'App', icon: '🎨', description: 'Launchers, wallpapers, and icon packs.' },
  { slug: 'communication', name: 'Communication', group: 'App', icon: '📡', description: 'Messaging, calling, and team communication.' },
  { slug: 'health-fitness', name: 'Health & Fitness', group: 'App', icon: '💪', description: 'Workout, wellness, and health tracking apps.' },
  { slug: 'business', name: 'Business', group: 'App', icon: '💼', description: 'Business management, invoicing, and CRM tools.' },
  { slug: 'developer-tools', name: 'Developer Tools', group: 'App', icon: '💻', description: 'IDEs, APK analyzers, and developer utilities.' },
  { slug: 'other-applications', name: 'Other Applications', group: 'App', icon: '📦', description: 'Specialized and other Android applications.' }
];

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num <= 0) return '0 B';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function getAppDetailUrl(slug) {
  return `/app/?slug=${encodeURIComponent(slug || '')}`;
}

export function isGameApp(app) {
  const cat = String(app?.category || '').toLowerCase();
  const gameSlugs = ['action', 'adventure', 'arcade', 'casual', 'sports', 'strategy', 'game', 'games'];
  return gameSlugs.some(g => cat.includes(g));
}

export async function fetchPublishedApps() {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('store_apps')
      .select('*')
      .eq('status', 'Published')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('GuruStore fetchPublishedApps notice:', error.message);
      return [];
    }
    return (data || []).filter(app => app.is_quarantined !== true && app.status === 'Published');
  } catch (err) {
    console.warn('GuruStore fetchPublishedApps failed:', err);
    return [];
  }
}

export async function fetchCategoriesWithCounts(apps = null) {
  const published = apps ?? (await fetchPublishedApps());
  let dbCategories = [];
  if (supabase) {
    try {
      const { data } = await supabase.from('store_categories').select('*').order('sort_order', { ascending: true });
      if (Array.isArray(data) && data.length > 0) dbCategories = data;
    } catch (_) {}
  }

  const base = dbCategories.length > 0 ? dbCategories : GURUSTORE_CATEGORIES;
  return base.map(cat => {
    const cName = String(cat.name || '').toLowerCase();
    const cSlug = String(cat.slug || '').toLowerCase();
    const count = published.filter(a => {
      const ac = String(a.category || '').toLowerCase();
      return ac === cName || ac === cSlug;
    }).length;
    return { ...cat, count };
  });
}

export function getSavedSlugs() {
  try {
    const raw = localStorage.getItem('gs_saved_apps');
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_) { return []; }
}

export function isAppSaved(slug) {
  return getSavedSlugs().includes(String(slug || ''));
}

export async function toggleSaveApp(app) {
  const slug = String(app?.slug || app?.id || '');
  if (!slug) return false;
  let list = getSavedSlugs();
  const exists = list.includes(slug);
  if (exists) {
    list = list.filter(s => s !== slug);
  } else {
    list.unshift(slug);
  }
  localStorage.setItem('gs_saved_apps', JSON.stringify(list));

  // Sync with DB if authenticated
  if (supabase && AuthManager?.currentUser && app?.id) {
    try {
      if (exists) {
        await supabase.from('saved_apps').delete().eq('user_id', AuthManager.currentUser.id).eq('app_slug', slug);
      } else {
        await supabase.from('saved_apps').upsert([{ user_id: AuthManager.currentUser.id, app_id: app.id, app_slug: slug }], { onConflict: 'user_id,app_id' });
      }
    } catch (_) {}
  }

  window.dispatchEvent(new CustomEvent('gs-saved-changed', { detail: { count: list.length } }));
  showToast(exists ? 'Removed from Saved Apps' : 'Saved to Wishlist', exists ? 'info' : 'success');
  return !exists;
}

export function getCompareSlugs() {
  try {
    const raw = localStorage.getItem('gs_compare_apps');
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_) { return []; }
}

export function toggleCompareApp(slug) {
  const s = String(slug || '');
  if (!s) return [];
  let list = getCompareSlugs();
  if (list.includes(s)) {
    list = list.filter(x => x !== s);
    showToast('Removed from comparison');
  } else {
    if (list.length >= 4) {
      showToast('You can compare up to 4 apps at once', 'error');
      return list;
    }
    list.push(s);
    showToast('Added to comparison tray', 'success');
  }
  localStorage.setItem('gs_compare_apps', JSON.stringify(list));
  updateCompareBar();
  return list;
}

export function clearCompare() {
  localStorage.removeItem('gs_compare_apps');
  updateCompareBar();
}

export function updateCompareBar() {
  const list = getCompareSlugs();
  let bar = document.getElementById('gs-compare-bar');
  if (list.length === 0) {
    if (bar) bar.remove();
    return;
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'gs-compare-bar';
    bar.style.cssText = 'position:fixed;bottom:70px;left:50%;transform:translateX(-50%);z-index:980;background:var(--gs-bg-elevated);border:1px solid var(--gs-primary);border-radius:999px;padding:8px 16px;display:flex;align-items:center;gap:12px;box-shadow:var(--gs-shadow);font-size:0.85rem;';
    document.body.appendChild(bar);
  }
  bar.innerHTML = `
    <span><strong>${list.length}</strong> selected to compare</span>
    <a href="/compare/" class="gs-btn-primary" style="padding:5px 12px;font-size:0.78rem;">Compare Now</a>
    <button type="button" id="gs-clear-compare-bar" class="gs-icon-btn" style="width:28px;height:28px;font-size:0.75rem;" title="Clear">✕</button>
  `;
  document.getElementById('gs-clear-compare-bar')?.addEventListener('click', clearCompare);
}

export function renderAppCard(app) {
  const name = escapeHtml(app.name || 'Untitled App');
  const dev = escapeHtml(app.developer_name || 'Developer');
  const category = escapeHtml(app.category || 'Other Applications');
  const version = escapeHtml(app.version || '1.0');
  const size = escapeHtml(app.file_size || '—');
  const downloads = Number(app.downloads) || 0;
  const rating = Number(app.rating) || 0;
  const iconUrl = escapeHtml(app.logo_url || '/store.png?v=2');
  const slug = String(app.slug || app.id || '');
  const detailUrl = getAppDetailUrl(slug);
  const saved = isAppSaved(slug);

  return `
    <article class="gs-card">
      <div class="gs-card-top">
        <img src="${iconUrl}" alt="${name} icon" class="gs-card-icon" loading="lazy" onerror="this.src='/store.png?v=2'">
        <div class="gs-card-title-wrap">
          <h3 class="gs-card-title" title="${name}">${name}</h3>
          <div class="gs-card-dev"><a href="/developer/?name=${encodeURIComponent(app.developer_name || '')}" style="color:inherit;">${dev}</a></div>
        </div>
      </div>
      <div class="gs-badges">
        <span class="gs-badge category">${category}</span>
        <span class="gs-badge">v${version}</span>
        <span class="gs-badge">${size}</span>
        ${app.verified === true ? '<span class="gs-badge verified">✓ Verified</span>' : ''}
      </div>
      <div class="gs-card-meta">
        <span>${rating > 0 ? `★ ${rating.toFixed(1)}` : 'No ratings'} · ${downloads.toLocaleString()} DLs</span>
        <div style="display:flex; gap:6px; align-items:center;">
          <button type="button" class="gs-icon-btn gs-card-save" data-slug="${escapeHtml(slug)}" data-id="${escapeHtml(app.id || '')}" title="Save App" style="width:30px;height:30px;font-size:0.8rem;${saved ? 'color:#f43f5e;border-color:#f43f5e;' : ''}">${saved ? '♥' : '♡'}</button>
          <button type="button" class="gs-icon-btn gs-card-cmp" data-slug="${escapeHtml(slug)}" title="Compare App" style="width:30px;height:30px;font-size:0.8rem;">⇄</button>
          <a href="${detailUrl}" class="gs-btn-outline" style="padding:5px 11px; font-size:0.78rem;">Details</a>
        </div>
      </div>
    </article>
  `;
}

export function renderEmptyState(title, message, ctaHref = '/upload/', ctaText = 'Upload Your App') {
  return `
    <div class="gs-empty-state">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <a href="${escapeHtml(ctaHref)}" class="gs-btn-outline">${escapeHtml(ctaText)}</a>
    </div>
  `;
}

export function showToast(message, type = 'info') {
  let container = document.getElementById('gs-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'gs-toast-container';
    container.className = 'gs-toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `gs-toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 220);
  }, 3200);
}

export function initGuruStoreShell(activeKey = 'home') {
  // Apply saved theme immediately
  const savedTheme = localStorage.getItem('gs_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);

  const navLinks = [
    { key: 'home', label: 'Home', href: '/' },
    { key: 'explore', label: 'Explore', href: '/explore/' },
    { key: 'apps', label: 'Apps', href: '/apps/' },
    { key: 'games', label: 'Games', href: '/games/' },
    { key: 'collections', label: 'Collections', href: '/collections/' }
  ];

  const headerMount = document.getElementById('gs-header-mount');
  if (headerMount) {
    headerMount.innerHTML = `
      <header class="gs-header">
        <div class="gs-container gs-header-inner">
          <a href="/" class="gs-brand" aria-label="GuruStore Home">
            <img src="/store.png?v=2" alt="GuruStore logo">
            <div style="display:flex; flex-direction:column; line-height:1.15;">
              <span style="display:inline-flex; align-items:center; gap:6px;">GuruStore <span class="gs-brand-badge">APK</span></span>
              <span class="gs-hide-sm" style="font-size:0.68rem; font-weight:600; color:var(--gs-cyan); letter-spacing:0.02em;">Discover More. Explore Better.</span>
            </div>
          </a>

          <nav class="gs-nav" aria-label="Primary navigation">
            ${navLinks.map(l => `<a href="${l.href}" class="gs-nav-link ${activeKey === l.key ? 'active' : ''}">${l.label}</a>`).join('')}
            <div class="gs-dropdown-wrap">
              <button type="button" class="gs-nav-link ${activeKey === 'categories' ? 'active' : ''}" id="gs-cat-dropdown-btn" aria-expanded="false">
                Categories <span style="font-size:0.7rem;">▾</span>
              </button>
              <div class="gs-dropdown-menu" id="gs-cat-dropdown-menu">
                ${GURUSTORE_CATEGORIES.slice(0, 11).map(c => `<a href="/apps/?category=${encodeURIComponent(c.name)}" class="gs-dropdown-item"><span>${c.icon}</span><span>${escapeHtml(c.name)}</span></a>`).join('')}
                <a href="/categories/" class="gs-dropdown-item" style="color:var(--gs-primary);"><span>📂</span><span>All 20 Categories &rarr;</span></a>
              </div>
            </div>
          </nav>

          <div class="gs-header-actions">
            <button type="button" class="gs-icon-btn" id="gs-theme-toggle" aria-label="Toggle Light/Dark Theme" title="Switch Theme">
              <span id="gs-theme-icon">${savedTheme === 'light' ? '🌙' : '☀️'}</span>
            </button>
            <button type="button" class="gs-search-pill" id="gs-open-search" aria-label="Search applications" title="Search apps">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <span class="gs-hide-sm">Search</span>
              <kbd class="gs-kbd gs-hide-sm">Ctrl K</kbd>
            </button>
            <a href="/saved/" class="gs-icon-btn gs-hide-sm" title="Saved Apps" aria-label="Saved Applications" style="position:relative;">
              <span>♡</span>
              <span id="gs-saved-badge" style="position:absolute;top:-5px;right:-5px;background:var(--gs-primary);color:#fff;font-size:0.65rem;font-weight:800;padding:1px 5px;border-radius:999px;display:none;">0</span>
            </a>
            <a href="/upload/" class="gs-btn-outline gs-hide-sm">Upload APK</a>
            <div id="gs-auth-slot">
              <a href="/login.html" class="gs-btn-primary">Sign In</a>
            </div>
            <button type="button" class="gs-icon-btn gs-mobile-toggle" id="gs-mobile-open" aria-label="Open menu">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
            </button>
          </div>
        </div>
      </header>

      <nav class="gs-mobile-bottom-nav" aria-label="Mobile Bottom Navigation">
        <a href="/" class="gs-mb-link ${activeKey === 'home' ? 'active' : ''}"><span>🏠</span><span>Home</span></a>
        <a href="/apps/" class="gs-mb-link ${activeKey === 'apps' ? 'active' : ''}"><span>📱</span><span>Apps</span></a>
        <a href="/games/" class="gs-mb-link ${activeKey === 'games' ? 'active' : ''}"><span>🎮</span><span>Games</span></a>
        <a href="/upload/" class="gs-mb-link ${activeKey === 'upload' ? 'active' : ''}"><span>⬆️</span><span>Upload</span></a>
        <a href="/account/" class="gs-mb-link ${activeKey === 'account' ? 'active' : ''}"><span>👤</span><span>Account</span></a>
      </nav>

      <div class="gs-drawer-backdrop" id="gs-drawer-backdrop"></div>
      <aside class="gs-drawer" id="gs-drawer" aria-label="Mobile navigation">
        <div style="display:flex; align-items:center; justify-content:space-between;">
          <span class="gs-brand"><img src="/store.png?v=2" alt="GuruStore" style="width:28px;height:28px;"><span>GuruStore</span></span>
          <button type="button" class="gs-icon-btn" id="gs-mobile-close" aria-label="Close menu">✕</button>
        </div>
        <div class="gs-drawer-links">
          ${navLinks.map(l => `<a href="${l.href}" class="${activeKey === l.key ? 'active' : ''}">${l.label}</a>`).join('')}
          <a href="/saved/" class="${activeKey === 'saved' ? 'active' : ''}">Saved Apps</a>
          <a href="/compare/" class="${activeKey === 'compare' ? 'active' : ''}">Compare Apps</a>
          <a href="/developers/" class="${activeKey === 'developers' ? 'active' : ''}">Developer Directory</a>
          <a href="/upload/" class="${activeKey === 'upload' ? 'active' : ''}">Upload Application</a>
          <a href="/news/" class="${activeKey === 'news' ? 'active' : ''}">News &amp; Updates</a>
          <a href="/account/" class="${activeKey === 'account' ? 'active' : ''}">My Account</a>
          <a href="/about/">About GuruStore</a>
          <a href="/contact/">Contact</a>
        </div>
      </aside>

      <div class="gs-search-modal" id="gs-search-modal" role="dialog" aria-modal="true" aria-label="Quick Search">
        <div class="gs-search-dialog">
          <div style="display:flex; align-items:center; gap:10px; padding:12px 16px; border-bottom:1px solid var(--gs-border);">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input type="search" id="gs-modal-search-input" placeholder="Search apps, games, developers, or categories..." style="flex:1; background:transparent; border:none; color:var(--gs-text); font-size:1rem; outline:none;">
            <button type="button" class="gs-icon-btn" id="gs-close-search" aria-label="Close search">✕</button>
          </div>
          <div id="gs-modal-search-results" style="max-height:360px; overflow-y:auto; padding:8px 0;">
            <div style="padding:18px; text-align:center; color:var(--gs-text-muted); font-size:0.88rem;">Type to search published GuruStore applications...</div>
          </div>
        </div>
      </div>
    `;
  }

  const footerMount = document.getElementById('gs-footer-mount');
  if (footerMount) {
    footerMount.innerHTML = `
      <footer class="gs-footer">
        <div class="gs-container">
          <div class="gs-footer-cta">
            <div>
              <div style="font-weight:800; font-size:1.1rem; margin-bottom:4px;">Distribute Your Android APK on GuruStore</div>
              <div style="color:var(--gs-text-muted); font-size:0.86rem;">Up to 50 MB per APK &middot; Automatic manifest, permissions &amp; SHA-256 verification.</div>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              <a href="/explore/" class="gs-btn-outline">Explore Store</a>
              <a href="/upload/" class="gs-btn-primary">Upload APK &rarr;</a>
            </div>
          </div>
          <div class="gs-footer-grid">
            <div>
              <a href="/" class="gs-brand" style="margin-bottom:12px;">
                <img src="/store.png?v=2" alt="GuruStore logo">
                <span>GuruStore</span>
              </a>
              <p style="margin:0; color:var(--gs-text-muted); font-size:0.86rem; max-width:280px;">
                <strong>GuruStore — Discover More. Explore Better.</strong><br>
                A smart, security-reviewed Android APK and software marketplace.
              </p>
            </div>
            <div>
              <h4>Explore</h4>
              <ul class="gs-footer-links">
                <li><a href="/explore/">Explore</a></li>
                <li><a href="/apps/">Android Apps</a></li>
                <li><a href="/games/">Games</a></li>
                <li><a href="/collections/">Collections</a></li>
                <li><a href="/compare/">Compare Apps</a></li>
                <li><a href="/saved/">Saved Apps</a></li>
              </ul>
            </div>
            <div>
              <h4>Categories</h4>
              <ul class="gs-footer-links">
                <li><a href="/categories/">All Categories</a></li>
                <li><a href="/apps/?category=Educational">Educational</a></li>
                <li><a href="/apps/?category=Productivity">Productivity</a></li>
                <li><a href="/apps/?category=Tools">Tools &amp; Utilities</a></li>
                <li><a href="/apps/?category=Developer%20Tools">Developer Tools</a></li>
              </ul>
            </div>
            <div>
              <h4>Developer Resources</h4>
              <ul class="gs-footer-links">
                <li><a href="/upload/">Upload Application (50 MB max)</a></li>
                <li><a href="/upload/#guidelines">Upload Guidelines</a></li>
                <li><a href="/developers/">Developer Directory</a></li>
                <li><a href="/account/">Developer Dashboard</a></li>
                <li><a href="/news/">News &amp; Updates</a></li>
              </ul>
            </div>
            <div>
              <h4>Legal &amp; Support</h4>
              <ul class="gs-footer-links">
                <li><a href="/about/">About GuruStore</a></li>
                <li><a href="/contact/">Contact</a></li>
                <li><a href="/privacy-policy/">Privacy Policy</a></li>
                <li><a href="/terms/">Terms of Service</a></li>
                <li><a href="/disclaimer/">Disclaimer</a></li>
              </ul>
            </div>
          </div>
          <div class="gs-footer-bottom">
            <span>&copy; ${new Date().getFullYear()} GuruStore by HarshGuruJi. All rights reserved.</span>
            <span><a href="/apps/">Apps</a> &middot; <a href="/games/">Games</a> &middot; <a href="/categories/">Categories</a> &middot; <a href="/upload/">Upload APK</a> &middot; <a href="/cookie-policy/">Cookie Policy</a></span>
          </div>
        </div>
      </footer>
    `;
  }

  // Theme switcher
  document.getElementById('gs-theme-toggle')?.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('gs_theme', next);
    const icon = document.getElementById('gs-theme-icon');
    if (icon) icon.textContent = next === 'light' ? '🌙' : '☀️';
  });

  // Categories dropdown
  const catBtn = document.getElementById('gs-cat-dropdown-btn');
  const catMenu = document.getElementById('gs-cat-dropdown-menu');
  catBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = catMenu?.classList.toggle('open');
    catBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.gs-dropdown-wrap')) {
      catMenu?.classList.remove('open');
      catBtn?.setAttribute('aria-expanded', 'false');
    }
  });

  // Drawer interactions
  const drawer = document.getElementById('gs-drawer');
  const backdrop = document.getElementById('gs-drawer-backdrop');
  const openDrawer = () => { drawer?.classList.add('open'); backdrop?.classList.add('open'); };
  const closeDrawer = () => { drawer?.classList.remove('open'); backdrop?.classList.remove('open'); };
  document.getElementById('gs-mobile-open')?.addEventListener('click', openDrawer);
  document.getElementById('gs-mobile-close')?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);

  // Quick search modal
  const searchModal = document.getElementById('gs-search-modal');
  const searchInput = document.getElementById('gs-modal-search-input');
  const searchResults = document.getElementById('gs-modal-search-results');
  let cachedSearchApps = null;

  const openSearch = async () => {
    searchModal?.classList.add('open');
    searchInput?.focus();
    if (cachedSearchApps === null) {
      cachedSearchApps = await fetchPublishedApps();
    }
  };
  const closeSearch = () => searchModal?.classList.remove('open');

  document.getElementById('gs-open-search')?.addEventListener('click', openSearch);
  document.getElementById('gs-close-search')?.addEventListener('click', closeSearch);
  searchModal?.addEventListener('click', (e) => { if (e.target === searchModal) closeSearch(); });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    }
    if (e.key === 'Escape') { closeSearch(); closeDrawer(); }
  });

  searchInput?.addEventListener('input', async () => {
    if (cachedSearchApps === null) cachedSearchApps = await fetchPublishedApps();
    const q = searchInput.value.trim().toLowerCase();
    if (!q) {
      searchResults.innerHTML = '<div style="padding:18px; text-align:center; color:var(--gs-text-muted); font-size:0.88rem;">Type to search published GuruStore applications...</div>';
      return;
    }
    const matches = cachedSearchApps.filter(a =>
      String(a.name || '').toLowerCase().includes(q) ||
      String(a.developer_name || '').toLowerCase().includes(q) ||
      String(a.category || '').toLowerCase().includes(q)
    ).slice(0, 8);

    if (matches.length === 0) {
      searchResults.innerHTML = `<div style="padding:18px; text-align:center; color:var(--gs-text-muted); font-size:0.88rem;">No published apps match "${escapeHtml(q)}". <a href="/apps/?q=${encodeURIComponent(q)}" style="color:var(--gs-cyan);">Browse full catalog</a></div>`;
      return;
    }
    searchResults.innerHTML = matches.map(app => `
      <a href="${getAppDetailUrl(app.slug || app.id)}" class="gs-suggestion-item">
        <img src="${escapeHtml(app.logo_url || '/store.png')}" alt="" style="width:36px;height:36px;border-radius:8px;object-fit:cover;" onerror="this.src='/store.png'">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;font-size:0.92rem;">${escapeHtml(app.name)}</div>
          <div style="font-size:0.78rem;color:var(--gs-text-muted);">${escapeHtml(app.developer_name || 'Developer')} · ${escapeHtml(app.category || '')}</div>
        </div>
        <span class="gs-badge">v${escapeHtml(app.version || '1.0')}</span>
      </a>
    `).join('');
  });

  // Sync user account pill with AuthManager
  const updateAuthSlot = (user, profile) => {
    const slot = document.getElementById('gs-auth-slot');
    if (!slot) return;
    if (user) {
      const displayName = escapeHtml(profile?.display_name || user.user_metadata?.full_name || (user.email ? user.email.split('@')[0] : 'Account'));
      const avatar = escapeHtml(profile?.avatar_url || user.user_metadata?.avatar_url || '/logo.png');
      slot.innerHTML = `
        <a href="/account/" class="gs-user-pill" title="Open User Dashboard">
          <img src="${avatar}" alt="${displayName}" onerror="this.src='/logo.png'">
          <span class="gs-hide-sm">${displayName}</span>
        </a>
      `;
    } else {
      slot.innerHTML = `<a href="/login.html" class="gs-btn-primary">Sign In</a>`;
    }
  };

  window.addEventListener('auth-state-changed', (e) => {
    updateAuthSlot(e.detail?.user, e.detail?.profile);
  });

  if (AuthManager && typeof AuthManager.init === 'function') {
    AuthManager.init().then(() => {
      updateAuthSlot(AuthManager.currentUser, AuthManager.currentProfile);
    }).catch(() => {});
  }

  // Sync saved count badge & compare bar
  const refreshSavedBadge = () => {
    const b = document.getElementById('gs-saved-badge');
    if (!b) return;
    const cnt = getSavedSlugs().length;
    b.textContent = String(cnt);
    b.style.display = cnt > 0 ? 'inline-block' : 'none';
  };
  refreshSavedBadge();
  updateCompareBar();
  window.addEventListener('gs-saved-changed', refreshSavedBadge);

  // Delegated card Save & Compare actions
  document.addEventListener('click', async (e) => {
    const saveBtn = e.target.closest('.gs-card-save');
    if (saveBtn) {
      e.preventDefault();
      const slug = saveBtn.dataset.slug;
      const id = saveBtn.dataset.id;
      const nowSaved = await toggleSaveApp({ id, slug });
      saveBtn.textContent = nowSaved ? '♥' : '♡';
      saveBtn.style.color = nowSaved ? '#f43f5e' : '';
      saveBtn.style.borderColor = nowSaved ? '#f43f5e' : '';
      return;
    }
    const cmpBtn = e.target.closest('.gs-card-cmp');
    if (cmpBtn) {
      e.preventDefault();
      toggleCompareApp(cmpBtn.dataset.slug);
    }
  });

  // PWA Service Worker & Offline indicator
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  const checkOffline = () => {
    let banner = document.getElementById('gs-offline-banner');
    if (!navigator.onLine) {
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'gs-offline-banner';
        banner.style.cssText = 'background:#f59e0b;color:#0f172a;text-align:center;padding:6px 12px;font-size:0.82rem;font-weight:700;';
        banner.textContent = 'You are offline — showing cached GuruStore shell.';
        document.body.prepend(banner);
      }
    } else if (banner) {
      banner.remove();
    }
  };
  window.addEventListener('online', checkOffline);
  window.addEventListener('offline', checkOffline);
  checkOffline();
}
