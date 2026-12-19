import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  MimarDatabase,
  NavigationSection,
  ToastMessage,
} from '../types/mimar';
import { createEmptyDatabase, uid } from '../data/defaults';
import {
  addRecentFile,
  buildMimarFileName,
  clearRecoverySnapshot,
  getRecentFiles,
  loadRecoverySnapshot,
  packMimarArchive,
  RecentFileEntry,
  RecoveryMeta,
  saveRecoverySnapshot,
  unpackMimarArchive,
  writeMimarFileHandleOrDownload,
} from '../engine/mimarFile';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
}

export interface NavigationContextTarget {
  buildingId?: string;
  activityId?: string;
  contractorId?: string;
  statementId?: string;
  tab?: string;
}

interface MimarContextValue {
  db: MimarDatabase | null;
  fileName: string;
  hasUnsavedChanges: boolean;
  lastSavedAt: string | null;
  lastSnapshotAt: string | null;
  savingState: 'idle' | 'saving' | 'saved' | 'error';
  recoveryAvailable: { meta: RecoveryMeta; db: MimarDatabase } | null;
  recentFiles: RecentFileEntry[];
  activeSection: NavigationSection;
  navTarget: NavigationContextTarget | null;
  navigate: (section: NavigationSection, target?: NavigationContextTarget) => void;
  clearNavTarget: () => void;
  createNewCompany: (params: {
    companyName: string;
    logoDataUrl: string | null;
    supervisingEngineerDefault?: string;
    currency?: string;
  }) => Promise<void>;
  openMimarFile: (file: File, handle?: FileSystemFileHandle | null) => Promise<void>;
  resumeRecovery: () => void;
  discardRecovery: () => Promise<void>;
  saveToFile: (forceSaveAs?: boolean) => Promise<boolean>;
  closeCompanyFile: () => void;
  updateDb: (updater: (prev: MimarDatabase) => MimarDatabase) => void;
  toasts: ToastMessage[];
  notify: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  confirmDialog: ConfirmOptions | null;
  requestConfirm: (opts: ConfirmOptions) => void;
  closeConfirm: () => void;
}

const MimarContext = createContext<MimarContextValue | null>(null);

