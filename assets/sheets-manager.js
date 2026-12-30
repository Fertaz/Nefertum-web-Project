/**
 * NEFERTUM Google Sheets Perfume List Manager UI Controller
 * Connects directly to Google Drive API v3 and Google Sheets API v4 using
 * strictly in-memory OAuth Bearer tokens from window.NefertumFirebase.
 * Every mutating/destructive Sheets API call requires explicit in-app confirmation.
 */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBdtSimple(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return '—';
  return `৳${Math.round(n).toLocaleString('en-BD')}`;
}

export function renderOfficialGoogleButtonHtml({ id = 'btn-google-signin', label = 'Sign in with Google' } = {}) {
  return `
    <button type="button" class="gsi-material-button" id="${escapeHtml(id)}" aria-label="${escapeHtml(label)}">
      <div class="gsi-material-button-state"></div>
      <div class="gsi-material-button-content-wrapper">
        <div class="gsi-material-button-icon">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style="display:block;width:20px;height:20px" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
            <path fill="none" d="M0 0h48v48H0z"></path>
          </svg>
        </div>
        <span class="gsi-material-button-contents">${escapeHtml(label)}</span>
      </div>
    </button>
  `;
}

export function createGoogleSheetsManager({ openOverlay, closeOverlays, showToast, getCurrentCatalogItems }) {
  const ui = {
    activeSection: 'browse', // 'browse' | 'add' | 'export'
    driveFiles: [],
    driveLoaded: false,
    driveSearch: '',
    urlInput: '',
    metadata: null, // { spreadsheetId, spreadsheetUrl, title, sheets: [] }
    selectedTab: '',
    parsed: null, // { items, detectedColumns, skippedRows, headers }
    busyMessage: '',
    errorMessage: '',
    statusMessage: '',
    pendingConfirm: null, // { title, summary, bullets: [], confirmText, tone, execute: async () => void }
    exportTitle: 'NEFERTUM Perfume List',
    exportTab: 'Perfume List',
    exportScope: 'current', // 'current' | 'default_all' | 'default_100'
    addDraft: {
      name: '',
      brand: 'Nefertum Atelier',
      inspiredBy: '',
      range: 'atelier',
      gender: 'Unisex',
      concentration: 'Extrait de Parfum (30%)',
      price6ml: '',
      price30ml: '',
      price50ml: '',
      price100ml: '',
      bottlePrice: '',
      accords: 'Woody, Amber, Oud',
      description: ''
    }
  };

  function getSheetsSdk() {
    return window.NefertumFirebase?.sheets || null;
  }

  function getToken() {
    return getSheetsSdk()?.getAccessToken?.() || null;
  }

  function handleApiError(err, fallbackMsg) {
    const sdk = getSheetsSdk();
    if (err?.isAuthError || err?.status === 401 || err?.status === 403) {
      sdk?.clearAccessToken?.();
      ui.errorMessage = err?.message || 'Google Sheets authorization expired. Please sign in with Google again.';
    } else {
      ui.errorMessage = err?.message || fallbackMsg || 'Google Sheets request failed.';
    }
    ui.busyMessage = '';
    render();
  }

  async function loadDriveFiles(searchTerm = ui.driveSearch) {
    const sdk = getSheetsSdk();
    const token = getToken();
    if (!sdk || !token) return;
    ui.busyMessage = 'Loading spreadsheets from Google Drive…';
    ui.errorMessage = '';
    render();
    try {
      ui.driveFiles = await sdk.listDriveSpreadsheets(token, searchTerm);
      ui.driveLoaded = true;
      ui.busyMessage = '';
      render();
    } catch (err) {
      handleApiError(err, 'Unable to list Google Sheets from Drive.');
    }
  }

  async function openSpreadsheetById(spreadsheetId) {
    const sdk = getSheetsSdk();
    const token = getToken();
    if (!sdk || !token) return;
    ui.busyMessage = 'Fetching spreadsheet tabs…';
    ui.errorMessage = '';
    ui.statusMessage = '';
    ui.pendingConfirm = null;
    render();
    try {
      const meta = await sdk.getSpreadsheetMetadata(token, spreadsheetId);
      ui.metadata = meta;
      const firstTab = meta.sheets[0]?.title || '';
      ui.selectedTab = firstTab;
      ui.parsed = null;
      if (firstTab) {
        await loadTabRows(meta.spreadsheetId, firstTab);
      } else {
        ui.busyMessage = '';
        render();
      }
    } catch (err) {
      handleApiError(err, 'Could not inspect this Google Spreadsheet.');
    }
  }

  async function loadTabRows(spreadsheetId, tabTitle) {
    const sdk = getSheetsSdk();
    const token = getToken();
    if (!sdk || !token || !spreadsheetId || !tabTitle) return;
    ui.selectedTab = tabTitle;
    ui.busyMessage = `Reading "${tabTitle}" rows…`;
    ui.errorMessage = '';
    ui.pendingConfirm = null;
    render();
    try {
      const rows = await sdk.readSheetTabValues(token, spreadsheetId, tabTitle);
      ui.parsed = sdk.parseSheetRowsToCatalog(rows, { sheetTitle: ui.metadata?.title || 'Google Sheet' });
      ui.busyMessage = '';
      render();
    } catch (err) {
      handleApiError(err, `Could not read rows from tab "${tabTitle}".`);
    }
  }

  function applyParsedItemsToStorefront(mode) {
    const items = ui.parsed?.items || [];
    if (!items.length) {
      ui.errorMessage = 'No perfume rows were found in this tab to load.';
      render();
      return;
    }
    const metaInfo = {
      mode,
      title: ui.metadata?.title || 'Google Sheet',
      tabTitle: ui.selectedTab,
      spreadsheetId: ui.metadata?.spreadsheetId || '',
      spreadsheetUrl: ui.metadata?.spreadsheetUrl || ''
    };
    if (window.NefertumExploreCatalog?.applyItems) {
      window.NefertumExploreCatalog.applyItems(items, metaInfo);
    } else {
      window.dispatchEvent(new CustomEvent('nefertum:catalog-override', {
        detail: { items, source: { ...metaInfo, count: items.length } }
      }));
    }
    ui.statusMessage = `Synced ${items.length} perfume${items.length === 1 ? '' : 's'} from "${metaInfo.title}" (${metaInfo.tabTitle}) into the live perfume list.`;
    showToast?.(`Loaded ${items.length} perfumes from Google Sheets`);
    render();
  }

  function getExportItemsForScope(scope) {
    const exploreApi = window.NefertumExploreCatalog;
    if (scope === 'default_all') {
      return exploreApi?.getDefaultItems?.() || getCurrentCatalogItems?.() || [];
    }
    if (scope === 'default_100') {
      const list = exploreApi?.getDefaultItems?.() || getCurrentCatalogItems?.() || [];
      return list.slice(0, 100);
    }
    return exploreApi?.getAllItems?.() || getCurrentCatalogItems?.() || [];
  }

  function renderConfirmationPanel() {
    if (!ui.pendingConfirm) return '';
    const c = ui.pendingConfirm;
    return `
      <div class="s-sheets-confirm-box" id="sheets-confirm-dialog" role="alertdialog" aria-modal="false" aria-labelledby="sheets-confirm-title">
        <h4 id="sheets-confirm-title">Confirm Google Sheets Change: ${escapeHtml(c.title)}</h4>
        <p>${escapeHtml(c.summary)}</p>
        ${c.bullets?.length ? `
          <ul style="margin:0;padding-left:18px;font-size:12.5px;display:flex;flex-direction:column;gap:4px">
            ${c.bullets.map(b => `<li>${escapeHtml(b)}</li>`).join('')}
          </ul>
        ` : ''}
        <div class="s-sheets-confirm-actions">
          <button type="button" class="s-btn s-btn--ghost" id="btn-sheets-confirm-cancel" style="height:36px;padding:0 16px;font-size:13px">Cancel</button>
          <button type="button" class="s-btn s-btn--ink" id="btn-sheets-confirm-proceed" style="height:36px;padding:0 18px;font-size:13px">${escapeHtml(c.confirmText || 'Confirm')}</button>
        </div>
      </div>
    `;
  }

  function render() {
    const container = document.getElementById('sheets-modal-body');
    if (!container) return;

    const sdk = getSheetsSdk();
    const token = getToken();
    const patron = window.NefertumFirebase?.getCurrentPatron?.();
    const activeSource = window.NefertumExploreCatalog?.getActiveSheetSource?.();

    const activeBannerHtml = activeSource ? `
      <div class="s-sheets-banner" style="margin-bottom:0">
        <div>
          <strong>Live Storefront Source:</strong>
          <span>${escapeHtml(activeSource.title)}</span>
          <span class="s-mono" style="opacity:0.8"> · "${escapeHtml(activeSource.tabTitle)}" (${activeSource.count} perfumes)</span>
        </div>
        <button type="button" class="s-btn s-btn--ghost" id="btn-sheets-restore-default" style="height:32px;padding:0 12px;font-size:12px">Restore Default Catalog</button>
      </div>
    ` : '';

    // State 1: Not authorized for Google Workspace (token is strictly in-memory)
    if (!token) {
      container.innerHTML = `
        <div class="s-sheets-panel">
          ${activeBannerHtml}
          <div class="s-sheets-box" style="display:flex;flex-direction:column;align-items:flex-start;gap:14px">
            <div>
              <p class="s-sheets-section-title">Connect Google Sheets &amp; Drive</p>
              <p style="margin:0;font-size:14px;line-height:1.55;color:var(--ink)">
                Manage NEFERTUM's live perfume list directly from your own Google Sheets. Browse spreadsheets from Drive, preview and sync any tab into the storefront &amp; Explore catalog, append new perfumes, or export your full catalog to a new sheet.
              </p>
              <p style="margin:8px 0 0;font-size:12.5px;color:var(--muted)">
                ${patron
                  ? `Signed in as <strong>${escapeHtml(patron.email)}</strong>. For your security, Google Sheets access tokens are kept strictly in memory and require clicking Sign in with Google when starting a new session.`
                  : 'For your security, Google OAuth tokens are kept strictly in memory for this browser session and never stored in localStorage.'}
              </p>
            </div>
            <div>
              ${renderOfficialGoogleButtonHtml({ id: 'btn-sheets-google-signin', label: 'Sign in with Google' })}
            </div>
            ${ui.errorMessage ? `<div class="s-alert s-alert--error" style="width:100%">${escapeHtml(ui.errorMessage)}</div>` : ''}
          </div>

          <div class="s-sheets-box">
            <p class="s-sheets-section-title">Supported Perfume Sheet Columns (Auto-Detected)</p>
            <p style="margin:0;font-size:12.5px;line-height:1.6;color:var(--muted)">
              <strong style="color:var(--ink)">Flexible headers:</strong> SKU / ID, Perfume Name, Brand / House, Inspired By, Range (Atelier / Expressions / Curated), Gender, Concentration, 6ml, 30ml, 50ml, 100ml, Price (BDT ৳), Main Accords, Top/Heart/Base Notes, Description.
            </p>
          </div>
        </div>
      `;

      document.getElementById('btn-sheets-restore-default')?.addEventListener('click', () => {
        window.NefertumExploreCatalog?.resetDefault?.();
        render();
      });

      document.getElementById('btn-sheets-google-signin')?.addEventListener('click', async e => {
        const btn = e.currentTarget;
        btn.disabled = true;
        ui.errorMessage = '';
        try {
          if (!window.NefertumFirebase?.signInWithGoogle && typeof window.__loadNefertumFirebase === 'function') {
            await window.__loadNefertumFirebase();
          }
          if (!window.NefertumFirebase?.signInWithGoogle) {
            throw new Error('Cloud sign-in is unavailable right now. Please try again in a moment.');
          }
          await window.NefertumFirebase.signInWithGoogle();
          if (!getToken()) {
            ui.errorMessage = 'Google sign-in completed, but no Google Sheets access token was returned. Please grant Sheets & Drive permissions when prompted.';
            render();
            return;
          }
          showToast?.('Connected to Google Sheets & Drive');
          await loadDriveFiles('');
        } catch (err) {
          ui.errorMessage = err?.code === 'auth/popup-closed-by-user'
            ? 'Google sign-in popup was closed before completing authorization.'
            : (err?.message || 'Unable to authorize Google Sheets.');
          render();
        }
      });
      return;
    }

    // State 2: Authorized with in-memory token
    const parsedItems = ui.parsed?.items || [];
    const detectedCols = ui.parsed?.detectedColumns || {};
    const detectedColSummary = Object.entries(detectedCols)
      .slice(0, 8)
      .map(([role, header]) => `${role} → "${header}"`)
      .join(' · ');

    const previewTableHtml = parsedItems.length ? `
      <div class="s-sheets-table-wrap">
        <table class="s-sheets-table">
          <thead>
            <tr>
              <th>SKU</th>
              <th>Perfume Name</th>
              <th>Brand / House</th>
              <th>Range</th>
              <th>Gender</th>
              <th>Starting ৳</th>
              <th>Accords</th>
            </tr>
          </thead>
          <tbody>
            ${parsedItems.slice(0, 25).map(item => `
              <tr>
                <td class="s-mono">${escapeHtml(item.id)}</td>
                <td><strong>${escapeHtml(item.name)}</strong></td>
                <td>${escapeHtml(item.brand)}</td>
                <td>${escapeHtml(item.rangeLabel)}</td>
                <td>${escapeHtml(item.gender)}</td>
                <td class="s-mono">${formatBdtSimple(item.startingPrice)}</td>
                <td>${escapeHtml((item.stats?.accords || []).map(a => a.name).join(', '))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ${parsedItems.length > 25 ? `<p style="margin:6px 0 0;font-size:12px;color:var(--muted)">Showing first 25 of ${parsedItems.length.toLocaleString('en-BD')} parsed perfumes.</p>` : ''}
    ` : (ui.metadata && !ui.busyMessage
      ? '<p style="margin:8px 0 0;font-size:13px;color:var(--muted)">This tab has no perfume rows yet. Add a perfume row or export your current catalog below.</p>'
      : '');

    const driveListHtml = ui.driveFiles.length ? `
      <div class="s-sheets-drive-list">
        ${ui.driveFiles.map(file => {
          const isSelected = ui.metadata?.spreadsheetId === file.id;
          const mod = file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString('en-BD', { timeZone: 'Asia/Dhaka' }) : '';
          return `
            <button type="button" class="s-sheets-file-btn ${isSelected ? 'is-active' : ''}" data-drive-sheet-id="${escapeHtml(file.id)}">
              <span class="s-sheets-file-btn__name">${escapeHtml(file.name)}</span>
              <span class="s-sheets-file-btn__meta">${mod ? `Updated ${escapeHtml(mod)}` : escapeHtml(file.id.slice(0, 14) + '…')}</span>
            </button>
          `;
        }).join('')}
      </div>
    ` : (ui.driveLoaded
      ? '<p style="margin:8px 0 0;font-size:13px;color:var(--muted)">No spreadsheets matched your Drive search. Paste a Google Sheets URL below or create a brand-new perfume list sheet in the Export tab.</p>'
      : '');

    const sectionTabsHtml = `
      <div class="s-tabs" role="tablist" aria-label="Google Sheets actions">
        <button type="button" class="s-tab ${ui.activeSection === 'browse' ? 'is-active' : ''}" data-sheets-section="browse">1. Browse &amp; Sync Sheet</button>
        <button type="button" class="s-tab ${ui.activeSection === 'add' ? 'is-active' : ''}" data-sheets-section="add">2. Add Perfume to Sheet</button>
        <button type="button" class="s-tab ${ui.activeSection === 'export' ? 'is-active' : ''}" data-sheets-section="export">3. Export / Create Sheet</button>
      </div>
    `;

    let sectionContentHtml = '';

    if (ui.activeSection === 'browse') {
      sectionContentHtml = `
        <div class="s-sheets-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
            <p class="s-sheets-section-title" style="margin:0">Pick a Google Sheet from Drive or Paste URL / ID</p>
            <button type="button" class="s-btn s-btn--ghost" id="btn-sheets-refresh-drive" style="height:32px;padding:0 12px;font-size:12px">Refresh Drive List</button>
          </div>
          <div class="s-grid-2" style="margin-bottom:8px">
            <form id="sheets-drive-search-form" style="display:flex;gap:8px">
              <input class="s-input" id="sheets-drive-search-input" type="search" placeholder="Search Drive spreadsheets…" aria-label="Search Google Drive spreadsheets" value="${escapeHtml(ui.driveSearch)}" />
              <button class="s-btn s-btn--ghost" type="submit" style="height:42px;padding:0 14px;flex-shrink:0">Find</button>
            </form>
            <form id="sheets-url-load-form" style="display:flex;gap:8px">
              <input class="s-input" id="sheets-url-input" type="text" placeholder="Paste Google Sheets URL or ID…" aria-label="Paste Google Sheets URL or spreadsheet ID" value="${escapeHtml(ui.urlInput)}" />
              <button class="s-btn s-btn--ink" type="submit" style="height:42px;padding:0 14px;flex-shrink:0">Open</button>
            </form>
          </div>
          ${driveListHtml}
        </div>

        ${ui.metadata ? `
          <div class="s-sheets-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
              <div>
                <p class="s-sheets-section-title" style="margin:0">Selected Spreadsheet</p>
                <strong style="font-size:15px">${escapeHtml(ui.metadata.title)}</strong>
              </div>
              <a href="${escapeHtml(ui.metadata.spreadsheetUrl)}" target="_blank" rel="noopener" style="font-size:12.5px;font-weight:600;color:var(--moss,#2b5944);text-decoration:underline">Open in Google Sheets ↗</a>
            </div>

            <div style="margin-top:10px">
              <span style="font-size:12px;font-weight:600;color:var(--muted)">Select Worksheet Tab (${ui.metadata.sheets.length} discovered):</span>
              <div class="s-sheets-tabs">
                ${ui.metadata.sheets.map(tab => `
                  <button type="button" class="s-sheets-tab-chip ${tab.title === ui.selectedTab ? 'is-active' : ''}" data-sheet-tab="${escapeHtml(tab.title)}">
                    ${escapeHtml(tab.title)}
                  </button>
                `).join('')}
              </div>
            </div>

            ${ui.parsed ? `
              <div style="margin-top:14px">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
                  <span class="s-mono" style="font-size:12px;color:var(--ink)">
                    <strong>${parsedItems.length}</strong> perfumes parsed${ui.parsed.skippedRows ? ` (${ui.parsed.skippedRows} empty rows skipped)` : ''}
                  </span>
                  <button type="button" class="s-btn s-btn--ghost" id="btn-sheets-reload-tab" style="height:30px;padding:0 12px;font-size:12px">Re-read Tab</button>
                </div>
                ${detectedColSummary ? `<p style="margin:0 0 10px;font-size:11.5px;color:var(--muted)">Detected columns: ${escapeHtml(detectedColSummary)}</p>` : ''}
                ${previewTableHtml}
                ${parsedItems.length ? `
                  <div class="s-sheets-actions-row" style="margin-top:14px">
                    <button type="button" class="s-btn s-btn--ink" id="btn-sheets-apply-replace">Load Into Perfume List (Replace)</button>
                    <button type="button" class="s-btn s-btn--ghost" id="btn-sheets-apply-merge">Merge With Default Catalog</button>
                    <button type="button" class="s-btn s-btn--ghost" id="btn-sheets-jump-explore">View in Explore →</button>
                  </div>
                ` : ''}
              </div>
            ` : ''}
          </div>
        ` : ''}
      `;
    } else if (ui.activeSection === 'add') {
      const d = ui.addDraft;
      sectionContentHtml = `
        <div class="s-sheets-box">
          <p class="s-sheets-section-title">Append a New Perfume Row to Google Sheets</p>
          ${!ui.metadata ? `
            <p style="margin:0;font-size:13.5px;color:var(--muted)">
              First select a spreadsheet and tab in <strong>1. Browse &amp; Sync Sheet</strong> (or create a new perfume list sheet in <strong>3. Export / Create Sheet</strong>).
            </p>
          ` : `
            <p style="margin:0 0 12px;font-size:13px;color:var(--muted)">
              Target destination: <strong>${escapeHtml(ui.metadata.title)}</strong> · Tab <strong>"${escapeHtml(ui.selectedTab)}"</strong>. You will be asked to confirm before any row is written.
            </p>
            <form id="sheets-add-row-form" style="display:flex;flex-direction:column;gap:12px" novalidate>
              <div class="s-grid-2">
                <div class="s-form-group">
                  <label for="sh-add-name">Perfume Name *</label>
                  <input class="s-input" id="sh-add-name" type="text" required placeholder="Royal Blue Lotus Extrait" value="${escapeHtml(d.name)}" />
                </div>
                <div class="s-form-group">
                  <label for="sh-add-brand">Brand / House</label>
                  <input class="s-input" id="sh-add-brand" type="text" placeholder="Nefertum Atelier" value="${escapeHtml(d.brand)}" />
                </div>
              </div>
              <div class="s-grid-2">
                <div class="s-form-group">
                  <label for="sh-add-range">Range</label>
                  <select class="s-input" id="sh-add-range">
                    <option value="atelier" ${d.range === 'atelier' ? 'selected' : ''}>Atelier (Custom)</option>
                    <option value="expressions" ${d.range === 'expressions' ? 'selected' : ''}>Expressions (Inspired)</option>
                    <option value="curated" ${d.range === 'curated' ? 'selected' : ''}>Curated (Authentic)</option>
                  </select>
                </div>
                <div class="s-form-group">
                  <label for="sh-add-inspired">Inspired By (optional)</label>
                  <input class="s-input" id="sh-add-inspired" type="text" placeholder="e.g. Maison Francis Kurkdjian" value="${escapeHtml(d.inspiredBy)}" />
                </div>
              </div>
              <div class="s-grid-2">
                <div class="s-form-group">
                  <label for="sh-add-gender">Gender</label>
                  <select class="s-input" id="sh-add-gender">
                    <option value="Unisex" ${d.gender === 'Unisex' ? 'selected' : ''}>Unisex</option>
                    <option value="Men" ${d.gender === 'Men' ? 'selected' : ''}>Men</option>
                    <option value="Women" ${d.gender === 'Women' ? 'selected' : ''}>Women</option>
                  </select>
                </div>
                <div class="s-form-group">
                  <label for="sh-add-conc">Concentration</label>
                  <input class="s-input" id="sh-add-conc" type="text" placeholder="Extrait de Parfum (30%)" value="${escapeHtml(d.concentration)}" />
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px">
                <div class="s-form-group">
                  <label for="sh-add-6ml">6ml (BDT)</label>
                  <input class="s-input s-mono" id="sh-add-6ml" type="number" min="0" placeholder="250" value="${escapeHtml(d.price6ml)}" />
                </div>
                <div class="s-form-group">
                  <label for="sh-add-30ml">30ml (BDT)</label>
                  <input class="s-input s-mono" id="sh-add-30ml" type="number" min="0" placeholder="650" value="${escapeHtml(d.price30ml)}" />
                </div>
                <div class="s-form-group">
                  <label for="sh-add-50ml">50ml (BDT)</label>
                  <input class="s-input s-mono" id="sh-add-50ml" type="number" min="0" placeholder="950" value="${escapeHtml(d.price50ml)}" />
                </div>
                <div class="s-form-group">
                  <label for="sh-add-100ml">100ml / Bottle (BDT)</label>
                  <input class="s-input s-mono" id="sh-add-100ml" type="number" min="0" placeholder="1650" value="${escapeHtml(d.price100ml)}" />
                </div>
              </div>
              <div class="s-grid-2">
                <div class="s-form-group">
                  <label for="sh-add-accords">Main Accords (comma separated)</label>
                  <input class="s-input" id="sh-add-accords" type="text" placeholder="Woody, Amber, Oud" value="${escapeHtml(d.accords)}" />
                </div>
                <div class="s-form-group">
                  <label for="sh-add-desc">Short Description</label>
                  <input class="s-input" id="sh-add-desc" type="text" placeholder="Cold-macerated Dhaka extrait…" value="${escapeHtml(d.description)}" />
                </div>
              </div>
              <div>
                <button type="submit" class="s-btn s-btn--ink">Review &amp; Append Row to Google Sheet</button>
              </div>
            </form>
          `}
        </div>
      `;
    } else if (ui.activeSection === 'export') {
      const currentCount = getExportItemsForScope('current').length;
      const defaultAllCount = getExportItemsForScope('default_all').length;
      const top100Count = Math.min(100, defaultAllCount);

      sectionContentHtml = `
        <div class="s-sheets-box">
          <p class="s-sheets-section-title">Create a Brand-New Google Sheet for Your Perfume List</p>
          <p style="margin:0 0 12px;font-size:13px;color:var(--muted)">
            Exports NEFERTUM's structured perfume columns directly into your Google Drive so you can edit prices, notes, and inventory collaboratively in Google Sheets.
          </p>
          <form id="sheets-create-export-form" style="display:flex;flex-direction:column;gap:12px">
            <div class="s-grid-2">
              <div class="s-form-group">
                <label for="sh-exp-title">New Spreadsheet Title</label>
                <input class="s-input" id="sh-exp-title" type="text" required value="${escapeHtml(ui.exportTitle)}" />
              </div>
              <div class="s-form-group">
                <label for="sh-exp-tab">Worksheet Tab Name</label>
                <input class="s-input" id="sh-exp-tab" type="text" required value="${escapeHtml(ui.exportTab)}" />
              </div>
            </div>
            <div class="s-form-group">
              <label for="sh-exp-scope">Perfumes to Include</label>
              <select class="s-input" id="sh-exp-scope">
                <option value="current" ${ui.exportScope === 'current' ? 'selected' : ''}>Current Active Perfume List (${currentCount.toLocaleString('en-BD')} perfumes)</option>
                <option value="default_100" ${ui.exportScope === 'default_100' ? 'selected' : ''}>Starter Showcase — First ${top100Count} Perfumes</option>
                <option value="default_all" ${ui.exportScope === 'default_all' ? 'selected' : ''}>Full NEFERTUM Catalog (${defaultAllCount.toLocaleString('en-BD')} perfumes)</option>
              </select>
            </div>
            <div class="s-sheets-actions-row">
              <button type="submit" class="s-btn s-btn--ink">Create New Google Sheet</button>
              ${ui.metadata && ui.selectedTab ? `
                <button type="button" class="s-btn s-btn--ghost" id="btn-sheets-overwrite-selected">
                  Overwrite "${escapeHtml(ui.selectedTab)}" in "${escapeHtml(ui.metadata.title)}"
                </button>
              ` : ''}
            </div>
          </form>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="s-sheets-panel">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div style="font-size:13px;color:var(--muted)">
            Connected to Google Workspace as <strong style="color:var(--ink)">${escapeHtml(patron?.email || 'Google Account')}</strong>
          </div>
          <button type="button" class="s-btn s-btn--ghost" id="btn-sheets-disconnect" style="height:32px;padding:0 12px;font-size:12px">Disconnect Token</button>
        </div>

        ${activeBannerHtml}
        ${sectionTabsHtml}
        ${ui.busyMessage ? `<div class="s-alert" style="background:var(--bg);border:1px solid var(--line)">${escapeHtml(ui.busyMessage)}</div>` : ''}
        ${ui.errorMessage ? `<div class="s-alert s-alert--error">${escapeHtml(ui.errorMessage)}</div>` : ''}
        ${ui.statusMessage ? `<div class="s-alert s-alert--ok">${escapeHtml(ui.statusMessage)}</div>` : ''}
        ${renderConfirmationPanel()}
        ${sectionContentHtml}
      </div>
    `;

    // Wire common buttons
    document.getElementById('btn-sheets-restore-default')?.addEventListener('click', () => {
      window.NefertumExploreCatalog?.resetDefault?.();
      ui.statusMessage = 'Restored default NEFERTUM perfume list.';
      render();
    });

    document.getElementById('btn-sheets-disconnect')?.addEventListener('click', () => {
      sdk?.clearAccessToken?.();
      ui.pendingConfirm = null;
      ui.statusMessage = '';
      ui.errorMessage = '';
      render();
    });

    container.querySelectorAll('[data-sheets-section]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.activeSection = btn.dataset.sheetsSection;
        ui.pendingConfirm = null;
        render();
      });
    });

    // Confirmation dialog controls
    document.getElementById('btn-sheets-confirm-cancel')?.addEventListener('click', () => {
      ui.pendingConfirm = null;
      render();
    });

    document.getElementById('btn-sheets-confirm-proceed')?.addEventListener('click', async () => {
      const action = ui.pendingConfirm?.execute;
      ui.pendingConfirm = null;
      if (typeof action === 'function') {
        await action();
      }
    });

    // Section 1 handlers
    document.getElementById('btn-sheets-refresh-drive')?.addEventListener('click', () => {
      loadDriveFiles(ui.driveSearch);
    });

    document.getElementById('sheets-drive-search-form')?.addEventListener('submit', e => {
      e.preventDefault();
      ui.driveSearch = document.getElementById('sheets-drive-search-input')?.value.trim() || '';
      loadDriveFiles(ui.driveSearch);
    });

    document.getElementById('sheets-url-load-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const raw = document.getElementById('sheets-url-input')?.value.trim() || '';
      ui.urlInput = raw;
      const id = sdk?.extractSpreadsheetId?.(raw);
      if (!id) {
        ui.errorMessage = 'Please paste a valid Google Sheets URL (https://docs.google.com/spreadsheets/d/…) or Spreadsheet ID.';
        render();
        return;
      }
      openSpreadsheetById(id);
    });

    container.querySelectorAll('[data-drive-sheet-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.driveSheetId;
        if (id) openSpreadsheetById(id);
      });
    });

    container.querySelectorAll('[data-sheet-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.sheetTab;
        if (tab && ui.metadata?.spreadsheetId) {
          loadTabRows(ui.metadata.spreadsheetId, tab);
        }
      });
    });

    document.getElementById('btn-sheets-reload-tab')?.addEventListener('click', () => {
      if (ui.metadata?.spreadsheetId && ui.selectedTab) {
        loadTabRows(ui.metadata.spreadsheetId, ui.selectedTab);
      }
    });

    document.getElementById('btn-sheets-apply-replace')?.addEventListener('click', () => {
      applyParsedItemsToStorefront('replace');
    });

    document.getElementById('btn-sheets-apply-merge')?.addEventListener('click', () => {
      applyParsedItemsToStorefront('merge');
    });

    document.getElementById('btn-sheets-jump-explore')?.addEventListener('click', () => {
      closeOverlays?.();
      window.location.hash = '#/explore';
    });

    // Section 2: Add Perfume Row -> Mandatory Explicit Confirmation Dialog
    document.getElementById('sheets-add-row-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const name = document.getElementById('sh-add-name')?.value.trim() || '';
      if (!name) {
        ui.errorMessage = 'Please enter a perfume name before appending to the sheet.';
        render();
        return;
      }
      ui.addDraft = {
        name,
        brand: document.getElementById('sh-add-brand')?.value.trim() || 'Nefertum Atelier',
        inspiredBy: document.getElementById('sh-add-inspired')?.value.trim() || '',
        range: document.getElementById('sh-add-range')?.value || 'atelier',
        gender: document.getElementById('sh-add-gender')?.value || 'Unisex',
        concentration: document.getElementById('sh-add-conc')?.value.trim() || 'Extrait de Parfum (30%)',
        price6ml: document.getElementById('sh-add-6ml')?.value.trim() || '',
        price30ml: document.getElementById('sh-add-30ml')?.value.trim() || '',
        price50ml: document.getElementById('sh-add-50ml')?.value.trim() || '',
        price100ml: document.getElementById('sh-add-100ml')?.value.trim() || '',
        bottlePrice: document.getElementById('sh-add-100ml')?.value.trim() || document.getElementById('sh-add-50ml')?.value.trim() || '',
        accords: document.getElementById('sh-add-accords')?.value.trim() || 'Woody, Amber',
        description: document.getElementById('sh-add-desc')?.value.trim() || ''
      };
      const rowValues = sdk.buildSinglePerfumeRow(ui.addDraft);
      const targetTitle = ui.metadata?.title || 'Spreadsheet';
      const targetTab = ui.selectedTab;
      const targetId = ui.metadata?.spreadsheetId;

      ui.errorMessage = '';
      ui.pendingConfirm = {
        title: 'Append 1 Perfume Row',
        summary: `This will append 1 new row to tab "${targetTab}" in "${targetTitle}".`,
        bullets: [
          `Perfume: ${ui.addDraft.name} (${ui.addDraft.brand})`,
          `Range & Gender: ${ui.addDraft.range} · ${ui.addDraft.gender}`,
          `Prices (BDT): 6ml=${ui.addDraft.price6ml || '—'}, 30ml=${ui.addDraft.price30ml || '—'}, 50ml=${ui.addDraft.price50ml || '—'}, 100ml=${ui.addDraft.price100ml || '—'}`
        ],
        confirmText: 'Confirm & Append Row',
        execute: async () => {
          ui.busyMessage = `Appending "${ui.addDraft.name}" to "${targetTab}"…`;
          render();
          try {
            await sdk.appendPerfumeRow(getToken(), targetId, targetTab, rowValues);
            ui.statusMessage = `Appended "${ui.addDraft.name}" to "${targetTitle}" (${targetTab}).`;
            ui.addDraft.name = '';
            ui.addDraft.description = '';
            showToast?.(`Added "${name}" to Google Sheets`);
            await loadTabRows(targetId, targetTab);
            if (window.NefertumExploreCatalog?.getActiveSheetSource?.()?.spreadsheetId === targetId) {
              applyParsedItemsToStorefront(window.NefertumExploreCatalog.getActiveSheetSource().mode || 'replace');
            }
          } catch (err) {
            handleApiError(err, 'Unable to append perfume row to Google Sheets.');
          }
        }
      };
      render();
    });

    // Section 3: Create New Sheet -> Mandatory Explicit Confirmation Dialog
    document.getElementById('sheets-create-export-form')?.addEventListener('submit', e => {
      e.preventDefault();
      ui.exportTitle = document.getElementById('sh-exp-title')?.value.trim() || 'NEFERTUM Perfume List';
      ui.exportTab = document.getElementById('sh-exp-tab')?.value.trim() || 'Perfume List';
      ui.exportScope = document.getElementById('sh-exp-scope')?.value || 'current';

      const items = getExportItemsForScope(ui.exportScope);
      const rows = sdk.serializeCatalogToSheetRows(items);
      ui.errorMessage = '';
      ui.pendingConfirm = {
        title: 'Create New Google Spreadsheet',
        summary: `This will create a new Google Sheet in your Google Drive and write ${items.length.toLocaleString('en-BD')} perfumes (plus 1 header row).`,
        bullets: [
          `Spreadsheet Title: "${ui.exportTitle}"`,
          `Worksheet Tab: "${ui.exportTab}"`,
          `Total Rows Written: ${rows.length.toLocaleString('en-BD')} rows × ${sdk.SHEET_HEADERS.length} columns`
        ],
        confirmText: 'Confirm & Create Sheet',
        execute: async () => {
          ui.busyMessage = `Creating "${ui.exportTitle}" and writing ${items.length.toLocaleString('en-BD')} perfumes…`;
          render();
          try {
            const created = await sdk.createPerfumeSpreadsheet(getToken(), ui.exportTitle, ui.exportTab, rows);
            ui.statusMessage = `Created "${created.title}" with ${created.updatedRows.toLocaleString('en-BD')} rows in tab "${created.tabTitle}".`;
            showToast?.(`Created Google Sheet "${created.title}"`);
            ui.activeSection = 'browse';
            await loadDriveFiles('');
            await openSpreadsheetById(created.spreadsheetId);
          } catch (err) {
            handleApiError(err, 'Unable to create Google Spreadsheet.');
          }
        }
      };
      render();
    });

    // Section 3B: Overwrite Existing Selected Tab -> Mandatory Explicit Confirmation Dialog
    document.getElementById('btn-sheets-overwrite-selected')?.addEventListener('click', () => {
      if (!ui.metadata?.spreadsheetId || !ui.selectedTab) return;
      ui.exportScope = document.getElementById('sh-exp-scope')?.value || 'current';
      const items = getExportItemsForScope(ui.exportScope);
      const rows = sdk.serializeCatalogToSheetRows(items);
      const targetId = ui.metadata.spreadsheetId;
      const targetTitle = ui.metadata.title;
      const targetTab = ui.selectedTab;

      ui.errorMessage = '';
      ui.pendingConfirm = {
        title: 'Overwrite Existing Sheet Tab',
        summary: `WARNING: This will clear all existing data in tab "${targetTab}" of "${targetTitle}" and replace it with ${items.length.toLocaleString('en-BD')} perfumes.`,
        bullets: [
          `Target Spreadsheet: "${targetTitle}"`,
          `Target Tab: "${targetTab}"`,
          `Replacement Payload: ${rows.length.toLocaleString('en-BD')} rows (1 header + ${items.length.toLocaleString('en-BD')} perfumes)`
        ],
        confirmText: 'Confirm & Overwrite Tab',
        execute: async () => {
          ui.busyMessage = `Writing ${rows.length.toLocaleString('en-BD')} rows to "${targetTab}"…`;
          render();
          try {
            const res = await sdk.overwriteSheetTabValues(getToken(), targetId, targetTab, rows);
            ui.statusMessage = `Updated "${targetTitle}" (${targetTab}) with ${res.updatedRows.toLocaleString('en-BD')} rows.`;
            showToast?.(`Synced ${items.length} perfumes to Google Sheets`);
            ui.activeSection = 'browse';
            await loadTabRows(targetId, targetTab);
          } catch (err) {
            handleApiError(err, 'Unable to overwrite Google Sheet tab.');
          }
        }
      };
      render();
    });
  }

  function open() {
    ui.pendingConfirm = null;
    render();
    openOverlay?.(document.getElementById('modal-sheets'));
    if (getToken() && !ui.driveLoaded) {
      loadDriveFiles('');
    }
  }

  // React to Firebase Auth sign-out / token state changes while modal is open
  window.addEventListener('nefertum:firebase-auth', () => {
    if (document.getElementById('modal-sheets')?.classList.contains('is-open')) {
      render();
    }
  });

  return { open, render };
}
