/**
 * app-detail-page.js — GuruStore Application Details, Version History, Reviews & Controlled Download
 */

import { supabase } from './supabase.js';
import { AuthManager } from './auth.js';
import {
  initGuruStoreShell,
  fetchPublishedApps,
  renderAppCard,
  renderEmptyState,
  isAppSaved,
  toggleSaveApp,
  toggleCompareApp,
  showToast,
  escapeHtml,
  getAppDetailUrl
} from './gurustore-core.js';
import { classifyPermission, PERMISSION_CATEGORIES } from './apk-analyzer.js';

document.addEventListener('DOMContentLoaded', async () => {
  initGuruStoreShell('apps');

  const params = new URLSearchParams(window.location.search);
  let slug = params.get('slug') || params.get('id') || '';
  if (!slug && window.location.hash) {
    slug = window.location.hash.replace(/^#/, '');
  }

  const mount = document.getElementById('app-detail-mount');
  if (!slug) {
    mount.innerHTML = renderEmptyState('No Application Selected', 'Browse the GuruStore catalog to view application details and downloads.', '/apps/', 'Browse Catalog');
    return;
  }

  const allPublished = await fetchPublishedApps();
  const app = allPublished.find(a => String(a.slug || '').toLowerCase() === slug.toLowerCase() || String(a.id) === slug);

  if (!app) {
    mount.innerHTML = renderEmptyState(
      'Application Not Found or Not Published',
      'This application may have been removed, is pending review, or does not exist in GuruStore.',
      '/apps/',
      'Browse Published Apps'
    );
    return;
  }

  // Dynamic SEO metadata
  const canonicalUrl = `https://store.webguruji.online${getAppDetailUrl(app.slug || app.id)}`;
  document.title = `${app.name} v${app.version || '1.0'} APK — GuruStore`;
  document.querySelector('meta[name="description"]')?.setAttribute('content', app.short_description || app.description || `Download ${app.name} on GuruStore.`);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonicalUrl);

  const isDownloadEligible =
    app.status === 'Published' &&
    app.is_quarantined !== true &&
    app.download_enabled !== false &&
    app.scan_status !== 'Failed' &&
    Boolean(app.download_url) &&
    /^https?:\/\//i.test(app.download_url);

  const updatedDate = app.updated_at ? new Date(app.updated_at).toLocaleDateString() : (app.created_at ? new Date(app.created_at).toLocaleDateString() : 'N/A');
  const screenshots = Array.isArray(app.screenshots) ? app.screenshots.filter(Boolean) : [];
  const features = Array.isArray(app.features) ? app.features.filter(Boolean) : [];
  const permissions = Array.isArray(app.permissions) ? app.permissions.filter(Boolean) : [];

  mount.innerHTML = `
    <nav aria-label="Breadcrumb" style="font-size:0.85rem; color:var(--gs-text-muted); margin-bottom:18px;">
      <a href="/">Home</a> &rsaquo; <a href="/apps/">Apps</a> &rsaquo; <a href="/apps/?category=${encodeURIComponent(app.category || '')}">${escapeHtml(app.category || 'Category')}</a> &rsaquo; <span style="color:var(--gs-text);">${escapeHtml(app.name)}</span>
    </nav>

    <!-- A. Identity & B. Download Section -->
    <section class="gs-panel" style="margin-bottom:24px;">
      <div style="display:flex; flex-wrap:wrap; gap:20px; align-items:flex-start; justify-content:space-between;">
        <div style="display:flex; gap:18px; align-items:center; flex:1; min-width:260px;">
          <img src="${escapeHtml(app.logo_url || '/store.png')}" alt="${escapeHtml(app.name)} icon" style="width:88px; height:88px; border-radius:20px; object-fit:cover; border:1px solid var(--gs-border-strong);" onerror="this.src='/store.png'">
          <div>
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              <h1 style="margin:0; font-size:clamp(1.5rem,3vw,2rem); font-weight:800;">${escapeHtml(app.name)}</h1>
              ${app.verified === true ? '<span class="gs-badge verified">✓ Verified Publisher</span>' : ''}
            </div>
            <div style="color:var(--gs-text-muted); margin:4px 0 10px; font-size:0.95rem;">
              by <a href="/apps/?developer=${encodeURIComponent(app.developer_name || '')}" style="color:var(--gs-cyan); font-weight:600;">${escapeHtml(app.developer_name || 'Developer')}</a>
              &middot; <span>${escapeHtml(app.category || 'Other Applications')}</span>
            </div>
            <div class="gs-badges">
              <span class="gs-badge">v${escapeHtml(app.version || '1.0')}</span>
              <span class="gs-badge">${escapeHtml(app.file_size || '—')}</span>
              <span class="gs-badge">Android ${escapeHtml(app.min_android || '6.0+')}</span>
              <span class="gs-badge">Updated ${escapeHtml(updatedDate)}</span>
              ${app.package_name ? `<span class="gs-badge">${escapeHtml(app.package_name)}</span>` : ''}
            </div>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:10px; min-width:220px;">
          ${isDownloadEligible
            ? `<button type="button" id="btn-download-apk" class="gs-btn-outline" style="border-color:var(--gs-accent); color:var(--gs-accent); padding:12px 24px; font-size:1rem; width:100%;">⬇ Download APK (${escapeHtml(app.file_size || 'APK')})</button>`
            : `<span class="gs-badge" style="background:rgba(239,68,68,0.14); color:#fca5a5; padding:8px 14px;">Download Unavailable (Pending Verification)</span>`
          }
          <div style="font-size:0.8rem; color:var(--gs-text-muted); text-align:right;">
            <span id="detail-dl-count">${(Number(app.downloads) || 0).toLocaleString()}</span> downloads &middot;
            <span id="detail-rating-summary">${Number(app.rating) > 0 ? `★ ${Number(app.rating).toFixed(1)}` : 'No ratings yet'}</span>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end;">
            <button type="button" id="btn-save-app" class="gs-btn-outline" style="padding:6px 12px; font-size:0.8rem;">${isAppSaved(app.slug || app.id) ? '♥ Saved' : '♡ Save'}</button>
            <button type="button" id="btn-compare-app" class="gs-btn-outline" style="padding:6px 12px; font-size:0.8rem;">⇄ Compare</button>
            <button type="button" id="btn-share-app" class="gs-btn-outline" style="padding:6px 12px; font-size:0.8rem;">Share</button>
            <button type="button" id="btn-report-app" class="gs-btn-danger-outline" style="padding:6px 12px; font-size:0.8rem;">Report</button>
          </div>
        </div>
      </div>

      <div style="margin-top:18px; padding-top:16px; border-top:1px solid var(--gs-border); display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; font-size:0.84rem; color:var(--gs-text-muted);">
        <div><strong style="color:var(--gs-text);">Version:</strong> ${escapeHtml(app.version || '1.0')}</div>
        <div><strong style="color:var(--gs-text);">File Size:</strong> ${escapeHtml(app.file_size || '—')}</div>
        <div><strong style="color:var(--gs-text);">Release Date:</strong> ${escapeHtml(updatedDate)}</div>
        <div><strong style="color:var(--gs-text);">SHA-256:</strong> <span style="font-family:monospace; font-size:0.78rem;">${app.sha256_hash ? escapeHtml(app.sha256_hash.slice(0, 16) + '…') : 'Verified on review'}</span></div>
      </div>
      <p style="margin:10px 0 0; font-size:0.78rem; color:var(--gs-text-dim);">
        🛡️ Security Notice: Files on GuruStore undergo structural validation and configured security checks prior to approval. A clean scan is not an absolute guarantee of safety; always verify permissions before installing.
      </p>
    </section>

    <!-- C. Screenshots Gallery -->
    ${screenshots.length > 0 ? `
      <section class="gs-panel" style="margin-bottom:24px;">
        <h2 style="margin:0 0 14px; font-size:1.2rem;">Screenshots</h2>
        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(180px, 1fr)); gap:12px;">
          ${screenshots.map((src, i) => `
            <button type="button" class="gs-ss-btn" data-src="${escapeHtml(src)}" style="padding:0; border:1px solid var(--gs-border); border-radius:12px; overflow:hidden; background:var(--gs-bg);">
              <img src="${escapeHtml(src)}" alt="${escapeHtml(app.name)} screenshot ${i + 1}" style="width:100%; height:260px; object-fit:cover;" loading="lazy">
            </button>
          `).join('')}
        </div>
      </section>
    ` : ''}

    <!-- A/H. Overview & What's New + E. Trust Information Panel (2-Column Desktop Layout) -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:20px; margin-bottom:24px;">
      <section class="gs-panel">
        <h2 style="margin:0 0 12px; font-size:1.2rem;">About ${escapeHtml(app.name)}</h2>
        <p style="color:var(--gs-text-muted); white-space:pre-line; margin:0 0 18px;">${escapeHtml(app.description || app.short_description || 'No detailed description provided.')}</p>

        ${features.length > 0 ? `
          <h3 style="margin:0 0 8px; font-size:1rem;">Key Features</h3>
          <ul style="color:var(--gs-text-muted); padding-left:20px; margin:0 0 18px;">
            ${features.map(f => `<li>${escapeHtml(f)}</li>`).join('')}
          </ul>
        ` : ''}

        <h3 style="margin:0 0 8px; font-size:1rem;">What's New</h3>
        <p style="color:var(--gs-text-muted); white-space:pre-line; margin:0 0 18px;">${escapeHtml(app.whats_new || 'No official changelog provided.')}</p>

        <h3 style="margin:0 0 6px; font-size:0.95rem;">Installation</h3>
        <p style="margin:0; font-size:0.86rem; color:var(--gs-text-muted);">Download the APK, allow installation from trusted sources in Android Settings, and open the package.</p>
      </section>

      <!-- Trust Information Panel -->
      <section class="gs-panel">
        <h2 style="margin:0 0 12px; font-size:1.2rem;">Trust &amp; Verification Panel</h2>
        <div style="display:grid; gap:10px; font-size:0.88rem; margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--gs-border);padding-bottom:6px;"><span>1. Developer Identity</span><span class="gs-badge ${app.verified ? 'verified' : ''}">${app.verified ? 'Verified' : 'Not Available'}</span></div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--gs-border);padding-bottom:6px;"><span>2. Upload Validation</span><span class="gs-badge verified">Passed</span></div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--gs-border);padding-bottom:6px;"><span>3. APK Metadata Validation</span><span class="gs-badge ${app.analysis_status === 'Passed' ? 'verified' : ''}">${escapeHtml(app.analysis_status || 'Not Available')}</span></div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--gs-border);padding-bottom:6px;"><span>4. Security Scan Status</span><span class="gs-badge ${app.scan_status === 'Passed' ? 'verified' : ''}">${escapeHtml(app.scan_status || 'Pending')}</span></div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--gs-border);padding-bottom:6px;"><span>5. Signature Verification</span><span class="gs-badge ${app.signature_verified ? 'verified' : ''}">${app.signature_verified ? 'Verified' : 'Not Available'}</span></div>
          <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--gs-border);padding-bottom:6px;"><span>6. Publication Status</span><span class="gs-badge verified">${escapeHtml(app.status || 'Published')}</span></div>
          <div style="display:flex;justify-content:space-between;"><span>7. Last Review Date</span><span style="color:var(--gs-text-muted);">${escapeHtml(updatedDate)}</span></div>
        </div>
        <p style="margin:0; font-size:0.78rem; color:var(--gs-text-dim); line-height:1.5;">
          Application verification and scanning provide technical information but cannot guarantee that software is completely safe or free from vulnerabilities.
        </p>
      </section>
    </div>

    <!-- B. Android Compatibility & D. File / Signature Integrity -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:20px; margin-bottom:24px;">
      <section class="gs-panel">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px;">
          <h2 style="margin:0; font-size:1.15rem;">Android Compatibility</h2>
          <span class="gs-badge ${app.min_android ? 'verified' : ''}">${app.min_android ? 'Compatible per declared requirements' : 'Compatibility info unavailable'}</span>
        </div>
        <div style="display:grid; gap:8px; font-size:0.88rem; color:var(--gs-text-muted);">
          <div><strong style="color:var(--gs-text);">Minimum Android:</strong> ${escapeHtml(app.min_android || 'Unavailable')}</div>
          <div><strong style="color:var(--gs-text);">Target Android:</strong> ${escapeHtml(app.target_android || 'Unavailable')}</div>
          <div><strong style="color:var(--gs-text);">Supported CPU / ABIs:</strong> ${Array.isArray(app.supported_abis) && app.supported_abis.length ? escapeHtml(app.supported_abis.join(', ')) : 'Unavailable'}</div>
          <div><strong style="color:var(--gs-text);">Package Format:</strong> ${escapeHtml(app.app_type || 'APK')} (${escapeHtml(app.file_size || '—')})</div>
          <div><strong style="color:var(--gs-text);">Metadata Verified:</strong> ${escapeHtml(updatedDate)}</div>
        </div>
        <p style="margin:10px 0 0; font-size:0.76rem; color:var(--gs-text-dim);">Declared Android requirements do not guarantee that an application will work on every device configuration.</p>
      </section>

      <section class="gs-panel">
        <h2 style="margin:0 0 12px; font-size:1.15rem;">File &amp; Signature Integrity</h2>
        <div style="display:grid; gap:8px; font-size:0.86rem; color:var(--gs-text-muted);">
          <div><strong style="color:var(--gs-text);">Package ID:</strong> <code>${escapeHtml(app.package_name || 'Unavailable')}</code></div>
          <div><strong style="color:var(--gs-text);">APK SHA-256:</strong> <code style="word-break:break-all;font-size:0.76rem;">${escapeHtml(app.sha256_hash || 'Unavailable')}</code></div>
          <div><strong style="color:var(--gs-text);">Signing Fingerprint:</strong> <code style="word-break:break-all;font-size:0.76rem;">${escapeHtml(app.signing_fingerprint || 'Unavailable')}</code></div>
          <div><strong style="color:var(--gs-text);">Signature Status:</strong> ${app.signature_verified ? 'Verified' : 'Not Available'}</div>
        </div>
        <p style="margin:10px 0 0; font-size:0.76rem; color:var(--gs-text-dim);">A valid signature establishes file-signing integrity, not that an application is necessarily safe or trustworthy.</p>
      </section>
    </div>

    <!-- C. App Permissions Transparency -->
    <section class="gs-panel" style="margin-bottom:24px;">
      <details>
        <summary style="cursor:pointer; font-weight:800; font-size:1.15rem;">App Permissions (${permissions.length} Declared in Manifest)</summary>
        <p style="font-size:0.84rem; color:var(--gs-text-muted); margin:10px 0 14px;">
          Declared permissions indicate capabilities requested in AndroidManifest.xml and do not necessarily mean the application uses them continuously.
        </p>
        ${permissions.length === 0
          ? '<p style="color:var(--gs-text-dim); font-size:0.86rem; margin:0;">No permissions extracted or declared in manifest.</p>'
          : (() => {
              const grouped = new Map();
              PERMISSION_CATEGORIES.forEach(c => grouped.set(c, []));
              permissions.forEach(pName => {
                const info = classifyPermission(pName);
                grouped.get(info.category).push({ name: pName, desc: info.description });
              });
              return Array.from(grouped.entries()).filter(([, arr]) => arr.length > 0).map(([cat, arr]) => `
                <div style="margin-bottom:12px;">
                  <div style="font-weight:700; font-size:0.9rem; color:var(--gs-cyan); margin-bottom:4px;">${escapeHtml(cat)} (${arr.length})</div>
                  <ul style="margin:0; padding-left:18px; font-size:0.84rem; color:var(--gs-text-muted);">
                    ${arr.map(item => `<li><code>${escapeHtml(item.name)}</code> — ${escapeHtml(item.desc)}</li>`).join('')}
                  </ul>
                </div>
              `).join('');
            })()
        }
      </details>
    </section>

    <!-- E. Version History -->
    <section class="gs-panel" style="margin-bottom:24px;">
      <h2 style="margin:0 0 12px; font-size:1.2rem;">Version History</h2>
      <div id="version-history-list" style="display:grid; gap:10px;"></div>
    </section>

    <!-- Ratings & Reviews -->
    <section class="gs-panel" style="margin-bottom:24px;">
      <h2 style="margin:0 0 12px; font-size:1.2rem;">Ratings &amp; Reviews</h2>
      <form id="review-form" style="margin-bottom:20px; display:grid; gap:12px;">
        <div style="display:flex; flex-wrap:wrap; gap:12px; align-items:center;">
          <label class="gs-label" for="review-rating" style="margin:0;">Your Rating:</label>
          <select id="review-rating" class="gs-select" style="width:auto;">
            <option value="5">★★★★★ (5)</option>
            <option value="4">★★★★☆ (4)</option>
            <option value="3">★★★☆☆ (3)</option>
            <option value="2">★★☆☆☆ (2)</option>
            <option value="1">★☆☆☆☆ (1)</option>
          </select>
        </div>
        <textarea id="review-comment" class="gs-textarea" rows="3" placeholder="Write an honest review (requires sign-in)..." required></textarea>
        <div>
          <button type="submit" class="gs-btn-primary">Submit Review</button>
          <span id="review-feedback" style="margin-left:12px; font-size:0.86rem; color:var(--gs-text-muted);"></span>
        </div>
      </form>
      <div id="reviews-list" style="display:grid; gap:10px;"></div>
    </section>

    <!-- F. Recommendations & Related Applications -->
    <section class="gs-section" style="padding-top:8px;">
      <h2 class="gs-section-title" style="margin-bottom:4px;">You May Also Like</h2>
      <p class="gs-section-desc" style="margin-bottom:14px;">Based on category, metadata, and developer relationships.</p>
      <div id="related-apps-grid"></div>
    </section>

    <section class="gs-section" style="padding-top:8px;">
      <h2 class="gs-section-title" style="margin-bottom:14px;">More From ${escapeHtml(app.developer_name || 'This Developer')}</h2>
      <div id="dev-more-grid"></div>
    </section>

    <!-- Report Modal -->
    <div id="report-modal" class="gs-search-modal" role="dialog" aria-modal="true" aria-label="Report Application">
      <div class="gs-search-dialog" style="padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <h3 style="margin:0;">Report ${escapeHtml(app.name)}</h3>
          <button type="button" id="report-close" class="gs-icon-btn">✕</button>
        </div>
        <form id="report-form" style="display:grid; gap:12px;">
          <div>
            <label class="gs-label" for="report-reason">Reason *</label>
            <select id="report-reason" class="gs-select" required>
              <option value="">Select a reason...</option>
              <option value="Incorrect application information">Incorrect application information</option>
              <option value="Broken download link">Broken download link</option>
              <option value="Copyright concerns">Copyright concerns</option>
              <option value="Impersonation">Impersonation</option>
              <option value="Misleading description">Misleading description</option>
              <option value="Suspicious or potentially harmful application">Suspicious or potentially harmful application</option>
              <option value="Other policy violations">Other policy violations</option>
            </select>
          </div>
          <div>
            <label class="gs-label" for="report-explanation">Additional Explanation (optional)</label>
            <textarea id="report-explanation" class="gs-textarea" rows="3" placeholder="Provide details for the moderation team..."></textarea>
          </div>
          <div style="display:flex; justify-content:flex-end; gap:10px;">
            <button type="button" id="report-cancel" class="gs-btn-outline">Cancel</button>
            <button type="submit" class="gs-btn-primary">Submit Report</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Image Lightbox -->
    <div id="ss-lightbox" class="gs-search-modal" style="align-items:center;">
      <div style="position:relative; max-width:92vw; max-height:90vh;">
        <button type="button" id="ss-close" class="gs-icon-btn" style="position:absolute; top:-44px; right:0;">✕</button>
        <img id="ss-img" src="" alt="Screenshot preview" style="max-width:92vw; max-height:86vh; border-radius:12px;">
      </div>
    </div>
  `;

  // Controlled Download Action -> Dedicated Download Center
  document.getElementById('btn-download-apk')?.addEventListener('click', async () => {
    if (!isDownloadEligible) return;
    try {
      await supabase.from('app_downloads').insert([{ app_id: app.id, user_id: AuthManager.currentUser?.id || null, event_type: 'click', version: app.version }]);
    } catch (_) {}
    window.location.href = `/download/?slug=${encodeURIComponent(app.slug || app.id)}`;
  });

  // Lightbox
  const lb = document.getElementById('ss-lightbox');
  const lbImg = document.getElementById('ss-img');
  document.querySelectorAll('.gs-ss-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (lbImg) lbImg.src = btn.dataset.src || '';
      lb?.classList.add('open');
    });
  });
  document.getElementById('ss-close')?.addEventListener('click', () => lb?.classList.remove('open'));
  lb?.addEventListener('click', (e) => { if (e.target === lb) lb.classList.remove('open'); });

  // Load Version History
  await loadVersionHistory(app);

  // Load & Handle Reviews
  await loadReviews(app);
  setupReviewForm(app);

  // Related Apps & Developer More
  const related = allPublished.filter(a =>
    a.id !== app.id &&
    String(a.category || '').toLowerCase() === String(app.category || '').toLowerCase()
  ).slice(0, 4);
  const relEl = document.getElementById('related-apps-grid');
  if (relEl) {
    relEl.innerHTML = related.length > 0
      ? `<div class="gs-grid">${related.map(renderAppCard).join('')}</div>`
      : '<p style="color:var(--gs-text-muted); font-size:0.9rem;">No similar published applications in this category yet.</p>';
  }

  const devMore = allPublished.filter(a =>
    a.id !== app.id &&
    String(a.developer_name || '').toLowerCase() === String(app.developer_name || '').toLowerCase()
  ).slice(0, 4);
  const devEl = document.getElementById('dev-more-grid');
  if (devEl) {
    devEl.innerHTML = devMore.length > 0
      ? `<div class="gs-grid">${devMore.map(renderAppCard).join('')}</div>`
      : '<p style="color:var(--gs-text-muted); font-size:0.9rem;">No other published applications from this developer yet.</p>';
  }

  // Detail Actions: Save, Compare, Share, Report
  document.getElementById('btn-save-app')?.addEventListener('click', async (e) => {
    const saved = await toggleSaveApp(app);
    e.currentTarget.textContent = saved ? '♥ Saved' : '♡ Save';
  });
  document.getElementById('btn-compare-app')?.addEventListener('click', () => {
    toggleCompareApp(app.slug || app.id);
  });
  document.getElementById('btn-share-app')?.addEventListener('click', async () => {
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: app.name, url }); return; } catch (_) {}
    }
    try { await navigator.clipboard.writeText(url); showToast('Link copied to clipboard', 'success'); } catch (_) {}
  });

  const repModal = document.getElementById('report-modal');
  document.getElementById('btn-report-app')?.addEventListener('click', () => repModal?.classList.add('open'));
  document.getElementById('report-close')?.addEventListener('click', () => repModal?.classList.remove('open'));
  document.getElementById('report-cancel')?.addEventListener('click', () => repModal?.classList.remove('open'));
  document.getElementById('report-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const lastRep = Number(localStorage.getItem('gs_last_report_ts') || 0);
    if (Date.now() - lastRep < 30000) {
      showToast('Please wait 30 seconds between reports.', 'error');
      return;
    }
    const reason = document.getElementById('report-reason')?.value;
    const explanation = document.getElementById('report-explanation')?.value.trim() || '';
    if (!reason) return;
    const { error } = await supabase.from('app_reports').insert([{
      app_id: app.id,
      app_name: app.name,
      reporter_id: AuthManager.currentUser?.id || null,
      reason,
      explanation,
      status: 'Pending'
    }]);
    if (error) {
      showToast('Could not submit report: ' + error.message, 'error');
      return;
    }
    localStorage.setItem('gs_last_report_ts', String(Date.now()));
    repModal?.classList.remove('open');
    document.getElementById('report-form').reset();
    showToast('Report submitted for administrator review.', 'success');
  });
});