export function MimarProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<MimarDatabase | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [fileHandle, setFileHandle] = useState<FileSystemFileHandle | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [lastSnapshotAt, setLastSnapshotAt] = useState<string | null>(null);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [recoveryAvailable, setRecoveryAvailable] = useState<{ meta: RecoveryMeta; db: MimarDatabase } | null>(null);
  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>([]);
  const [activeSection, setActiveSection] = useState<NavigationSection>('dashboard');
  const [navTarget, setNavTarget] = useState<NavigationContextTarget | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmOptions | null>(null);

  const dbRef = useRef<MimarDatabase | null>(null);
  const fileNameRef = useRef<string>('');
  const fileHandleRef = useRef<FileSystemFileHandle | null>(null);
  const unsavedRef = useRef<boolean>(false);

  dbRef.current = db;
  fileNameRef.current = fileName;
  fileHandleRef.current = fileHandle;
  unsavedRef.current = hasUnsavedChanges;

  const notify = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const requestConfirm = useCallback((opts: ConfirmOptions) => {
    setConfirmDialog(opts);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  const navigate = useCallback((section: NavigationSection, target?: NavigationContextTarget) => {
    setActiveSection(section);
    setNavTarget(target || null);
  }, []);

  const clearNavTarget = useCallback(() => {
    setNavTarget(null);
  }, []);

  // Load recovery snapshot & recent list on boot
  useEffect(() => {
    (async () => {
      const [rec, recents] = await Promise.all([loadRecoverySnapshot(), getRecentFiles()]);
      if (rec) setRecoveryAvailable(rec);
      setRecentFiles(recents);
    })();
  }, []);

  // Save immediate atomic recovery snapshot on every DB change
  const persistSnapshot = useCallback(async (nextDb: MimarDatabase, nextFileName: string, dirty: boolean) => {
    try {
      const meta = await saveRecoverySnapshot(nextDb, nextFileName, dirty);
      setLastSnapshotAt(meta.lastSavedAt);
    } catch {
      // Silently fail snapshot if storage blocked
    }
  }, []);

  const updateDb = useCallback(
    (updater: (prev: MimarDatabase) => MimarDatabase) => {
      setDb((prev) => {
        if (!prev) return prev;
        const updated = {
          ...updater(prev),
          lastModifiedAt: new Date().toISOString(),
        };
        setHasUnsavedChanges(true);
        setSavingState('idle');
        void persistSnapshot(updated, fileNameRef.current || buildMimarFileName(updated.company.name), true);
        return updated;
      });
    },
    [persistSnapshot]
  );

  const createNewCompany = useCallback(
    async (params: {
      companyName: string;
      logoDataUrl: string | null;
      supervisingEngineerDefault?: string;
      currency?: string;
    }) => {
      const newDb = createEmptyDatabase(params);
      const suggested = buildMimarFileName(params.companyName);
      setDb(newDb);
      setFileName(suggested);
      setFileHandle(null);
      setHasUnsavedChanges(false);
      setActiveSection('dashboard');
      const now = new Date().toISOString();
      setLastSavedAt(now);
      await persistSnapshot(newDb, suggested, false);
      await addRecentFile({
        fileId: newDb.fileId,
        companyName: newDb.company.name,
        fileName: suggested,
        lastOpenedAt: now,
      });
      setRecentFiles(await getRecentFiles());
      setRecoveryAvailable(null);
      notify(`تم إنشاء ملف الشركة "${newDb.company.name}" بنجاح. يمكنك حفظه كملف .mimar في أي وقت.`, 'success');
    },
    [notify, persistSnapshot]
  );

  const openMimarFile = useCallback(
    async (file: File, handle: FileSystemFileHandle | null = null) => {
      const loaded = await unpackMimarArchive(file);
      const name = file.name.toLowerCase().endsWith('.mimar') ? file.name : buildMimarFileName(loaded.company.name);
      setDb(loaded);
      setFileName(name);
      setFileHandle(handle);
      setHasUnsavedChanges(false);
      setActiveSection('dashboard');
      const now = new Date().toISOString();
      setLastSavedAt(now);
      await persistSnapshot(loaded, name, false);
      await addRecentFile({
        fileId: loaded.fileId,
        companyName: loaded.company.name,
        fileName: name,
        lastOpenedAt: now,
      });
      setRecentFiles(await getRecentFiles());
      setRecoveryAvailable(null);
      notify(`تم فتح ملف "${loaded.company.name}" بجميع البيانات والمرفقات الداخلية.`, 'success');
    },
    [notify, persistSnapshot]
  );

  const resumeRecovery = useCallback(() => {
    if (!recoveryAvailable) return;
    setDb(recoveryAvailable.db);
    setFileName(recoveryAvailable.meta.fileName);
    setFileHandle(null);
    setHasUnsavedChanges(recoveryAvailable.meta.hasUnsavedChanges);
    setLastSnapshotAt(recoveryAvailable.meta.lastSavedAt);
    setLastSavedAt(recoveryAvailable.meta.lastSavedAt);
    setActiveSection('dashboard');
    setRecoveryAvailable(null);
    notify('تمت استعادة آخر نسخة محفوظة تلقائياً بنجاح.', 'success');
  }, [notify, recoveryAvailable]);

  const discardRecovery = useCallback(async () => {
    await clearRecoverySnapshot();
    setRecoveryAvailable(null);
    notify('تم حذف نسخة الاستعادة المؤقتة.', 'info');
  }, [notify]);

  const saveToFile = useCallback(
    async (forceSaveAs = false): Promise<boolean> => {
      const currentDb = dbRef.current;
      if (!currentDb) return false;
      setSavingState('saving');
      try {
        const blob = await packMimarArchive(currentDb);
        const suggested = fileNameRef.current || buildMimarFileName(currentDb.company.name);
        const result = await writeMimarFileHandleOrDownload(
          blob,
          suggested,
          fileHandleRef.current,
          forceSaveAs
        );
        setFileHandle(result.handle);
        setFileName(result.fileName);
        setHasUnsavedChanges(false);
        const now = new Date().toISOString();
        setLastSavedAt(now);
        setSavingState('saved');
        await persistSnapshot(currentDb, result.fileName, false);
        await addRecentFile({
          fileId: currentDb.fileId,
          companyName: currentDb.company.name,
          fileName: result.fileName,
          lastOpenedAt: now,
        });
        setRecentFiles(await getRecentFiles());
        if (result.mode === 'direct') {
          notify(`تم حفظ الملف "${result.fileName}" بنجاح.`, 'success');
        } else {
          notify(`تم تصدير وحفظ ملف "${result.fileName}" إلى جهازك.`, 'success');
        }
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setSavingState('idle');
          return false;
        }
        setSavingState('error');
        notify('حدث خطأ أثناء حفظ ملف .mimar. لم يتم فقدان أي تعديلات من الذاكرة.', 'error');
        return false;
      }
    },
    [notify, persistSnapshot]
  );

  const performClose = useCallback(() => {
    setDb(null);
    setFileName('');
    setFileHandle(null);
    setHasUnsavedChanges(false);
    setSavingState('idle');
    setActiveSection('dashboard');
    setNavTarget(null);
    void loadRecoverySnapshot().then((r) => setRecoveryAvailable(r));
  }, []);

  const closeCompanyFile = useCallback(() => {
    if (unsavedRef.current) {
      requestConfirm({
        title: 'توجد تعديلات غير مصدّرة إلى ملف .mimar',
        message:
          'تم حفظ نسخة استعادة تلقائية داخل المتصفح، ولكن يوصى بتنزيل أو حفظ ملف .mimar على جهازك قبل إغلاق الشركة لضمان نقل جميع البيانات والمرفقات.',
        confirmLabel: 'إغلاق على أي حال',
        cancelLabel: 'البقاء والحفظ',
        variant: 'danger',
        onConfirm: performClose,
      });
      return;
    }
    performClose();
  }, [performClose, requestConfirm]);

  // Ctrl + S keyboard shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        if (!dbRef.current) return;
        e.preventDefault();
        void saveToFile(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [saveToFile]);

  // Auto-save every 5 minutes (configurable in Settings)
  useEffect(() => {
    if (!db) return;
    const minutes = Math.max(1, db.settings.autoSaveMinutes || 5);
    const interval = setInterval(() => {
      const currentDb = dbRef.current;
      if (!currentDb) return;
      void persistSnapshot(currentDb, fileNameRef.current, unsavedRef.current);
      // If a direct writable file handle exists and there are unsaved changes, write silently
      if (fileHandleRef.current && unsavedRef.current) {
        packMimarArchive(currentDb)
          .then((blob) =>
            writeMimarFileHandleOrDownload(blob, fileNameRef.current, fileHandleRef.current, false)
          )
          .then(() => {
            setHasUnsavedChanges(false);
            setLastSavedAt(new Date().toISOString());
            setSavingState('saved');
          })
          .catch(() => {
            // Keep snapshot safe even if handle permission expired
          });
      }
    }, minutes * 60 * 1000);
    return () => clearInterval(interval);
  }, [db?.fileId, db?.settings.autoSaveMinutes, persistSnapshot]);

  // Warn before accidentally closing browser tab with unsaved .mimar file changes
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (dbRef.current && unsavedRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, []);

  return (
    <MimarContext.Provider
      value={{
        db,
        fileName,
        hasUnsavedChanges,
        lastSavedAt,
        lastSnapshotAt,
        savingState,
        recoveryAvailable,
        recentFiles,
        activeSection,
        navTarget,
        navigate,
        clearNavTarget,
        createNewCompany,
        openMimarFile,
        resumeRecovery,
        discardRecovery,
        saveToFile,
        closeCompanyFile,
        updateDb,
        toasts,
        notify,
        dismissToast,
        confirmDialog,
        requestConfirm,
        closeConfirm,
      }}
    >
      {children}
    </MimarContext.Provider>
  );
}

export function useMimar(): MimarContextValue {
  const ctx = useContext(MimarContext);
  if (!ctx) throw new Error('useMimar must be used inside MimarProvider');
  return ctx;
}
