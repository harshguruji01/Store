import { supabase } from './supabase.js';
import { AuthManager } from './auth.js';
import {
  initGuruStoreShell,
  fetchPublishedApps,
  getSavedSlugs,
  renderAppCard,
  renderEmptyState
} from './gurustore-core.js';

document.addEventListener('DOMContentLoaded', async () => {
  initGuruStoreShell('saved');
  const allApps = await fetchPublishedApps();

  const render = async () => {
    let slugs = getSavedSlugs();
    if (supabase && AuthManager?.currentUser) {
      try {
        const { data } = await supabase.from('saved_apps').select('app_slug').eq('user_id', AuthManager.currentUser.id);
        if (Array.isArray(data) && data.length > 0) {
          slugs = Array.from(new Set([...slugs, ...data.map(r => r.app_slug)]));
          localStorage.setItem('gs_saved_apps', JSON.stringify(slugs));
        }
      } catch (_) {}
    }

    const savedApps = slugs.map(s => allApps.find(a => String(a.slug || a.id) === s)).filter(Boolean);
    const countEl = document.getElementById('saved-count-badge');
    if (countEl) countEl.textContent = `${savedApps.length} Saved`;

    const mount = document.getElementById('saved-apps-mount');
    if (!mount) return;
    mount.innerHTML = savedApps.length > 0
      ? `<div class="gs-grid">${savedApps.map(renderAppCard).join('')}</div>`
      : renderEmptyState(
          'Your Saved Wishlist is Empty',
          'Tap the ♡ button on any application card or detail page to save it here for later.',
          '/explore/',
          'Explore Applications'
        );
  };

  window.addEventListener('gs-saved-changed', render);
  window.addEventListener('auth-state-changed', render);
  render();
});