async function loadVersionHistory(app) {
  const el = document.getElementById('version-history-list');
  if (!el) return;
  let versions = [];
  try {
    const { data } = await supabase
      .from('app_versions')
      .select('*')
      .eq('app_id', app.id)
      .order('created_at', { ascending: false });
    if (Array.isArray(data) && data.length > 0) versions = data;
  } catch (_) {}

  if (versions.length === 0) {
    versions = [{
      version: app.version || '1.0',
      created_at: app.updated_at || app.created_at,
      file_size: app.file_size || '—',
      changelog: app.whats_new || 'Initial approved release.',
      approval_status: 'Approved',
      download_url: app.download_url
    }];
  }

  el.innerHTML = versions.map(v => {
    const approved = v.approval_status === 'Approved' || v.approval_status === 'Published';
    return `
      <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding:12px 14px; border:1px solid var(--gs-border); border-radius:10px; background:var(--gs-bg);">
        <div>
          <div style="font-weight:700;">v${escapeHtml(v.version)} <span class="gs-badge ${approved ? 'verified' : ''}" style="margin-left:6px;">${escapeHtml(v.approval_status || 'Approved')}</span></div>
          <div style="font-size:0.82rem; color:var(--gs-text-muted);">${v.created_at ? new Date(v.created_at).toLocaleDateString() : ''} &middot; ${escapeHtml(v.file_size || '—')}</div>
          ${v.changelog ? `<div style="font-size:0.84rem; color:var(--gs-text-muted); margin-top:4px;">${escapeHtml(v.changelog)}</div>` : ''}
        </div>
        ${approved && v.download_url ? `<a href="${escapeHtml(v.download_url)}" target="_blank" rel="noopener noreferrer" class="gs-btn-outline" style="padding:6px 12px; font-size:0.8rem;">Download</a>` : ''}
      </div>
    `;
  }).join('');
}

