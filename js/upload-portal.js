/**
 * upload-portal.js — GuruStore 5-Step User APK Upload Wizard (Max 50 MB)
 * Enforces: > 0 bytes, <= 50 MB (52,428,800 bytes), ZIP PK\x03\x04 magic bytes,
 * AndroidManifest.xml presence, SHA-256 checksum, quarantine storage, and review queue.
 */

import { supabase } from './supabase.js';
import { AuthManager } from './auth.js';
import {
  initGuruStoreShell,
  GURUSTORE_CATEGORIES,
  MAX_APK_BYTES,
  formatBytes,
  escapeHtml
} from './gurustore-core.js';
import { analyzeApkFile } from './apk-analyzer.js';

let selectedApkFile = null;
let selectedApkSha256 = '';
let selectedApkAnalysis = null;
let selectedIconFile = null;
let selectedScreenshots = [];
let selectedPromoFile = null;
let currentStep = 1;
let uploadCancelled = false;

let isVerifiedDeveloper = false;

async function checkDeveloperUploadAccess(user, profile) {
  const authNotice = document.getElementById('upload-auth-notice');
  const gate = document.getElementById('dev-verify-gate');
  const wizard = document.getElementById('upload-wizard-container');
  const statusBox = document.getElementById('dev-verify-status-box');
  const form = document.getElementById('dev-verify-form');

  isVerifiedDeveloper = false;

  if (!user) {
    if (authNotice) authNotice.style.display = 'block';
    if (gate) gate.style.display = 'none';
    if (wizard) wizard.style.display = 'none';
    return false;
  }

  if (authNotice) authNotice.style.display = 'none';

  const isOwner = (user.email || '').toLowerCase() === 'harshguruji01@gmail.com';
  let approved = isOwner || profile?.golden_tick === true;
  let existingReq = null;

  if (!approved) {
    try {
      const { data } = await supabase
        .from('developer_verifications')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();
      if (data) {
        existingReq = data;
        if (data.status === 'Approved') approved = true;
      }
    } catch (_) {}
  }

  if (approved) {
    isVerifiedDeveloper = true;
    if (gate) gate.style.display = 'none';
    if (wizard) wizard.style.display = 'block';
    return true;
  }

  // Not verified yet -> show verification request gate
  if (wizard) wizard.style.display = 'none';
  if (gate) gate.style.display = 'block';

  if (existingReq && existingReq.status === 'Pending') {
    if (statusBox) {
      statusBox.innerHTML = `<div style="padding:12px;border-radius:10px;background:rgba(59,130,246,0.14);border:1px solid rgba(59,130,246,0.45);color:#93c5fd;">⏳ <strong>Verification Pending:</strong> Your developer verification request for <strong>${escapeHtml(existingReq.developer_name)}</strong> is awaiting Admin approval.</div>`;
    }
    if (form) form.style.display = 'none';
  } else if (existingReq && existingReq.status === 'Rejected') {
    if (statusBox) {
      statusBox.innerHTML = `<div style="padding:12px;border-radius:10px;background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.45);color:#fca5a5;">❌ <strong>Request Rejected:</strong> ${escapeHtml(existingReq.rejection_reason || 'Please update your details and re-apply.')}</div>`;
    }
    if (form) form.style.display = 'grid';
  } else {
    if (statusBox) statusBox.innerHTML = '';
    if (form) form.style.display = 'grid';
  }
  return false;
}

