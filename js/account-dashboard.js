/**
 * account-dashboard.js — GuruStore User Dashboard & Developer Center
 * 10 sections: Overview, My Profile, My Applications, Upload New APK,
 * Submission History, Download History, Reviews, Notifications, Security, Account Settings.
 */

import { supabase } from './supabase.js';
import { AuthManager } from './auth.js';
import { initGuruStoreShell, escapeHtml, getAppDetailUrl } from './gurustore-core.js';

let currentUser = null;
let myApps = [];
let myDownloads = [];
let myReviews = [];
let myNotifications = [];

document.addEventListener('DOMContentLoaded', async () => {
  initGuruStoreShell('account');
  setupTabs();

  const { data: { session } } = await supabase.auth.getSession();
  if (!session || !session.user) {
    document.getElementById('account-auth-gate').style.display = 'block';
    document.getElementById('account-shell').style.display = 'none';
    return;
  }

  currentUser = session.user;
  document.getElementById('account-auth-gate').style.display = 'none';
  document.getElementById('account-shell').style.display = 'grid';

  await loadDashboardData();
  renderAllSections();
});

function setupTabs() {
  document.querySelectorAll('.acc-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.accTab;
      document.querySelectorAll('.acc-tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.acc-pane').forEach(p => { p.style.display = 'none'; });
      btn.classList.add('active');
      const pane = document.getElementById(`acc-${target}`);
      if (pane) pane.style.display = 'block';
    });
  });
}

async function loadDashboardData() {
  try {
    const [appsRes, dlRes, revRes, notifRes] = await Promise.allSettled([
      supabase.from('store_apps').select('*').eq('owner_id', currentUser.id).order('created_at', { ascending: false }),
      supabase.from('app_downloads').select('*, store_apps(name, slug, version)').eq('user_id', currentUser.id).order('downloaded_at', { ascending: false }),
      supabase.from('app_reviews').select('*, store_apps(name, slug)').eq('user_id', currentUser.id).order('created_at', { ascending: false }),
      supabase.from('user_notifications').select('*').eq('user_id', currentUser.id).order('created_at', { ascending: false })
    ]);

    if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value.data)) myApps = appsRes.value.data;
    if (dlRes.status === 'fulfilled' && Array.isArray(dlRes.value.data)) myDownloads = dlRes.value.data;
    if (revRes.status === 'fulfilled' && Array.isArray(revRes.value.data)) myReviews = revRes.value.data;
    if (notifRes.status === 'fulfilled' && Array.isArray(notifRes.value.data)) myNotifications = notifRes.value.data;
  } catch (_) {}
}