async function loadReviews(app) {
  const el = document.getElementById('reviews-list');
  if (!el) return;
  let reviews = [];
  try {
    const { data } = await supabase
      .from('app_reviews')
      .select('*')
      .eq('app_id', app.id)
      .eq('status', 'Published')
      .order('created_at', { ascending: false });
    if (Array.isArray(data)) reviews = data;
  } catch (_) {}

  if (reviews.length === 0) {
    el.innerHTML = '<p style="color:var(--gs-text-muted); font-size:0.9rem; margin:0;">No reviews yet. Be the first to review this application.</p>';
    return;
  }
  el.innerHTML = reviews.map(r => `
    <div style="padding:12px 14px; border:1px solid var(--gs-border); border-radius:10px; background:var(--gs-bg);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
        <strong>${escapeHtml(r.author_name || 'User')}</strong>
        <span style="color:var(--gs-amber); font-size:0.88rem;">${'★'.repeat(Math.min(5, Math.max(1, Number(r.rating) || 5)))}</span>
      </div>
      <p style="margin:0 0 8px; color:var(--gs-text-muted); font-size:0.9rem;">${escapeHtml(r.comment)}</p>
      <div style="display:flex; gap:12px; font-size:0.78rem; color:var(--gs-text-dim);">
        <span>${r.created_at ? new Date(r.created_at).toLocaleDateString() : ''}</span>
        <button type="button" class="gs-helpful-btn" data-id="${escapeHtml(r.id)}" data-count="${Number(r.helpful_count) || 0}" style="background:none;border:none;color:var(--gs-cyan);padding:0;">Helpful (${Number(r.helpful_count) || 0})</button>
        <button type="button" class="gs-report-btn" data-id="${escapeHtml(r.id)}" style="background:none;border:none;color:var(--gs-text-dim);padding:0;">Report</button>
      </div>
    </div>
  `).join('');

  el.querySelectorAll('.gs-helpful-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const next = (Number(btn.dataset.count) || 0) + 1;
      await supabase.from('app_reviews').update({ helpful_count: next }).eq('id', btn.dataset.id);
      btn.dataset.count = String(next);
      btn.textContent = `Helpful (${next})`;
    });
  });

  el.querySelectorAll('.gs-report-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      await supabase.from('app_reviews').update({ status: 'Flagged' }).eq('id', btn.dataset.id);
      btn.textContent = 'Reported for moderation';
      btn.disabled = true;
    });
  });
}

function setupReviewForm(app) {
  const form = document.getElementById('review-form');
  const fb = document.getElementById('review-feedback');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = AuthManager.currentUser;
    if (!user) {
      fb.textContent = 'Please sign in first to submit a review.';
      fb.style.color = '#f59e0b';
      return;
    }
    const rating = parseInt(document.getElementById('review-rating')?.value || '5', 10);
    const comment = document.getElementById('review-comment')?.value.trim() || '';
    if (!comment) return;

    const authorName = AuthManager.currentProfile?.display_name || user.email?.split('@')[0] || 'User';
    const { error } = await supabase.from('app_reviews').insert([{
      app_id: app.id,
      user_id: user.id,
      author_name: authorName,
      rating,
      comment,
      status: 'Published'
    }]);

    if (error) {
      fb.textContent = 'Could not save review: ' + error.message;
      fb.style.color = '#ef4444';
      return;
    }
    fb.textContent = 'Review submitted!';
    fb.style.color = '#10b981';
    document.getElementById('review-comment').value = '';
    await loadReviews(app);
  });
}
