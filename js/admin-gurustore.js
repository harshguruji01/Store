/**
 * admin-gurustore.js — Integrated GURUSTORE MANAGEMENT Module for admin.html
 * Preserves all existing admin.html tabs & authentication while providing full
 * 17-section GuruStore review, quarantine, security, analytics, and audit management.
 */

(function () {
  'use strict';

  const GS_SECTIONS = [
    { id: 'overview', label: '1. Overview' },
    { id: 'applications', label: '2. Applications' },
    { id: 'submissions', label: '3. APK Submissions' },
    { id: 'pending', label: '4. Pending Reviews' },
    { id: 'approved', label: '5. Approved Applications' },
    { id: 'rejected', label: '6. Rejected Submissions' },
    { id: 'quarantined', label: '7. Quarantined Files' },
    { id: 'categories', label: '8. Categories' },
    { id: 'developers', label: '9. Developers' },
    { id: 'users', label: '10. User Management' },
    { id: 'reviews', label: '11. Reviews & Reports' },
    { id: 'analytics', label: '12. Download Analytics' },
    { id: 'homepage', label: '13. Homepage Management' },
    { id: 'notifications', label: '14. Notifications' },
    { id: 'settings', label: '15. Upload Settings' },
    { id: 'security', label: '16. Security Logs' },
    { id: 'audit', label: '17. Audit History' },
    { id: 'discovery', label: '18. Smart Discovery & Collections' },
    { id: 'intelligence', label: '19. APK Intelligence' },
    { id: 'downloads_mgmt', label: '20. DOWNLOAD MANAGEMENT' }
  ];

  let activeSection = 'overview';
  let appsCache = [];
  let downloadsCache = [];
  let deliveryLogsCache = [];
  let reviewsCache = [];
  let reportsCache = [];
  let collectionsCache = [];
  let analysisCache = [];
  let devVerifCache = [];
  let auditCache = [];

  function getSb() {
    if (window.supabaseClient) return window.supabaseClient;
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      const url = window.SUPABASE_URL || 'https://wumdbpyhpblvgjttsbpv.supabase.co';
      const key = window.SUPABASE_ANON_KEY || 'sb_publishable_xLqKY9N62MXb6ELG-5trig_RlJs_n-l';
      window.supabaseClient = window.supabase.createClient(url, key);
      return window.supabaseClient;
    }
    return null;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function loadAllData() {
    const sb = getSb();
    if (!sb) return;
    const [aRes, dRes, dlLogRes, rRes, repRes, colRes, anRes, dvRes, lRes] = await Promise.allSettled([
      sb.from('store_apps').select('*').order('created_at', { ascending: false }),
      sb.from('app_downloads').select('*').order('downloaded_at', { ascending: false }).limit(200),
      sb.from('download_delivery_logs').select('*').order('created_at', { ascending: false }).limit(200),
      sb.from('app_reviews').select('*').order('created_at', { ascending: false }).limit(200),
      sb.from('app_reports').select('*').order('created_at', { ascending: false }).limit(200),
      sb.from('store_collections').select('*').order('updated_at', { ascending: false }),
      sb.from('apk_analysis_reports').select('*').order('created_at', { ascending: false }).limit(200),
      sb.from('developer_verifications').select('*').order('created_at', { ascending: false }).limit(200),
      sb.from('store_audit_logs').select('*').order('created_at', { ascending: false }).limit(200)
    ]);
    if (aRes.status === 'fulfilled' && Array.isArray(aRes.value.data)) appsCache = aRes.value.data;
    if (dRes.status === 'fulfilled' && Array.isArray(dRes.value.data)) downloadsCache = dRes.value.data;
    if (dlLogRes.status === 'fulfilled' && Array.isArray(dlLogRes.value.data)) deliveryLogsCache = dlLogRes.value.data;
    if (rRes.status === 'fulfilled' && Array.isArray(rRes.value.data)) reviewsCache = rRes.value.data;
    if (repRes.status === 'fulfilled' && Array.isArray(repRes.value.data)) reportsCache = repRes.value.data;
    if (colRes.status === 'fulfilled' && Array.isArray(colRes.value.data)) collectionsCache = colRes.value.data;
    if (anRes.status === 'fulfilled' && Array.isArray(anRes.value.data)) analysisCache = anRes.value.data;
    if (dvRes.status === 'fulfilled' && Array.isArray(dvRes.value.data)) devVerifCache = dvRes.value.data;
    if (lRes.status === 'fulfilled' && Array.isArray(lRes.value.data)) auditCache = lRes.value.data;
  }

  async function logAudit(action, targetType, targetId, severity = 'info', details = {}) {
    const sb = getSb();
    if (!sb) return;
    try {
      await sb.from('store_audit_logs').insert([{
        actor_email: sessionStorage.getItem('admin_apk_email') || 'harshguruji01@gmail.com',
        action,
        target_type: targetType,
        target_id: String(targetId || ''),
        severity,
        details
      }]);
    } catch (_) {}
  }

  async function notifyOwner(app, title, message, type = 'info') {
    const sb = getSb();
    if (!sb || !app?.owner_id) return;
    try {
      await sb.from('user_notifications').insert([{
        user_id: app.owner_id,
        title,
        message,
        type
      }]);
    } catch (_) {}
  }

  window.gsReviewAction = async function (appId, decision) {
    const sb = getSb();
    if (!sb) return;
    const app = appsCache.find(a => a.id === appId);
    if (!app) return;

    let updates = {};
    let auditAction = decision;

    if (decision === 'approve') {
      let publicDownloadUrl = app.download_url;
      // If file is in apk-files/quarantine/..., get public URL or move reference
      if (!publicDownloadUrl && app.apk_storage_path) {
        const [bucket, path] = app.apk_storage_path.includes(':')
          ? app.apk_storage_path.split(':')
          : ['apk-files', app.apk_storage_path];
        publicDownloadUrl = sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
      }
      updates = {
        status: 'Published',
        is_quarantined: false,
        scan_status: 'Passed',
        scan_timestamp: new Date().toISOString(),
        download_url: publicDownloadUrl,
        published_at: new Date().toISOString(),
        rejection_reason: null
      };
      await notifyOwner(app, 'Application Approved', `${app.name} has been approved and published on GuruStore.`, 'success');
    } else if (decision === 'reject') {
      const reason = window.prompt('Enter rejection reason (required):');
      if (!reason || !reason.trim()) {
        alert('A rejection reason is required.');
        return;
      }
      updates = {
        status: 'Rejected',
        is_quarantined: true,
        download_url: null,
        rejection_reason: reason.trim()
      };
      await notifyOwner(app, 'Submission Rejected', `${app.name} was rejected: ${reason.trim()}`, 'error');
    } else if (decision === 'request_changes') {
      const notes = window.prompt('Describe the corrections requested:');
      if (!notes || !notes.trim()) return;
      updates = {
        status: 'Under Review',
        reviewer_notes: notes.trim()
      };
      await notifyOwner(app, 'Corrections Requested', `Reviewer requested updates for ${app.name}: ${notes.trim()}`, 'warning');
    } else if (decision === 'quarantine') {
      updates = {
        status: 'Quarantined',
        is_quarantined: true,
        scan_status: 'Failed',
        download_url: null
      };
      await notifyOwner(app, 'File Quarantined', `${app.name} has been quarantined for security review.`, 'error');
    } else if (decision === 'unpublish') {
      updates = { status: 'Suspended', download_url: null };
    } else if (decision === 'delete') {
      if (!window.confirm(`Permanently delete ${app.name} from GuruStore?`)) return;
      await sb.from('store_apps').delete().eq('id', appId);
      await logAudit('delete_app', 'store_apps', appId, 'warning', { name: app.name });
      if (typeof window.syncStoreSitemap === 'function') {
        try { await window.syncStoreSitemap(sb); } catch (_) {}
      }
      await refreshAndRender();
      return;
    }

    const { error } = await sb.from('store_apps').update(updates).eq('id', appId);
    if (error) {
      alert('Update failed: ' + error.message);
      return;
    }
    await logAudit(auditAction, 'store_apps', appId, decision === 'quarantine' ? 'critical' : 'info', { name: app.name, updates });
    if (typeof window.syncStoreSitemap === 'function') {
      try { await window.syncStoreSitemap(sb); } catch (_) {}
    }
    await refreshAndRender();
  };

  function renderSectionBody() {
    const body = document.getElementById('gs-mgmt-content');
    if (!body) return;

    const total = appsCache.length;
    const published = appsCache.filter(a => a.status === 'Published' && !a.is_quarantined).length;
    const pending = appsCache.filter(a => ['Submitted', 'Under Review', 'Security Check Pending'].includes(a.status)).length;
    const rejected = appsCache.filter(a => a.status === 'Rejected').length;
    const quarantined = appsCache.filter(a => a.is_quarantined || a.status === 'Quarantined').length;
    const totalDls = appsCache.reduce((s, a) => s + (Number(a.downloads) || 0), 0);

    const renderAppRows = (list) => {
      if (list.length === 0) {
        return `<tr><td colspan="6" style="text-align:center; padding:2rem; color:#94a3b8;">No records in this queue (0 items).</td></tr>`;
      }
      return list.map(a => `
        <tr>
          <td>
            <div style="font-weight:700;">${esc(a.name)}</div>
            <div style="font-size:0.75rem; color:#94a3b8;">${esc(a.package_name || a.slug)} &middot; ${esc(a.developer_name || 'Developer')}</div>
          </td>
          <td>${esc(a.category || '')}</td>
          <td>v${esc(a.version || '1.0')} &middot; ${esc(a.file_size || '—')}</td>
          <td style="font-family:monospace; font-size:0.75rem;">${a.sha256_hash ? esc(a.sha256_hash.slice(0, 12)) + '…' : '—'}</td>
          <td><span class="badge">${esc(a.status || 'Submitted')}</span></td>
          <td style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn-action-primary" style="padding:4px 8px;font-size:0.75rem;" onclick="gsReviewAction('${a.id}','approve')">Approve</button>
            <button type="button" class="btn-action-secondary" style="padding:4px 8px;font-size:0.75rem;" onclick="gsReviewAction('${a.id}','request_changes')">Changes</button>
            <button type="button" class="btn-action-danger" style="padding:4px 8px;font-size:0.75rem;" onclick="gsReviewAction('${a.id}','reject')">Reject</button>
            <button type="button" class="btn-action-danger" style="padding:4px 8px;font-size:0.75rem;" onclick="gsReviewAction('${a.id}','quarantine')">Quarantine</button>
            <button type="button" class="btn-action-danger" style="padding:4px 8px;font-size:0.75rem;" onclick="gsReviewAction('${a.id}','delete')">Delete</button>
          </td>
        </tr>
      `).join('');
    };

    switch (activeSection) {
      case 'overview':
        body.innerHTML = `
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:12px; margin-bottom:18px;">
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Total Applications</div><div style="font-size:1.5rem;font-weight:800;">${total}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Published</div><div style="font-size:1.5rem;font-weight:800;color:#34d399;">${published}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Pending Reviews</div><div style="font-size:1.5rem;font-weight:800;color:#fbbf24;">${pending}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Rejected</div><div style="font-size:1.5rem;font-weight:800;color:#f87171;">${rejected}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Quarantined</div><div style="font-size:1.5rem;font-weight:800;color:#f87171;">${quarantined}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Total Downloads</div><div style="font-size:1.5rem;font-weight:800;color:#38bdf8;">${totalDls.toLocaleString()}</div></div>
          </div>
          <div class="master-table-card" style="padding:16px;">
            <h4 style="margin:0 0 8px;">Review Workflow</h4>
            <p style="margin:0; color:#94a3b8; font-size:0.86rem;">Upload &rarr; Validation (&gt;0 B to 50 MB, PK\\x03\\x04, AndroidManifest.xml) &rarr; Quarantine &rarr; Security Scan &rarr; Human Review &rarr; Approval &rarr; Publication.</p>
          </div>
        `;
        break;

      case 'applications':
      case 'submissions':
      case 'pending':
      case 'approved':
      case 'rejected':
      case 'quarantined': {
        let filtered = appsCache;
        if (activeSection === 'pending') filtered = appsCache.filter(a => ['Submitted', 'Under Review', 'Security Check Pending'].includes(a.status));
        if (activeSection === 'approved') filtered = appsCache.filter(a => a.status === 'Published' || a.status === 'Approved');
        if (activeSection === 'rejected') filtered = appsCache.filter(a => a.status === 'Rejected');
        if (activeSection === 'quarantined') filtered = appsCache.filter(a => a.is_quarantined || a.status === 'Quarantined');
        body.innerHTML = `
          <div class="master-table-card">
            <table class="master-table">
              <thead><tr><th>App / Package</th><th>Category</th><th>Version / Size</th><th>SHA-256</th><th>Status</th><th>Review Actions</th></tr></thead>
              <tbody>${renderAppRows(filtered)}</tbody>
            </table>
          </div>
        `;
        break;
      }

      case 'reviews':
        body.innerHTML = `
          <div class="master-table-card" style="margin-bottom:16px;">
            <h4 style="padding:14px 14px 0; margin:0;">User Application Reports (${reportsCache.length})</h4>
            <table class="master-table">
              <thead><tr><th>App</th><th>Reason</th><th>Explanation</th><th>Status</th><th>Moderation</th></tr></thead>
              <tbody>
                ${reportsCache.length === 0
                  ? '<tr><td colspan="5" style="text-align:center;padding:1.5rem;color:#94a3b8;">No application reports submitted.</td></tr>'
                  : reportsCache.map(rep => `
                    <tr>
                      <td>${esc(rep.app_name || rep.app_id)}</td>
                      <td>${esc(rep.reason)}</td>
                      <td>${esc(rep.explanation || '—')}</td>
                      <td><span class="badge">${esc(rep.status)}</span></td>
                      <td style="display:flex;gap:6px;">
                        <button type="button" class="btn-action-secondary gs-rep-act" data-id="${rep.id}" data-st="Investigating" style="padding:4px 8px;font-size:0.75rem;">Investigate</button>
                        <button type="button" class="btn-action-primary gs-rep-act" data-id="${rep.id}" data-st="Resolved" style="padding:4px 8px;font-size:0.75rem;">Resolve</button>
                        <button type="button" class="btn-action-danger gs-rep-act" data-id="${rep.id}" data-st="Dismissed" style="padding:4px 8px;font-size:0.75rem;">Dismiss</button>
                      </td>
                    </tr>
                  `).join('')
                }
              </tbody>
            </table>
          </div>
          <div class="master-table-card">
            <h4 style="padding:14px 14px 0; margin:0;">User Reviews (${reviewsCache.length})</h4>
            <table class="master-table">
              <thead><tr><th>Author</th><th>Rating</th><th>Comment</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                ${reviewsCache.length === 0
                  ? '<tr><td colspan="5" style="text-align:center;padding:1.5rem;color:#94a3b8;">No user reviews recorded yet.</td></tr>'
                  : reviewsCache.map(r => `<tr><td>${esc(r.author_name)}</td><td>${'★'.repeat(Number(r.rating) || 5)}</td><td>${esc(r.comment)}</td><td>${esc(r.status)}</td><td>${r.created_at ? new Date(r.created_at).toLocaleDateString() : ''}</td></tr>`).join('')
                }
              </tbody>
            </table>
          </div>
        `;
        setTimeout(() => {
          body.querySelectorAll('.gs-rep-act').forEach(btn => {
            btn.addEventListener('click', async () => {
              const sb = getSb();
              await sb.from('app_reports').update({ status: btn.dataset.st, updated_at: new Date().toISOString() }).eq('id', btn.dataset.id);
              await logAudit('report_' + btn.dataset.st.toLowerCase(), 'app_reports', btn.dataset.id, 'info', {});
              await refreshAndRender();
            });
          });
        }, 0);
        break;

      case 'intelligence': {
        const totalAnalyzed = analysisCache.length;
        const passedExtractions = analysisCache.filter(x => x.extraction_status === 'Passed').length;
        const failedExtractions = analysisCache.filter(x => x.extraction_status === 'Failed').length;
        const sigFailures = analysisCache.filter(x => x.signature_mismatch || x.signature_status === 'Failed' || x.signature_status === 'Review Required').length;
        body.innerHTML = `
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:12px; margin-bottom:16px;">
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Total APKs Analyzed</div><div style="font-size:1.5rem;font-weight:800;">${totalAnalyzed}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Successful Extractions</div><div style="font-size:1.5rem;font-weight:800;color:#34d399;">${passedExtractions}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Failed Extractions</div><div style="font-size:1.5rem;font-weight:800;color:#f87171;">${failedExtractions}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Signature Flags</div><div style="font-size:1.5rem;font-weight:800;color:#fbbf24;">${sigFailures}</div></div>
          </div>
          <div class="master-table-card">
            <table class="master-table">
              <thead><tr><th>Package (Submitted vs Extracted)</th><th>SDK / ABIs</th><th>Permissions</th><th>Signature &amp; SHA-256</th><th>Extraction</th></tr></thead>
              <tbody>
                ${analysisCache.length === 0
                  ? '<tr><td colspan="5" style="text-align:center;padding:2rem;color:#94a3b8;">No APK intelligence reports recorded yet.</td></tr>'
                  : analysisCache.map(rep => `
                    <tr>
                      <td>
                        <div><strong>${esc(rep.package_name)}</strong></div>
                        <div style="font-size:0.75rem;color:${rep.metadata_mismatch ? '#f87171' : '#94a3b8'};">Extracted: ${esc(rep.extracted_package_name || 'Unavailable')} ${rep.metadata_mismatch ? '(MISMATCH)' : ''}</div>
                      </td>
                      <td style="font-size:0.8rem;">Min ${rep.min_sdk || '—'} / Target ${rep.target_sdk || '—'}<br><span style="color:#94a3b8;">${Array.isArray(rep.supported_abis) ? esc(rep.supported_abis.join(', ')) : '—'}</span></td>
                      <td>${Number(rep.permissions_count) || 0} declared</td>
                      <td style="font-size:0.75rem;font-family:monospace;">${esc(rep.signature_status)} (${esc(rep.signature_scheme || '')})<br>SHA: ${esc((rep.sha256_hash || '').slice(0, 12))}…</td>
                      <td><span class="badge">${esc(rep.extraction_status)}</span></td>
                    </tr>
                  `).join('')
                }
              </tbody>
            </table>
          </div>
        `;
        break;
      }

      case 'downloads_mgmt': {
        const delivered = deliveryLogsCache.filter(x => x.event_type === 'delivered').length;
        const failed = deliveryLogsCache.filter(x => x.event_type === 'failed').length;
        body.innerHTML = `
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:12px; margin-bottom:16px;">
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Download Events</div><div style="font-size:1.5rem;font-weight:800;">${downloadsCache.length}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Successful Deliveries</div><div style="font-size:1.5rem;font-weight:800;color:#34d399;">${delivered}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Delivery Failures</div><div style="font-size:1.5rem;font-weight:800;color:#f87171;">${failed}</div></div>
            <div class="master-table-card" style="padding:14px;"><div style="color:#94a3b8;font-size:0.8rem;">Cumulative App DLs</div><div style="font-size:1.5rem;font-weight:800;color:#38bdf8;">${totalDls.toLocaleString()}</div></div>
          </div>

          <div class="master-table-card" style="margin-bottom:16px;">
            <h4 style="padding:14px 14px 0; margin:0;">Release Download Controls</h4>
            <table class="master-table">
              <thead><tr><th>Application</th><th>Version</th><th>Downloads</th><th>Download Status</th><th>Toggle</th></tr></thead>
              <tbody>
                ${appsCache.length === 0
                  ? '<tr><td colspan="5" style="text-align:center;padding:1.5rem;color:#94a3b8;">No applications in store.</td></tr>'
                  : appsCache.map(a => `
                    <tr>
                      <td>${esc(a.name)}</td>
                      <td>v${esc(a.version || '1.0')}</td>
                      <td>${(Number(a.downloads) || 0).toLocaleString()}</td>
                      <td><span class="badge">${a.download_enabled === false ? 'Disabled' : 'Enabled'}</span></td>
                      <td>
                        <button type="button" class="btn-action-secondary gs-dl-toggle" data-id="${a.id}" data-cur="${a.download_enabled === false ? 'false' : 'true'}" style="padding:4px 10px;font-size:0.75rem;">
                          ${a.download_enabled === false ? 'Enable Downloads' : 'Disable Downloads'}
                        </button>
                      </td>
                    </tr>
                  `).join('')
                }
              </tbody>
            </table>
          </div>

          <div class="master-table-card">
            <h4 style="padding:14px 14px 0; margin:0;">Delivery &amp; Mirror Logs</h4>
            <table class="master-table">
              <thead><tr><th>Timestamp</th><th>Event</th><th>Mirror</th><th>HTTP</th><th>Range</th><th>Error</th></tr></thead>
              <tbody>
                ${deliveryLogsCache.length === 0
                  ? '<tr><td colspan="6" style="text-align:center;padding:1.5rem;color:#94a3b8;">No delivery logs recorded yet.</td></tr>'
                  : deliveryLogsCache.map(l => `<tr><td>${l.created_at ? new Date(l.created_at).toLocaleString() : ''}</td><td>${esc(l.event_type)}</td><td>${esc(l.mirror_used)}</td><td>${l.http_status || '—'}</td><td>${l.range_supported ? 'Yes' : 'No'}</td><td>${esc(l.error_message || '—')}</td></tr>`).join('')
                }
              </tbody>
            </table>
          </div>
        `;
        setTimeout(() => {
          body.querySelectorAll('.gs-dl-toggle').forEach(btn => {
            btn.addEventListener('click', async () => {
              const sb = getSb();
              const next = btn.dataset.cur !== 'true';
              await sb.from('store_apps').update({ download_enabled: next }).eq('id', btn.dataset.id);
              await logAudit(next ? 'enable_downloads' : 'disable_downloads', 'store_apps', btn.dataset.id, 'warning', { download_enabled: next });
              await refreshAndRender();
            });
          });
        }, 0);
        break;
      }

      case 'developers': {
        body.innerHTML = `
          <div class="master-table-card">
            <h4 style="padding:14px 14px 0; margin:0;">Developer Upload Verification Requests (${devVerifCache.length})</h4>
            <table class="master-table">
              <thead><tr><th>Developer / Email</th><th>Website</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                ${devVerifCache.length === 0
                  ? '<tr><td colspan="5" style="text-align:center;padding:2rem;color:#94a3b8;">No developer verification requests yet.</td></tr>'
                  : devVerifCache.map(dv => `
                    <tr>
                      <td><strong>${esc(dv.developer_name)}</strong><br><span style="font-size:0.75rem;color:#94a3b8;">${esc(dv.email)}</span></td>
                      <td>${dv.website ? `<a href="${esc(dv.website)}" target="_blank" rel="noopener" style="color:#38bdf8;">Link</a>` : '—'}</td>
                      <td style="font-size:0.82rem;">${esc(dv.reason)}</td>
                      <td><span class="badge">${esc(dv.status)}</span></td>
                      <td style="display:flex;gap:6px;">
                        <button type="button" class="btn-action-primary gs-dv-act" data-id="${dv.id}" data-uid="${dv.user_id}" data-st="Approved" style="padding:4px 8px;font-size:0.75rem;">Approve</button>
                        <button type="button" class="btn-action-danger gs-dv-act" data-id="${dv.id}" data-uid="${dv.user_id}" data-st="Rejected" style="padding:4px 8px;font-size:0.75rem;">Reject</button>
                      </td>
                    </tr>
                  `).join('')
                }
              </tbody>
            </table>
          </div>
        `;
        setTimeout(() => {
          body.querySelectorAll('.gs-dv-act').forEach(btn => {
            btn.addEventListener('click', async () => {
              const sb = getSb();
              const st = btn.dataset.st;
              let reason = null;
              if (st === 'Rejected') {
                reason = window.prompt('Reason for rejecting developer verification:');
                if (!reason || !reason.trim()) return;
              }
              await sb.from('developer_verifications').update({
                status: st,
                rejection_reason: reason ? reason.trim() : null,
                reviewed_at: new Date().toISOString()
              }).eq('id', btn.dataset.id);

              if (st === 'Approved' && btn.dataset.uid) {
                try {
                  await sb.from('profiles').update({ golden_tick: true }).eq('id', btn.dataset.uid);
                  await sb.from('user_notifications').insert([{
                    user_id: btn.dataset.uid,
                    title: 'Developer Upload Access Approved',
                    message: 'Your developer account is now verified. You can upload APKs on GuruStore.',
                    type: 'success'
                  }]);
                } catch (_) {}
              } else if (st === 'Rejected' && btn.dataset.uid) {
                try {
                  await sb.from('user_notifications').insert([{
                    user_id: btn.dataset.uid,
                    title: 'Developer Verification Rejected',
                    message: `Your developer verification request was rejected: ${reason}`,
                    type: 'error'
                  }]);
                } catch (_) {}
              }
              await logAudit('dev_verification_' + st.toLowerCase(), 'developer_verifications', btn.dataset.id, 'info', { user_id: btn.dataset.uid });
              await refreshAndRender();
            });
          });
        }, 0);
        break;
      }

      case 'discovery':
        body.innerHTML = `
          <div class="master-table-card" style="padding:18px; display:grid; gap:14px;">
            <h4 style="margin:0;">Smart Discovery &amp; Curated Collections</h4>
            <p style="margin:0; color:#94a3b8; font-size:0.86rem;">Manage Explore sections, Application Comparison availability, PWA shell caching, and curated collections (${collectionsCache.length} in DB).</p>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              <a href="/explore/" target="_blank" class="btn-action-secondary">Open /explore/</a>
              <a href="/collections/" target="_blank" class="btn-action-secondary">Open /collections/</a>
              <a href="/compare/" target="_blank" class="btn-action-secondary">Open /compare/</a>
              <a href="/saved/" target="_blank" class="btn-action-secondary">Open /saved/</a>
            </div>
          </div>
        `;
        break;

      case 'analytics':
        body.innerHTML = `
          <div class="master-table-card" style="padding:18px;">
            <h4 style="margin:0 0 10px;">Download Analytics (Real Events)</h4>
            <p style="color:#94a3b8;">Total logged download events: <strong>${downloadsCache.length}</strong> &middot; Cumulative app downloads: <strong>${totalDls.toLocaleString()}</strong></p>
          </div>
        `;
        break;

      case 'security':
      case 'audit':
        body.innerHTML = `
          <div class="master-table-card">
            <table class="master-table">
              <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Severity</th><th>Target</th></tr></thead>
              <tbody>
                ${auditCache.length === 0
                  ? '<tr><td colspan="5" style="text-align:center;padding:2rem;color:#94a3b8;">No security or audit log entries yet.</td></tr>'
                  : auditCache.map(l => `<tr><td>${l.created_at ? new Date(l.created_at).toLocaleString() : ''}</td><td>${esc(l.actor_email)}</td><td>${esc(l.action)}</td><td>${esc(l.severity)}</td><td>${esc(l.target_id)}</td></tr>`).join('')
                }
              </tbody>
            </table>
          </div>
        `;
        break;

      case 'settings':
        body.innerHTML = `
          <div class="master-table-card" style="padding:18px;">
            <h4 style="margin:0 0 10px;">Upload &amp; Quarantine Policy</h4>
            <ul style="color:#94a3b8; line-height:1.8;">
              <li>Maximum APK Upload Size: <strong>50 MB (52,428,800 bytes)</strong></li>
              <li>Empty / Zero-Byte Files: <strong>Automatically Rejected</strong></li>
              <li>Structure Check: <strong>ZIP PK\\x03\\x04 + AndroidManifest.xml</strong></li>
              <li>Quarantine Isolation: <strong>Enabled for all user submissions</strong></li>
            </ul>
          </div>
        `;
        break;

      case 'homepage':
        body.innerHTML = `
          <div class="master-table-card" style="padding:18px; display:grid; gap:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
              <div>
                <h4 style="margin:0 0 4px;">Automatic Sitemap &amp; SEO Sync</h4>
                <p style="color:#94a3b8; margin:0; font-size:0.84rem;">Sitemap automatically regenerates whenever an app is published, updated, or removed.</p>
              </div>
              <button type="button" class="btn-action-primary" id="gs-btn-sync-sitemap">🔄 Regenerate Sitemap Now</button>
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:10px;">
              <input type="text" id="gs-gh-repo" class="gs-input" placeholder="GitHub Repo (e.g. HarshGuruJi/store)" value="${esc(localStorage.getItem('gs_github_repo') || '')}" style="padding:8px 12px; border-radius:8px; border:1px solid rgba(148,163,184,0.25); background:#0b1120; color:#f8fafc;">
              <input type="password" id="gs-gh-pat" class="gs-input" placeholder="GitHub Token (optional auto-commit)" value="${esc(localStorage.getItem('gs_github_pat') || '')}" style="padding:8px 12px; border-radius:8px; border:1px solid rgba(148,163,184,0.25); background:#0b1120; color:#f8fafc;">
              <button type="button" class="btn-action-secondary" id="gs-btn-save-gh">Save Auto-Commit Config</button>
            </div>
            <div id="gs-sitemap-status" style="font-size:0.84rem; color:#38bdf8;"></div>
            <textarea id="gs-sitemap-preview" rows="8" readonly style="width:100%; font-family:monospace; font-size:0.78rem; padding:10px; border-radius:8px; border:1px solid rgba(148,163,184,0.25); background:#060913; color:#cbd5e1;"></textarea>
          </div>
        `;
        setTimeout(async () => {
          const prevEl = document.getElementById('gs-sitemap-preview');
          const stEl = document.getElementById('gs-sitemap-status');
          if (prevEl && typeof window.buildGuruStoreSitemapXml === 'function') {
            prevEl.value = window.buildGuruStoreSitemapXml(appsCache);
          }
          document.getElementById('gs-btn-save-gh')?.addEventListener('click', () => {
            localStorage.setItem('gs_github_repo', document.getElementById('gs-gh-repo')?.value.trim() || '');
            localStorage.setItem('gs_github_pat', document.getElementById('gs-gh-pat')?.value.trim() || '');
            if (stEl) stEl.textContent = '✓ GitHub auto-commit settings saved locally.';
          });
          document.getElementById('gs-btn-sync-sitemap')?.addEventListener('click', async () => {
            if (typeof window.syncStoreSitemap !== 'function') return;
            if (stEl) stEl.textContent = '⏳ Syncing sitemap...';
            const res = await window.syncStoreSitemap(getSb());
            if (prevEl && res.xml) prevEl.value = res.xml;
            if (stEl) stEl.textContent = `✓ Sitemap synced (${res.appCount} published apps). ${res.githubSynced ? 'Committed to GitHub!' : ''} ${res.storageUrl ? 'Live XML: ' + res.storageUrl : ''}`;
          });
        }, 0);
        break;

      default:
        body.innerHTML = `
          <div class="master-table-card" style="padding:18px;">
            <h4 style="margin:0 0 8px;">${esc(GS_SECTIONS.find(s => s.id === activeSection)?.label || 'Module')}</h4>
            <p style="color:#94a3b8; margin:0;">Connected to live Supabase tables (<code>store_apps</code>, <code>store_categories</code>, <code>profiles</code>, <code>user_notifications</code>).</p>
          </div>
        `;
    }
  }

  async function refreshAndRender() {
    await loadAllData();
    renderSectionBody();
  }

  function mountGuruStoreWorkspace() {
    const pane = document.getElementById('pane-store');
    if (!pane || document.getElementById('gs-mgmt-shell')) return;

    const wrapper = document.createElement('div');
    wrapper.id = 'gs-mgmt-shell';
    wrapper.style.marginTop = '22px';
    wrapper.innerHTML = `
      <div style="border-top:1px solid rgba(148,163,184,0.2); padding-top:20px;">
        <div style="font-size:0.78rem; color:#94a3b8; margin-bottom:8px;">Master Admin &rsaquo; GURUSTORE MANAGEMENT &rsaquo; <strong id="gs-mgmt-breadcrumb" style="color:#38bdf8;">1. Overview</strong></div>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <h3 style="margin:0; font-size:1.15rem;">🛡️ GURUSTORE MANAGEMENT — Full Marketplace &amp; Review Console</h3>
          <button type="button" id="gs-mgmt-refresh" class="btn-action-secondary" style="padding:6px 12px;">🔄 Sync Queue</button>
        </div>
        <div id="gs-mgmt-nav" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px;">
          ${GS_SECTIONS.map(s => `<button type="button" class="filter-chip ${s.id === activeSection ? 'active' : ''}" data-gs-sec="${s.id}">${s.label}</button>`).join('')}
        </div>
        <div id="gs-mgmt-content"></div>
      </div>
    `;
    pane.appendChild(wrapper);

    wrapper.querySelectorAll('[data-gs-sec]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSection = btn.dataset.gsSec;
        wrapper.querySelectorAll('[data-gs-sec]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const bc = document.getElementById('gs-mgmt-breadcrumb');
        if (bc) bc.textContent = btn.textContent;
        renderSectionBody();
      });
    });

    document.getElementById('gs-mgmt-refresh')?.addEventListener('click', refreshAndRender);
    refreshAndRender();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountGuruStoreWorkspace);
  } else {
    mountGuruStoreWorkspace();
  }
})();