function renderAllSections() {
  const approved = myApps.filter(a => a.status === 'Published' || a.status === 'Approved').length;
  const pending = myApps.filter(a => ['Submitted', 'Under Review', 'Security Check Pending'].includes(a.status)).length;
  const rejected = myApps.filter(a => ['Rejected', 'Quarantined', 'Suspended'].includes(a.status)).length;
  const totalDls = myApps.reduce((acc, a) => acc + (Number(a.downloads) || 0), 0);

  // 1. Overview
  document.getElementById('acc-overview-stats').innerHTML = `
    <div class="gs-panel"><div style="color:var(--gs-text-muted);font-size:0.82rem;">Account Created</div><div style="font-size:1.15rem;font-weight:800;">${currentUser.created_at ? new Date(currentUser.created_at).toLocaleDateString() : 'Active'}</div></div>
    <div class="gs-panel"><div style="color:var(--gs-text-muted);font-size:0.82rem;">Total Submitted</div><div style="font-size:1.4rem;font-weight:800;">${myApps.length}</div></div>
    <div class="gs-panel"><div style="color:var(--gs-text-muted);font-size:0.82rem;">Approved</div><div style="font-size:1.4rem;font-weight:800;color:#34d399;">${approved}</div></div>
    <div class="gs-panel"><div style="color:var(--gs-text-muted);font-size:0.82rem;">Pending Review</div><div style="font-size:1.4rem;font-weight:800;color:#fbbf24;">${pending}</div></div>
    <div class="gs-panel"><div style="color:var(--gs-text-muted);font-size:0.82rem;">Rejected / Quarantined</div><div style="font-size:1.4rem;font-weight:800;color:#f87171;">${rejected}</div></div>
    <div class="gs-panel"><div style="color:var(--gs-text-muted);font-size:0.82rem;">Published Downloads</div><div style="font-size:1.4rem;font-weight:800;color:#38bdf8;">${totalDls.toLocaleString()}</div></div>
  `;

  // 2. Profile
  const prof = AuthManager.currentProfile || {};
  document.getElementById('acc-profile-card').innerHTML = `
    <div style="display:flex; flex-wrap:wrap; gap:18px; align-items:center;">
      <img src="${escapeHtml(prof.avatar_url || currentUser.user_metadata?.avatar_url || '/logo.png')}" alt="Profile avatar" style="width:76px;height:76px;border-radius:50%;object-fit:cover;border:2px solid var(--gs-accent);" onerror="this.src='/logo.png'">
      <div>
        <h3 style="margin:0 0 4px;">${escapeHtml(prof.display_name || currentUser.email?.split('@')[0] || 'Developer')} ${prof.golden_tick ? '<span class="gs-badge verified">✓ Verified Developer</span>' : ''}</h3>
        <div style="color:var(--gs-text-muted);font-size:0.88rem;">${escapeHtml(currentUser.email || '')}</div>
        <div style="color:var(--gs-text-dim);font-size:0.82rem;margin-top:4px;">${escapeHtml(prof.bio || 'No developer bio added yet.')}</div>
      </div>
    </div>
    <div style="margin-top:16px;"><a href="/settings.html" class="gs-btn-outline">Edit Profile in Settings &rarr;</a></div>
  `;

  // 3. My Applications
  const appsListEl = document.getElementById('acc-my-apps-list');
  if (myApps.length === 0) {
    appsListEl.innerHTML = `<div class="gs-empty-state"><h3>No Applications Submitted Yet</h3><p>Submit your first Android APK (up to 50 MB) for review.</p><a href="/upload/" class="gs-btn-primary">Upload New APK</a></div>`;
  } else {
    appsListEl.innerHTML = myApps.map(a => `
      <div class="gs-panel" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:14px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <img src="${escapeHtml(a.logo_url || '/store.png')}" alt="" style="width:48px;height:48px;border-radius:12px;object-fit:cover;" onerror="this.src='/store.png'">
          <div>
            <div style="font-weight:700;">${escapeHtml(a.name)} <span class="gs-badge">v${escapeHtml(a.version || '1.0')}</span></div>
            <div style="font-size:0.82rem;color:var(--gs-text-muted);">Status: <strong>${escapeHtml(a.status)}</strong> &middot; ${Number(a.downloads || 0).toLocaleString()} DLs &middot; Updated ${a.updated_at ? new Date(a.updated_at).toLocaleDateString() : '—'}</div>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${a.status === 'Published' ? `<a href="${getAppDetailUrl(a.slug || a.id)}" class="gs-btn-outline" style="padding:6px 12px;font-size:0.8rem;">View</a>` : ''}
          <a href="/upload/" class="gs-btn-outline" style="padding:6px 12px;font-size:0.8rem;">Submit New Version</a>
        </div>
      </div>
    `).join('');
  }

  // 5. Submission History
  document.getElementById('acc-submissions-list').innerHTML = myApps.length === 0
    ? '<p style="color:var(--gs-text-muted);">No submission records yet.</p>'
    : myApps.map(a => `
      <div style="padding:12px; border:1px solid var(--gs-border); border-radius:10px; background:var(--gs-bg);">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <strong>${escapeHtml(a.name)} (v${escapeHtml(a.version || '1.0')})</strong>
          <span class="gs-badge">${escapeHtml(a.status)}</span>
        </div>
        <div style="font-size:0.82rem;color:var(--gs-text-muted);margin-top:4px;">Ref: ${escapeHtml(a.submission_ref || a.id)} &middot; Scan: ${escapeHtml(a.scan_status || 'Pending')}</div>
        ${a.rejection_reason ? `<div style="font-size:0.82rem;color:#fca5a5;margin-top:4px;">Reason: ${escapeHtml(a.rejection_reason)}</div>` : ''}
      </div>
    `).join('');

  // 6. Download History
  document.getElementById('acc-downloads-list').innerHTML = myDownloads.length === 0
    ? '<p style="color:var(--gs-text-muted);">No download history recorded for your account yet.</p>'
    : myDownloads.map(d => `
      <div style="padding:10px 12px; border:1px solid var(--gs-border); border-radius:10px; background:var(--gs-bg); display:flex; justify-content:space-between; align-items:center;">
        <span>${escapeHtml(d.store_apps?.name || 'Application')} <small style="color:var(--gs-text-dim);">v${escapeHtml(d.store_apps?.version || '')}</small></span>
        <span style="font-size:0.8rem;color:var(--gs-text-muted);">${d.downloaded_at ? new Date(d.downloaded_at).toLocaleString() : ''}</span>
      </div>
    `).join('');

  // 7. Reviews
  document.getElementById('acc-reviews-list').innerHTML = myReviews.length === 0
    ? '<p style="color:var(--gs-text-muted);">You have not posted any reviews yet.</p>'
    : myReviews.map(r => `
      <div style="padding:12px; border:1px solid var(--gs-border); border-radius:10px; background:var(--gs-bg);">
        <div style="display:flex;justify-content:space-between;">
          <strong>${escapeHtml(r.store_apps?.name || 'App')}</strong>
          <span style="color:var(--gs-amber);">${'★'.repeat(Number(r.rating) || 5)}</span>
        </div>
        <p style="margin:6px 0 0;color:var(--gs-text-muted);font-size:0.88rem;">${escapeHtml(r.comment)}</p>
      </div>
    `).join('');

  // 8. Notifications
  document.getElementById('acc-notifications-list').innerHTML = myNotifications.length === 0
    ? '<p style="color:var(--gs-text-muted);">No notifications yet.</p>'
    : myNotifications.map(n => `
      <div style="padding:12px; border:1px solid var(--gs-border); border-radius:10px; background:var(--gs-bg);">
        <div style="font-weight:700;">${escapeHtml(n.title)}</div>
        <div style="font-size:0.86rem;color:var(--gs-text-muted);margin-top:4px;">${escapeHtml(n.message)}</div>
      </div>
    `).join('');

  // 9. Logout handler
  document.getElementById('acc-logout-btn')?.addEventListener('click', async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  });
}