document.addEventListener('DOMContentLoaded', () => {
  initGuruStoreShell('upload');

  const catSel = document.getElementById('up-category');
  if (catSel) {
    catSel.innerHTML = GURUSTORE_CATEGORIES.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
  }

  setupStepNavigation();
  setupFileDropzone();
  setupAssetInputs();
  setupSubmit();

  document.getElementById('dev-verify-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = AuthManager.currentUser;
    if (!user) return;
    const btn = document.getElementById('btn-request-dev-verify');
    btn.disabled = true;
    btn.textContent = 'Submitting Request...';
    try {
      const payload = {
        user_id: user.id,
        email: user.email || '',
        developer_name: document.getElementById('dv-name').value.trim(),
        website: document.getElementById('dv-website').value.trim() || null,
        reason: document.getElementById('dv-reason').value.trim(),
        status: 'Pending',
        rejection_reason: null
      };
      const { error } = await supabase.from('developer_verifications').upsert([payload], { onConflict: 'user_id' });
      if (error) throw error;
      await checkDeveloperUploadAccess(user, AuthManager.currentProfile);
    } catch (err) {
      alert('Failed to submit verification request: ' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Request Upload Verification';
    }
  });

  window.addEventListener('auth-state-changed', (e) => {
    checkDeveloperUploadAccess(e.detail?.user, e.detail?.profile);
  });
  checkDeveloperUploadAccess(AuthManager.currentUser, AuthManager.currentProfile);
});

function showStep(step) {
  currentStep = step;
  for (let i = 1; i <= 5; i++) {
    const panel = document.getElementById(`wizard-step-${i}`);
    const pill = document.getElementById(`step-pill-${i}`);
    if (panel) panel.style.display = i === step ? 'block' : 'none';
    if (pill) {
      pill.style.borderColor = i === step ? 'var(--gs-accent)' : 'var(--gs-border)';
      pill.style.color = i === step ? 'var(--gs-accent)' : 'var(--gs-text-muted)';
      pill.style.background = i === step ? 'var(--gs-accent-soft)' : 'var(--gs-surface)';
    }
  }
  if (step === 5) renderPreview();
}

function setupStepNavigation() {
  document.querySelectorAll('[data-next-step]').forEach(btn => {
    btn.addEventListener('click', () => {
      const next = parseInt(btn.dataset.nextStep, 10);
      if (!validateStep(currentStep)) return;
      showStep(next);
    });
  });
  document.querySelectorAll('[data-prev-step]').forEach(btn => {
    btn.addEventListener('click', () => {
      showStep(parseInt(btn.dataset.prevStep, 10));
    });
  });
}

function validateStep(step) {
  const errEl = document.getElementById('wizard-error');
  const setErr = (msg) => {
    if (errEl) {
      errEl.textContent = msg;
      errEl.style.display = msg ? 'block' : 'none';
    }
  };
  setErr('');

  if (step === 1) {
    const required = ['up-name', 'up-developer', 'up-category', 'up-short-desc', 'up-full-desc', 'up-version', 'up-package'];
    for (const id of required) {
      const val = document.getElementById(id)?.value.trim();
      if (!val) {
        setErr('Please fill in all required application information fields.');
        return false;
      }
    }
    const pkg = document.getElementById('up-package')?.value.trim();
    if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(pkg)) {
      setErr('Please enter a valid Android package name (e.g. com.example.myapp).');
      return false;
    }
  }

  if (step === 3) {
    if (!selectedApkFile) {
      setErr('Please select and validate a valid APK file (between 1 byte and 50 MB).');
      return false;
    }
  }

  if (step === 4) {
    const c1 = document.getElementById('decl-ownership')?.checked;
    const c2 = document.getElementById('decl-ip')?.checked;
    const c3 = document.getElementById('decl-guidelines')?.checked;
    if (!c1 || !c2 || !c3) {
      setErr('You must confirm all ownership, IP, and guideline declarations before continuing.');
      return false;
    }
  }

  return true;
}

function setupAssetInputs() {
  document.getElementById('up-icon')?.addEventListener('change', (e) => {
    selectedIconFile = e.target.files?.[0] || null;
  });
  document.getElementById('up-screenshots')?.addEventListener('change', (e) => {
    selectedScreenshots = Array.from(e.target.files || []).slice(0, 6);
  });
  document.getElementById('up-promo')?.addEventListener('change', (e) => {
    selectedPromoFile = e.target.files?.[0] || null;
  });
}

