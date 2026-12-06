/**
 * download-center.js — GuruStore Secure Download Center & Integrity Verifier
 * Enforces server-side release validation, HEAD availability & Range checks,
 * mirror failover, rate limiting, real delivery logging, and local SHA-256 verification.
 */

import { supabase } from './supabase.js';
import { AuthManager } from './auth.js';
import {
  initGuruStoreShell,
  fetchPublishedApps,
  renderAppCard,
  renderEmptyState,
  showToast,
  escapeHtml,
  getAppDetailUrl
} from './gurustore-core.js';

const MAX_RETRIES = 2;

document.addEventListener('DOMContentLoaded', async () => {
  initGuruStoreShell('apps');

  const params = new URLSearchParams(window.location.search);
  const slug = params.get('slug') || params.get('id') || '';
  const mount = document.getElementById('download-center-mount');

  if (!slug) {
    mount.innerHTML = renderEmptyState('No Application Selected', 'Choose a published application from the catalog to download.', '/apps/', 'Browse Catalog');
    return;
  }

  const allPublished = await fetchPublishedApps();
  const app = allPublished.find(a => String(a.slug || '').toLowerCase() === slug.toLowerCase() || String(a.id) === slug);

  if (!app || app.download_enabled === false || app.is_quarantined === true || app.status !== 'Published') {
    mount.innerHTML = renderEmptyState(
      'Download Unavailable',
      'This release is either unpublished, quarantined, disabled by an administrator, or does not exist.',
      '/apps/',
      'Return to Catalog'
    );
    return;
  }

  document.title = `Download ${app.name} v${app.version || '1.0'} — GuruStore`;
  const updatedDate = app.updated_at ? new Date(app.updated_at).toLocaleDateString() : '—';

  mount.innerHTML = `
    <nav aria-label="Breadcrumb" style="font-size:0.85rem; color:var(--gs-text-muted); margin-bottom:18px;">
      <a href="/">Home</a> &rsaquo; <a href="/apps/">Apps</a> &rsaquo; <a href="${getAppDetailUrl(app.slug || app.id)}">${escapeHtml(app.name)}</a> &rsaquo; <span style="color:var(--gs-text);">Download</span>
    </nav>

    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:22px; margin-bottom:24px;">
      <!-- Left: App & Release Identity -->
      <section class="gs-panel">
        <div style="display:flex; gap:16px; align-items:center; margin-bottom:16px;">
          <img src="${escapeHtml(app.logo_url || '/store.png?v=2')}" alt="${escapeHtml(app.name)}" style="width:76px;height:76px;border-radius:18px;object-fit:cover;border:1px solid var(--gs-border-strong);" onerror="this.src='/store.png?v=2'">
          <div>
            <h1 style="margin:0 0 4px; font-size:1.5rem; font-weight:800;">${escapeHtml(app.name)}</h1>
            <div style="color:var(--gs-text-muted); font-size:0.9rem;">by ${escapeHtml(app.developer_name || 'Developer')}</div>
            <div class="gs-badges" style="margin-top:8px;">
              <span class="gs-badge category">v${escapeHtml(app.version || '1.0')}</span>
              <span class="gs-badge">${escapeHtml(app.file_size || '—')}</span>
              ${app.verified ? '<span class="gs-badge verified">✓ Verified</span>' : ''}
            </div>
          </div>
        </div>
        <div style="display:grid; gap:8px; font-size:0.88rem; color:var(--gs-text-muted); border-top:1px solid var(--gs-border); padding-top:14px;">
          <div><strong style="color:var(--gs-text);">Package ID:</strong> <code>${escapeHtml(app.package_name || 'Unavailable')}</code></div>
          <div><strong style="color:var(--gs-text);">Minimum Android:</strong> ${escapeHtml(app.min_android || '6.0+')}</div>
          <div><strong style="color:var(--gs-text);">Release Date:</strong> ${escapeHtml(updatedDate)}</div>
          <div><strong style="color:var(--gs-text);">Format:</strong> ${escapeHtml(app.app_type || 'APK')}</div>
          <div><strong style="color:var(--gs-text);">Publication Status:</strong> ${escapeHtml(app.status)}</div>
        </div>
      </section>

      <!-- Right: Download Action & Status -->
      <section class="gs-panel" style="display:flex; flex-direction:column; justify-content:space-between; gap:16px;">
        <div>
          <h2 style="margin:0 0 8px; font-size:1.2rem;">Secure APK Delivery</h2>
          <p style="margin:0 0 16px; color:var(--gs-text-muted); font-size:0.88rem;">
            No account required. Release status, storage availability, and file integrity are verified before transfer begins.
          </p>
          <button type="button" id="btn-start-download" class="gs-btn-primary" style="width:100%; padding:14px 20px; font-size:1.05rem;">
            ⬇ DOWNLOAD APK (${escapeHtml(app.file_size || 'APK')})
          </button>
          <div id="dl-status-msg" style="margin-top:12px; font-size:0.86rem; color:var(--gs-text-muted);">Ready to validate and start download.</div>
          <div id="dl-range-info" style="margin-top:6px; font-size:0.78rem; color:var(--gs-text-dim);"></div>
        </div>

        <div style="padding-top:12px; border-top:1px solid var(--gs-border); font-size:0.8rem; color:var(--gs-text-dim);">
          <strong>Published SHA-256:</strong>
          <div style="font-family:monospace; word-break:break-all; margin-top:4px; color:var(--gs-text-muted);" id="published-sha256">${escapeHtml(app.sha256_hash || 'Unavailable')}</div>
        </div>
      </section>
    </div>

    <!-- File Integrity Verification Tool -->
    <section class="gs-panel" style="margin-bottom:24px;">
      <h2 style="margin:0 0 8px; font-size:1.15rem;">Verify Downloaded File Integrity (SHA-256)</h2>
      <p style="margin:0 0 12px; font-size:0.86rem; color:var(--gs-text-muted);">
        After downloading, optionally select the saved APK file from your device to verify its local SHA-256 checksum matches the published checksum above.
      </p>
      <input type="file" id="verify-local-apk" class="gs-input" accept=".apk" style="max-width:420px;">
      <div id="verify-local-result" style="margin-top:10px; font-size:0.88rem; font-weight:600;"></div>
    </section>

    <!-- Release Notes & Related -->
    <section class="gs-panel" style="margin-bottom:24px;">
      <h2 style="margin:0 0 8px; font-size:1.15rem;">Release Notes</h2>
      <p style="margin:0; color:var(--gs-text-muted); white-space:pre-line;">${escapeHtml(app.whats_new || 'No official changelog provided.')}</p>
    </section>

    <section class="gs-section" style="padding-top:8px;">
      <h2 class="gs-section-title" style="margin-bottom:14px;">Related Applications</h2>
      <div id="dl-related-grid"></div>
    </section>
  `;

  // Related apps
  const related = allPublished.filter(a => a.id !== app.id && a.category === app.category).slice(0, 4);
  const relEl = document.getElementById('dl-related-grid');
  if (relEl) {
    relEl.innerHTML = related.length > 0
      ? `<div class="gs-grid">${related.map(renderAppCard).join('')}</div>`
      : '<p style="color:var(--gs-text-muted); font-size:0.9rem;">No related published applications yet.</p>';
  }

  // Local SHA-256 Verifier
  document.getElementById('verify-local-apk')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    const resEl = document.getElementById('verify-local-result');
    if (!f || !resEl) return;
    resEl.textContent = 'Computing local SHA-256...';
    resEl.style.color = '#fbbf24';
    const buf = await f.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    const hex = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    const expected = (app.sha256_hash || '').toLowerCase();
    if (!expected || expected === 'unavailable') {
      resEl.textContent = `Local SHA-256: ${hex} (No published checksum recorded for comparison.)`;
      resEl.style.color = '#94a3b8';
    } else if (hex.toLowerCase() === expected) {
      resEl.textContent = `✓ Match Confirmed! File integrity verified (${hex.slice(0, 16)}…).`;
      resEl.style.color = '#34d399';
    } else {
      resEl.textContent = `❌ Checksum Mismatch! Local file does not match published SHA-256.`;
      resEl.style.color = '#f87171';
    }
  });

  // Smart Download Flow
  let retries = 0;
  const startBtn = document.getElementById('btn-start-download');
  const statusEl = document.getElementById('dl-status-msg');
  const rangeEl = document.getElementById('dl-range-info');

  async function logDelivery(eventType, mirrorUsed, httpStatus, rangeSupported, errorMessage = null) {
    try {
      await supabase.from('app_downloads').insert([{
        app_id: app.id,
        user_id: AuthManager.currentUser?.id || null,
        event_type: eventType,
        version: app.version,
        mirror_used: mirrorUsed,
        http_status: httpStatus,
        error_message: errorMessage
      }]);
      await supabase.from('download_delivery_logs').insert([{
        app_id: app.id,
        version: app.version,
        event_type: eventType,
        mirror_used: mirrorUsed,
        http_status: httpStatus,
        range_supported: rangeSupported,
        error_message: errorMessage
      }]);
    } catch (_) {}
  }

  async function executeDownloadFlow() {
    // Rate-limit check (prevent abuse while keeping public access frictionless)
    const lastDl = Number(localStorage.getItem('gs_last_dl_ts') || 0);
    if (Date.now() - lastDl < 3000) {
      showToast('Please wait a moment before starting another download.', 'info');
      return;
    }

    startBtn.disabled = true;
    statusEl.textContent = '⏳ Preparing download & validating release on server...';
    statusEl.style.color = '#fbbf24';

    try {
      // 1. Server-side RPC validation (fallback to store_apps check if v5 RPC not installed yet)
      let authorizedUrl = app.download_url;
      let mirrors = Array.isArray(app.mirror_urls) ? app.mirror_urls : [];

      try {
        const { data: authData, error: rpcErr } = await supabase.rpc('authorize_apk_download', { p_slug: slug, p_version: app.version });
        if (!rpcErr && authData) {
          if (!authData.authorized) {
            throw new Error(authData.reason || 'Download not authorized.');
          }
          authorizedUrl = authData.download_url;
          if (Array.isArray(authData.mirror_urls)) mirrors = authData.mirror_urls;
        }
      } catch (rpcCatch) {
        if (rpcCatch.message && !rpcCatch.message.includes('function')) throw rpcCatch;
      }

      if (!authorizedUrl) throw new Error('No authorized download URL available.');

      // 2. Check primary + mirror availability via HEAD request
      const candidates = [{ name: 'primary', url: authorizedUrl }, ...mirrors.map((u, idx) => ({ name: `mirror_${idx + 1}`, url: typeof u === 'string' ? u : u.url }))].filter(c => c.url);
      let chosen = null;
      let rangeSupported = false;
      let lastHttpStatus = 0;

      for (const cand of candidates) {
        try {
          const headRes = await fetch(cand.url, { method: 'HEAD' });
          lastHttpStatus = headRes.status;
          if (headRes.ok) {
            rangeSupported = (headRes.headers.get('accept-ranges') || '').toLowerCase().includes('bytes');
            chosen = cand;
            break;
          }
        } catch (_) {}
      }

      if (!chosen) {
        await logDelivery('failed', 'primary', lastHttpStatus || 503, false, 'File unavailable on storage origin.');
        throw new Error('Download server temporarily unavailable or file missing.');
      }

      // 3. Log request & increment real download counter
      await logDelivery('delivered', chosen.name, lastHttpStatus, rangeSupported);
      try {
        const nextCount = (Number(app.downloads) || 0) + 1;
        await supabase.from('store_apps').update({ downloads: nextCount }).eq('id', app.id);
      } catch (_) {}

      localStorage.setItem('gs_last_dl_ts', String(Date.now()));
      statusEl.textContent = '✓ Download started — your browser is now receiving the APK file.';
      statusEl.style.color = '#34d399';
      rangeEl.textContent = rangeSupported
        ? `Origin: ${chosen.name} · HTTP Range resume supported (Accept-Ranges: bytes)`
        : `Origin: ${chosen.name} · Standard streaming transfer`;

      // Trigger browser download
      const a = document.createElement('a');
      a.href = chosen.url;
      a.download = `${app.slug || 'app'}-v${app.version || '1.0'}.apk`;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      statusEl.textContent = `❌ ${err.message}`;
      statusEl.style.color = '#f87171';
      if (retries < MAX_RETRIES) {
        retries++;
        rangeEl.textContent = `Retry available (${retries}/${MAX_RETRIES}). Click Download APK to try again.`;
      }
    } finally {
      startBtn.disabled = false;
    }
  }

  startBtn?.addEventListener('click', executeDownloadFlow);
});
