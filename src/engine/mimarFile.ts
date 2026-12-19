import JSZip from 'jszip';
import { get, set, del } from 'idb-keyval';
import { MimarDatabase } from '../types/mimar';

const RECOVERY_DB_KEY = 'mimar_pro_recovery_snapshot_v1';
const RECOVERY_META_KEY = 'mimar_pro_recovery_meta_v1';
const RECENT_FILES_KEY = 'mimar_pro_recent_files_v1';

export interface RecoveryMeta {
  fileId: string;
  companyName: string;
  fileName: string;
  lastSavedAt: string;
  hasUnsavedChanges: boolean;
}

export interface RecentFileEntry {
  fileId: string;
  companyName: string;
  fileName: string;
  lastOpenedAt: string;
}

export interface MimarFileManifest {
  format: 'MIMAR_PRO_ARCHIVE';
  version: number;
  fileId: string;
  companyName: string;
  exportedAt: string;
  attachmentCount: number;
}

// Convert base64 dataUrl into binary Uint8Array and back for real ZIP embedded storage
function dataUrlToParts(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mime, bytes };
}

function uint8ToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || 'MIMAR_Company';
}

export function buildMimarFileName(companyName: string): string {
  const base = sanitizeFileName(companyName);
  return base.toLowerCase().endsWith('.mimar') ? base : `${base}.mimar`;
}

/**
 * Serializes the complete MIMAR relational database, company logo,
 * and all embedded photos/attachments into a real portable `.mimar` ZIP archive.
 */