function setupFileDropzone() {
  const zone = document.getElementById('apk-dropzone');
  const input = document.getElementById('up-apk-file');
  const browseBtn = document.getElementById('btn-browse-apk');
  const cancelBtn = document.getElementById('btn-cancel-apk');

  browseBtn?.addEventListener('click', () => input?.click());
  input?.addEventListener('change', () => {
    if (input.files?.[0]) handleApkSelection(input.files[0]);
  });

  zone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.style.borderColor = 'var(--gs-accent)';
  });
  zone?.addEventListener('dragleave', () => {
    zone.style.borderColor = 'var(--gs-border-strong)';
  });
  zone?.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.style.borderColor = 'var(--gs-border-strong)';
    if (e.dataTransfer?.files?.[0]) handleApkSelection(e.dataTransfer.files[0]);
  });

  cancelBtn?.addEventListener('click', () => {
    uploadCancelled = true;
    selectedApkFile = null;
    selectedApkSha256 = '';
    if (input) input.value = '';
    updateApkStatus('Selection cancelled.', 'muted');
    document.getElementById('apk-file-meta').style.display = 'none';
  });
}

function updateApkStatus(msg, tone = 'muted') {
  const el = document.getElementById('apk-validation-status');
  if (!el) return;
  const colors = { muted: '#94a3b8', ok: '#34d399', err: '#f87171', warn: '#fbbf24' };
  el.textContent = msg;
  el.style.color = colors[tone] || colors.muted;
}

async function logSecurityEvent(action, severity, details) {
  try {
    await supabase.from('store_audit_logs').insert([{
      actor_email: AuthManager.currentUser?.email || 'anonymous',
      action,
      target_type: 'apk_upload',
      severity,
      details
    }]);
  } catch (_) {}
}

async function handleApkSelection(file) {
  uploadCancelled = false;
  selectedApkFile = null;
  selectedApkSha256 = '';

  const metaBox = document.getElementById('apk-file-meta');
  const nameEl = document.getElementById('apk-selected-name');
  const sizeEl = document.getElementById('apk-selected-size');
  const hashEl = document.getElementById('apk-selected-hash');
  if (metaBox) metaBox.style.display = 'block';
  if (nameEl) nameEl.textContent = file.name;
  if (sizeEl) sizeEl.textContent = `${formatBytes(file.size)} (${file.size.toLocaleString()} bytes)`;
  if (hashEl) hashEl.textContent = 'Computing SHA-256...';

  // 1. Reject empty / zero-byte files
  if (file.size <= 0) {
    updateApkStatus('❌ Rejected: Empty or zero-byte files are not permitted.', 'err');
    await logSecurityEvent('upload_rejected_empty', 'warning', { filename: file.name, size: file.size });
    return;
  }

  // 2. Reject files > 50 MB
  if (file.size > MAX_APK_BYTES) {
    updateApkStatus(`❌ Rejected: File size (${formatBytes(file.size)}) exceeds the strict 50 MB maximum.`, 'err');
    await logSecurityEvent('upload_rejected_oversized', 'warning', { filename: file.name, size: file.size });
    return;
  }

  // 3. Validate extension + ZIP/APK structure
  if (!file.name.toLowerCase().endsWith('.apk')) {
    updateApkStatus('❌ Rejected: Only valid Android .apk packages are accepted.', 'err');
    await logSecurityEvent('upload_rejected_extension', 'warning', { filename: file.name, type: file.type });
    return;
  }

  updateApkStatus('⏳ Inspecting APK structure, manifest, permissions, signature & SHA-256...', 'warn');

  try {
    const analysis = await analyzeApkFile(file);
    if (!analysis.valid) {
      updateApkStatus(`❌ Rejected: ${analysis.error}`, 'err');
      await logSecurityEvent('upload_rejected_invalid_apk', 'critical', { filename: file.name, size: file.size, reason: analysis.error });
      return;
    }

    selectedApkFile = file;
    selectedApkSha256 = analysis.sha256;
    selectedApkAnalysis = analysis;
    if (hashEl) {
      hashEl.innerHTML = `${escapeHtml(analysis.sha256)}<br>
        <span style="color:var(--gs-cyan);">Extracted Package:</span> <code>${escapeHtml(analysis.packageName)}</code> &middot;
        <span style="color:var(--gs-cyan);">Version:</span> ${escapeHtml(analysis.versionName)} (${analysis.versionCode || '—'}) &middot;
        <span style="color:var(--gs-cyan);">Min SDK:</span> ${escapeHtml(analysis.minAndroid)} &middot;
        <span style="color:var(--gs-cyan);">ABIs:</span> ${escapeHtml(analysis.supportedAbis.join(', '))} &middot;
        <span style="color:var(--gs-cyan);">Permissions:</span> ${analysis.permissions.length} &middot;
        <span style="color:var(--gs-cyan);">Signature:</span> ${escapeHtml(analysis.signatureScheme)}`;
    }
    updateApkStatus(`✓ Valid APK analyzed (${analysis.extractionStatus}). Ready for quarantined submission.`, 'ok');
  } catch (err) {
    updateApkStatus('❌ Could not inspect APK file: ' + err.message, 'err');
  }
}

