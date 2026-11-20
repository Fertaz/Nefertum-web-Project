/**
 * NEFERTUM Google Drive & Google Sheets Client-Side REST API Wrapper
 * Strictly uses in-memory OAuth Bearer tokens acquired via Firebase GoogleAuthProvider.
 * Never hardcodes sheet tab names — always discovers tabs dynamically via spreadsheet metadata.
 */

import { quoteSheetTab } from './parser.ts';

export class WorkspaceApiError extends Error {
  status: number;
  isAuthError: boolean;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
    this.isAuthError = status === 401 || status === 403;
    this.details = details;
  }
}

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
  index: number;
  rowCount: number;
  columnCount: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheets: SheetTabInfo[];
}

async function googleFetch<T>(accessToken: string, url: string, init: RequestInit = {}): Promise<T> {
  if (!accessToken) {
    throw new WorkspaceApiError('Google Sheets session expired. Please sign in with Google again.', 401);
  }

  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  let payload: any = null;
  try {
    payload = await res.json();
  } catch (_) {}

  if (!res.ok) {
    const apiMessage =
      payload?.error?.message ||
      (res.status === 401
        ? 'Your Google access token expired. Please click "Sign in with Google" to reconnect.'
        : res.status === 403
          ? 'Permission denied by Google Sheets/Drive. Re-sign in and grant spreadsheet access.'
          : res.status === 404
            ? 'Spreadsheet not found or you do not have permission to view it.'
            : `Google API request failed (${res.status})`);
    throw new WorkspaceApiError(apiMessage, res.status, payload);
  }

  return payload as T;
}

/**
 * Lists Google Spreadsheets accessible in the signed-in user's Google Drive.
 */
export async function listDriveSpreadsheets(
  accessToken: string,
  searchTerm = ''
): Promise<DriveSpreadsheetFile[]> {
  const escaped = String(searchTerm || '')
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");

  const qParts = [
    "mimeType='application/vnd.google-apps.spreadsheet'",
    'trashed=false',
  ];
  if (escaped) {
    qParts.push(`name contains '${escaped}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '30',
  });

  const data = await googleFetch<{ files?: DriveSpreadsheetFile[] }>(
    accessToken,
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`
  );
  return Array.isArray(data.files) ? data.files : [];
}

/**
 * Fetches dynamic spreadsheet metadata including exact tab names (never assumes "Sheet1").
 */
export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const fields = 'spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,index,gridProperties)';
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent(fields)}`;
  const data = await googleFetch<any>(accessToken, url);

  const sheets: SheetTabInfo[] = (Array.isArray(data.sheets) ? data.sheets : []).map((s: any, idx: number) => ({
    sheetId: Number(s?.properties?.sheetId ?? idx),
    title: String(s?.properties?.title ?? `Sheet ${idx + 1}`),
    index: Number(s?.properties?.index ?? idx),
    rowCount: Number(s?.properties?.gridProperties?.rowCount ?? 1000),
    columnCount: Number(s?.properties?.gridProperties?.columnCount ?? 26),
  }));

  return {
    spreadsheetId: String(data.spreadsheetId || spreadsheetId),
    spreadsheetUrl: String(data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`),
    title: String(data.properties?.title || 'Untitled Spreadsheet'),
    sheets,
  };
}

/**
 * Reads cell rows from a specific spreadsheet tab using A1 notation.
 */
export async function readSheetTabValues(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  maxRows = 2500
): Promise<string[][]> {
  const range = `${quoteSheetTab(tabTitle)}!A1:Z${Math.max(50, Math.min(5000, maxRows))}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?majorDimension=ROWS`;
  const data = await googleFetch<{ values?: string[][] }>(accessToken, url);
  return Array.isArray(data.values) ? data.values : [];
}

/**
 * Creates a brand-new Google Spreadsheet and populates it with NEFERTUM perfume list rows.
 * Caller MUST collect explicit user confirmation before invoking.
 */
export async function createPerfumeSpreadsheet(
  accessToken: string,
  title: string,
  tabTitle: string,
  rows: string[][]
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string; tabTitle: string; updatedRows: number }> {
  const cleanTitle = String(title || 'NEFERTUM Perfume List').trim();
  const cleanTab = String(tabTitle || 'Perfume List').trim();

  const created = await googleFetch<any>(
    accessToken,
    'https://sheets.googleapis.com/v4/spreadsheets',
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title: cleanTitle },
        sheets: [{ properties: { title: cleanTab } }],
      }),
    }
  );

  const spreadsheetId = String(created.spreadsheetId);
  const actualTabTitle = String(created.sheets?.[0]?.properties?.title || cleanTab);
  const spreadsheetUrl = String(
    created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`
  );

  let updatedRows = 0;
  if (Array.isArray(rows) && rows.length > 0) {
    const range = `${quoteSheetTab(actualTabTitle)}!A1`;
    const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
    const putRes = await googleFetch<any>(accessToken, putUrl, {
      method: 'PUT',
      body: JSON.stringify({ values: rows }),
    });
    updatedRows = Number(putRes.updatedRows ?? rows.length);
  }

  return {
    spreadsheetId,
    spreadsheetUrl,
    title: cleanTitle,
    tabTitle: actualTabTitle,
    updatedRows,
  };
}

/**
 * Clears and writes NEFERTUM perfume list rows to an existing spreadsheet tab.
 * Caller MUST collect explicit user confirmation before invoking.
 */
export async function overwriteSheetTabValues(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  rows: string[][]
): Promise<{ updatedRows: number; updatedCells: number }> {
  const clearRange = `${quoteSheetTab(tabTitle)}!A1:Z5000`;
  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(clearRange)}:clear`;
  await googleFetch<any>(accessToken, clearUrl, {
    method: 'POST',
    body: JSON.stringify({}),
  });

  const writeRange = `${quoteSheetTab(tabTitle)}!A1`;
  const putUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`;
  const res = await googleFetch<any>(accessToken, putUrl, {
    method: 'PUT',
    body: JSON.stringify({ values: rows }),
  });

  return {
    updatedRows: Number(res.updatedRows ?? rows.length),
    updatedCells: Number(res.updatedCells ?? 0),
  };
}

/**
 * Appends a single perfume row to the selected spreadsheet tab.
 * Caller MUST collect explicit user confirmation before invoking.
 */
export async function appendPerfumeRow(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  row: string[]
): Promise<{ updatedRange: string; updatedRows: number }> {
  const range = `${quoteSheetTab(tabTitle)}!A1`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
  const res = await googleFetch<any>(accessToken, url, {
    method: 'POST',
    body: JSON.stringify({ values: [row] }),
  });

  return {
    updatedRange: String(res?.updates?.updatedRange || range),
    updatedRows: Number(res?.updates?.updatedRows ?? 1),
  };
}