export async function packMimarArchive(db: MimarDatabase): Promise<Blob> {
  const zip = new JSZip();

  // Extract company logo into assets/ inside the .mimar archive
  const clonedCompany = { ...db.company };
  let logoPath: string | null = null;
  if (db.company.logoDataUrl) {
    const logoParts = dataUrlToParts(db.company.logoDataUrl);
    if (logoParts) {
      const ext = logoParts.mime.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
      logoPath = `assets/company_logo.${ext}`;
      zip.file(logoPath, logoParts.bytes);
      clonedCompany.logoDataUrl = `__ARCHIVE_REF__:${logoPath}:${logoParts.mime}`;
    }
  }

  // Extract all embedded photos/attachments into attachments/ inside the .mimar archive
  const packedAttachments = db.attachments.map((att) => {
    const parts = dataUrlToParts(att.dataUrl);
    if (!parts) return att;
    const ext = att.fileName.split('.').pop() || parts.mime.split('/')[1] || 'bin';
    const archivePath = `attachments/${att.id}.${ext.replace(/[^a-zA-Z0-9]/g, '')}`;
    zip.file(archivePath, parts.bytes);
    return {
      ...att,
      dataUrl: `__ARCHIVE_REF__:${archivePath}:${parts.mime}`,
    };
  });

  const payloadDb: MimarDatabase = {
    ...db,
    lastModifiedAt: new Date().toISOString(),
    company: clonedCompany,
    attachments: packedAttachments,
  };

  const manifest: MimarFileManifest = {
    format: 'MIMAR_PRO_ARCHIVE',
    version: 1,
    fileId: db.fileId,
    companyName: db.company.name,
    exportedAt: payloadDb.lastModifiedAt,
    attachmentCount: db.attachments.length,
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('database.json', JSON.stringify(payloadDb));

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

/**
 * Opens and validates a `.mimar` archive file, restoring the relational database,
 * company logo, and every embedded attachment from inside the file itself.
 */
export async function unpackMimarArchive(file: Blob): Promise<MimarDatabase> {
  const zip = await JSZip.loadAsync(file);
  const manifestFile = zip.file('manifest.json');
  const dbFile = zip.file('database.json');

  if (!manifestFile || !dbFile) {
    throw new Error('الملف المحدد ليس ملف MIMAR PRO صالحاً (بنية الأرشيف غير مكتملة).');
  }

  const manifest = JSON.parse(await manifestFile.async('string')) as MimarFileManifest;
  if (manifest.format !== 'MIMAR_PRO_ARCHIVE') {
    throw new Error('صيغة الملف غير مدعومة. يرجى اختيار ملف بامتداد .mimar.');
  }

  const rawDb = JSON.parse(await dbFile.async('string')) as MimarDatabase;

  // Restore company logo from archive
  if (rawDb.company.logoDataUrl && rawDb.company.logoDataUrl.startsWith('__ARCHIVE_REF__:')) {
    const [, archivePath, mime] = rawDb.company.logoDataUrl.split(':');
    const logoEntry = zip.file(archivePath);
    if (logoEntry) {
      const bytes = await logoEntry.async('uint8array');
      rawDb.company.logoDataUrl = uint8ToDataUrl(bytes, mime || 'image/png');
    } else {
      rawDb.company.logoDataUrl = null;
    }
  }

  // Restore all attachments from archive
  rawDb.attachments = await Promise.all(
    (rawDb.attachments || []).map(async (att) => {
      if (att.dataUrl && att.dataUrl.startsWith('__ARCHIVE_REF__:')) {
        const [, archivePath, mime] = att.dataUrl.split(':');
        const entry = zip.file(archivePath);
        if (entry) {
          const bytes = await entry.async('uint8array');
          return {
            ...att,
            dataUrl: uint8ToDataUrl(bytes, mime || att.mimeType || 'application/octet-stream'),
          };
        }
      }
      return att;
    })
  );

  return rawDb;
}

/**
 * Triggers downloading the `.mimar` file when File System Access API is unavailable
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Atomic recovery snapshot storage in IndexedDB for crash protection & instant reload recovery.
 */
export async function saveRecoverySnapshot(
  db: MimarDatabase,
  fileName: string,
  hasUnsavedChanges: boolean
): Promise<RecoveryMeta> {
  const meta: RecoveryMeta = {
    fileId: db.fileId,
    companyName: db.company.name,
    fileName,
    lastSavedAt: new Date().toISOString(),
    hasUnsavedChanges,
  };
  await set(RECOVERY_DB_KEY, db);
  await set(RECOVERY_META_KEY, meta);
  return meta;
}

export async function loadRecoverySnapshot(): Promise<{
  db: MimarDatabase;
  meta: RecoveryMeta;
} | null> {
  try {
    const db = (await get(RECOVERY_DB_KEY)) as MimarDatabase | undefined;
    const meta = (await get(RECOVERY_META_KEY)) as RecoveryMeta | undefined;
    if (!db || !meta || !db.company?.name) return null;
    return { db, meta };
  } catch {
    return null;
  }
}

export async function clearRecoverySnapshot(): Promise<void> {
  await del(RECOVERY_DB_KEY);
  await del(RECOVERY_META_KEY);
}

export async function addRecentFile(entry: RecentFileEntry): Promise<void> {
  const current = ((await get(RECENT_FILES_KEY)) as RecentFileEntry[] | undefined) || [];
  const next = [entry, ...current.filter((item) => item.fileId !== entry.fileId)].slice(0, 6);
  await set(RECENT_FILES_KEY, next);
}

export async function getRecentFiles(): Promise<RecentFileEntry[]> {
  try {
    return ((await get(RECENT_FILES_KEY)) as RecentFileEntry[] | undefined) || [];
  } catch {
    return [];
  }
}

/**
 * Writes a `.mimar` file via File System Access API when supported, or falls back to file download.
 */
export async function writeMimarFileHandleOrDownload(
  blob: Blob,
  suggestedName: string,
  existingHandle: FileSystemFileHandle | null,
  forceSaveAs = false
): Promise<{ handle: FileSystemFileHandle | null; fileName: string; mode: 'direct' | 'download' }> {
  const win = window as unknown as {
    showSaveFilePicker?: (opts?: unknown) => Promise<FileSystemFileHandle>;
  };

  try {
    if (!forceSaveAs && existingHandle) {
      const writable = await existingHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { handle: existingHandle, fileName: existingHandle.name, mode: 'direct' };
    }

    if (typeof win.showSaveFilePicker === 'function') {
      const handle = await win.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: 'ملف شركة MIMAR PRO (.mimar)',
            accept: { 'application/x-mimar': ['.mimar'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { handle, fileName: handle.name, mode: 'direct' };
    }
  } catch (err) {
    // User cancelled save picker dialog
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // Cross-origin iframe security restriction -> fall back cleanly to download
  }

  downloadBlob(blob, suggestedName);
  return { handle: null, fileName: suggestedName, mode: 'download' };
}

export async function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذر قراءة الملف المرفق.'));
    reader.readAsDataURL(file);
  });
}