function renderPreview() {
  const box = document.getElementById('submission-preview');
  if (!box) return;
  box.innerHTML = `
    <div style="display:grid; gap:8px; font-size:0.9rem;">
      <div><strong>Application:</strong> ${escapeHtml(document.getElementById('up-name')?.value)} (v${escapeHtml(document.getElementById('up-version')?.value)})</div>
      <div><strong>Package Name:</strong> <code>${escapeHtml(document.getElementById('up-package')?.value)}</code></div>
      <div><strong>Developer:</strong> ${escapeHtml(document.getElementById('up-developer')?.value)}</div>
      <div><strong>Category:</strong> ${escapeHtml(document.getElementById('up-category')?.value)}</div>
      <div><strong>Min Android:</strong> ${escapeHtml(document.getElementById('up-min-android')?.value)}</div>
      <div><strong>APK File:</strong> ${escapeHtml(selectedApkFile?.name || '')} (${formatBytes(selectedApkFile?.size || 0)})</div>
      <div><strong>SHA-256:</strong> <code style="word-break:break-all;">${escapeHtml(selectedApkSha256)}</code></div>
      <div><strong>Initial Status:</strong> <span class="gs-badge">Submitted &rarr; Security Check Pending (Quarantined)</span></div>
    </div>
  `;
}

function setupSubmit() {
  document.getElementById('btn-submit-app')?.addEventListener('click', async () => {
    const user = AuthManager.currentUser;
    const errEl = document.getElementById('wizard-error');
    if (!user || !isVerifiedDeveloper) {
      if (errEl) {
        errEl.textContent = 'Only logged-in and admin-verified developer accounts can upload APKs.';
        errEl.style.display = 'block';
      }
      return;
    }
    if (!selectedApkFile || selectedApkFile.size <= 0 || selectedApkFile.size > MAX_APK_BYTES) {
      if (errEl) {
        errEl.textContent = 'Valid APK file (1 B – 50 MB) is required.';
        errEl.style.display = 'block';
      }
      return;
    }

    const submitBtn = document.getElementById('btn-submit-app');
    const progBar = document.getElementById('upload-progress-bar');
    const progWrap = document.getElementById('upload-progress-wrap');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Uploading to Quarantine...';
    if (progWrap) progWrap.style.display = 'block';
    if (progBar) progBar.style.width = '20%';

    try {
      const name = document.getElementById('up-name').value.trim();
      const developer = document.getElementById('up-developer').value.trim();
      const category = document.getElementById('up-category').value;
      const shortDesc = document.getElementById('up-short-desc').value.trim();
      const fullDesc = document.getElementById('up-full-desc').value.trim();
      const version = document.getElementById('up-version').value.trim();
      const pkg = document.getElementById('up-package').value.trim();
      const minAndroid = document.getElementById('up-min-android').value;

      const safeSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36);
      const refId = 'GS-' + Date.now().toString(36).toUpperCase();
      const safeFileName = selectedApkFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const apkPath = `quarantine/${safeSlug}/${version}/${Date.now()}_${safeFileName}`;

      // Upload APK to quarantine bucket (fallback to apk-files/quarantine if apk-quarantine doesn't exist)
      let uploadBucket = 'apk-quarantine';
      let upRes = await supabase.storage.from(uploadBucket).upload(apkPath, selectedApkFile, { upsert: false });
      if (upRes.error) {
        uploadBucket = 'apk-files';
        upRes = await supabase.storage.from(uploadBucket).upload(apkPath, selectedApkFile, { upsert: false });
      }
      if (upRes.error) throw upRes.error;
      if (progBar) progBar.style.width = '60%';

      let logoUrl = '/store.png?v=2';
      if (selectedIconFile) {
        const iconPath = `logos/${safeSlug}_${Date.now()}_${selectedIconFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const iconRes = await supabase.storage.from('app-logos').upload(iconPath, selectedIconFile, { upsert: false });
        if (!iconRes.error) {
          logoUrl = supabase.storage.from('app-logos').getPublicUrl(iconPath).data.publicUrl;
        }
      }

      const screenshotUrls = [];
      for (const ss of selectedScreenshots) {
        const ssPath = `screenshots/${safeSlug}_${Date.now()}_${ss.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const ssRes = await supabase.storage.from('app-screenshots').upload(ssPath, ss, { upsert: false });
        if (!ssRes.error) {
          screenshotUrls.push(supabase.storage.from('app-screenshots').getPublicUrl(ssPath).data.publicUrl);
        }
      }

      let promoUrl = null;
      if (selectedPromoFile) {
        const pPath = `promo/${safeSlug}_${Date.now()}_${selectedPromoFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const pRes = await supabase.storage.from('app-screenshots').upload(pPath, selectedPromoFile, { upsert: false });
        if (!pRes.error) {
          promoUrl = supabase.storage.from('app-screenshots').getPublicUrl(pPath).data.publicUrl;
        }
      }

      if (progBar) progBar.style.width = '85%';

      const a = selectedApkAnalysis || {};
      const extractedPkg = a.packageName && a.packageName !== 'Unavailable' ? a.packageName : null;
      const metadataMismatch = Boolean(extractedPkg && extractedPkg.toLowerCase() !== pkg.toLowerCase());

      // Check previous approved release for signature consistency
      let signatureMismatch = false;
      try {
        const { data: prevApps } = await supabase.from('store_apps').select('signing_fingerprint').eq('package_name', pkg).eq('status', 'Published').limit(1);
        if (Array.isArray(prevApps) && prevApps[0]?.signing_fingerprint && a.signingFingerprint && a.signingFingerprint !== 'Unavailable') {
          if (prevApps[0].signing_fingerprint !== a.signingFingerprint) {
            signatureMismatch = true;
          }
        }
      } catch (_) {}

      const payload = {
        name,
        slug: safeSlug,
        short_description: shortDesc,
        description: fullDesc,
        logo_url: logoUrl,
        category,
        platform: 'Android',
        app_type: 'APK',
        developer_name: developer,
        package_name: pkg,
        version,
        version_code: a.versionCode || 1,
        file_size: formatBytes(selectedApkFile.size),
        apk_storage_path: `${uploadBucket}:${apkPath}`,
        download_url: null, // Never expose public download URL while quarantined/unapproved
        screenshots: screenshotUrls,
        featured: false,
        verified: false,
        status: 'Submitted',
        owner_id: user.id,
        min_android: a.minAndroid && a.minAndroid !== 'Unavailable' ? a.minAndroid : minAndroid,
        target_android: a.targetAndroid || 'Unavailable',
        min_sdk: a.minSdk || null,
        target_sdk: a.targetSdk || null,
        supported_abis: a.supportedAbis || [],
        signing_fingerprint: a.signingFingerprint || 'Unavailable',
        signature_verified: a.signatureStatus === 'Verified' && !signatureMismatch,
        analysis_status: (metadataMismatch || signatureMismatch) ? 'Review Required' : (a.extractionStatus || 'Pending'),
        extracted_metadata: a,
        permissions: (a.permissions || []).map(p => p.permission_name),
        promo_image_url: promoUrl,
        sha256_hash: selectedApkSha256,
        scan_status: (metadataMismatch || signatureMismatch) ? 'Review Required' : 'Security Check Pending',
        submission_ref: refId,
        is_quarantined: true
      };

      const { data: inserted, error: insErr } = await supabase.from('store_apps').insert([payload]).select().single();
      if (insErr) throw insErr;

      // Record initial version, analysis report, permissions & signature
      try {
        await supabase.from('app_versions').insert([{
          app_id: inserted.id,
          version,
          version_code: a.versionCode || 1,
          file_size: formatBytes(selectedApkFile.size),
          file_bytes: selectedApkFile.size,
          apk_storage_path: `${uploadBucket}:${apkPath}`,
          sha256_hash: selectedApkSha256,
          min_android: payload.min_android,
          target_android: payload.target_android,
          supported_abis: payload.supported_abis,
          signing_fingerprint: payload.signing_fingerprint,
          approval_status: 'Submitted',
          scan_status: payload.scan_status,
          is_current: true
        }]);

        const { data: repRow } = await supabase.from('apk_analysis_reports').insert([{
          app_id: inserted.id,
          version,
          package_name: pkg,
          extracted_package_name: a.packageName || 'Unavailable',
          version_code: a.versionCode || null,
          min_sdk: a.minSdk || null,
          target_sdk: a.targetSdk || null,
          max_sdk: a.maxSdk || null,
          supported_abis: a.supportedAbis || [],
          sha256_hash: selectedApkSha256,
          signing_fingerprint: a.signingFingerprint || 'Unavailable',
          signature_scheme: a.signatureScheme || 'Unavailable',
          signature_status: signatureMismatch ? 'Review Required' : (a.signatureStatus || 'Not Available'),
          extraction_status: a.extractionStatus || 'Pending',
          metadata_mismatch: metadataMismatch,
          signature_mismatch: signatureMismatch,
          permissions_count: (a.permissions || []).length,
          raw_report: a
        }]).select().single();

        if (repRow && Array.isArray(a.permissions) && a.permissions.length > 0) {
          await supabase.from('apk_permissions').insert(
            a.permissions.map(p => ({
              app_id: inserted.id,
              report_id: repRow.id,
              permission_name: p.permission_name,
              category: p.category,
              description: p.description,
              protection_level: p.protection_level
            }))
          );
        }

        if (a.signingFingerprint && a.signingFingerprint !== 'Unavailable') {
          await supabase.from('apk_signatures').insert([{
            app_id: inserted.id,
            version,
            fingerprint_sha256: a.signingFingerprint,
            scheme: a.signatureScheme,
            is_consistent: !signatureMismatch
          }]);
        }

        await supabase.from('user_notifications').insert([{
          user_id: user.id,
          title: 'Application Submitted',
          message: `${name} (${refId}) has been received and placed in the security review queue.`,
          type: 'info'
        }]);
        await logSecurityEvent('apk_submitted', (metadataMismatch || signatureMismatch) ? 'warning' : 'info', {
          ref: refId, name, package: pkg, extractedPkg, metadataMismatch, signatureMismatch, sha256: selectedApkSha256, size: selectedApkFile.size
        });
      } catch (_) {}

      if (progBar) progBar.style.width = '100%';
      document.getElementById('upload-wizard-container').style.display = 'none';
      const successBox = document.getElementById('upload-success-box');
      successBox.style.display = 'block';
      document.getElementById('submission-ref-id').textContent = refId;
    } catch (err) {
      if (errEl) {
        errEl.textContent = 'Submission failed: ' + err.message;
        errEl.style.display = 'block';
      }
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit for Review';
    }
  });
}
