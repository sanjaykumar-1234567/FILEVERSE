import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityEvent,
  AppSettings,
  CloudStatus,
  FileRecord,
  FolderRecord,
  NavModule,
  ToastMessage,
  WorkspaceRecord,
} from '../types/fileverse';
import { ingestBrowserFile } from '../services/fileEngine';
import { emitSystemEvent } from '../services/events/eventBus';
import { storageAdapter } from '../services/storageAdapter';
import { createId } from '../utils/format';

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface FileverseContextValue {
  activeModule: NavModule;
  setActiveModule: (mod: NavModule) => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  files: FileRecord[];
  allFilesIncludingDemo: FileRecord[];
  folders: FolderRecord[];
  workspaces: WorkspaceRecord[];
  activities: ActivityEvent[];
  settings: AppSettings;
  cloudStatus: CloudStatus;
  loading: boolean;
  uploadProgress: { active: boolean; current: number; total: number; currentName: string };
  previewFile: FileRecord | null;
  setPreviewFile: (f: FileRecord | null) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  confirmState: ConfirmState | null;
  requestConfirm: (state: ConfirmState) => void;
  closeConfirm: () => void;
  uploadFiles: (fileList: FileList | File[], folderId?: string | null) => Promise<FileRecord[]>;
  importFromFileSystemPicker: (folderId?: string | null) => Promise<void>;
  createFolder: (name: string, parentId?: string | null, color?: string) => Promise<FolderRecord>;
  renameFolder: (folderId: string, newName: string) => Promise<void>;
  updateFile: (updated: FileRecord) => Promise<void>;
  renameFile: (file: FileRecord, newName: string) => Promise<void>;
  deleteFileSafely: (file: FileRecord) => void;
  deleteMultipleFilesSafely: (filesToDelete: FileRecord[]) => void;
  saveWorkspace: (ws: WorkspaceRecord) => Promise<void>;
  logActivity: (action: string, target: string, module: NavModule) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  resetDemoDataset: () => Promise<void>;
  refreshAll: () => Promise<void>;
}

const FileverseContext = createContext<FileverseContextValue | null>(null);

export const FileverseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeModule, setActiveModule] = useState<NavModule>('overview');
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [rawFiles, setRawFiles] = useState<FileRecord[]>([]);
  const [rawFolders, setRawFolders] = useState<FolderRecord[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceRecord[]>([]);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    showDemoData: true,
    hasCompletedOnboarding: false,
    aiEnabled: false,
    aiModel: 'gpt-4o-mini',
  });
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>(() => storageAdapter.getCloudStatus());
  const [loading, setLoading] = useState(true);
  const [uploadProgress, setUploadProgress] = useState({
    active: false,
    current: 0,
    total: 0,
    currentName: '',
  });
  const [previewFile, setPreviewFile] = useState<FileRecord | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = createId('toast');
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [f, fld, ws, act, cfg] = await Promise.all([
        storageAdapter.listFiles(),
        storageAdapter.listFolders(),
        storageAdapter.listWorkspaces(),
        storageAdapter.listActivities(),
        storageAdapter.getSettings(),
      ]);
      setRawFiles(f);
      setRawFolders(fld);
      setWorkspaces(ws);
      setActivities(act);
      setSettings(cfg);
      setCloudStatus(storageAdapter.getCloudStatus());
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Failed to load local IndexedDB store',
        description: err instanceof Error ? err.message : 'Unknown storage error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const files = useMemo(
    () => (settings.showDemoData ? rawFiles : rawFiles.filter((f) => !f.isDemo)),
    [rawFiles, settings.showDemoData]
  );

  const folders = useMemo(
    () => (settings.showDemoData ? rawFolders : rawFolders.filter((f) => !f.isDemo)),
    [rawFolders, settings.showDemoData]
  );

  const logActivity = useCallback(async (action: string, target: string, module: NavModule) => {
    const evt: ActivityEvent = {
      id: createId('act'),
      action,
      target,
      module,
      timestamp: Date.now(),
      isDemo: false,
    };
    await storageAdapter.addActivity(evt);
    setActivities((prev) => [evt, ...prev].slice(0, 40));
    await emitSystemEvent(action, module, { metadata: { target }, status: 'success' });
  }, []);

  const uploadFiles = useCallback(
    async (fileList: FileList | File[], folderId: string | null = null): Promise<FileRecord[]> => {
      const arr = Array.from(fileList);
      if (arr.length === 0) return [];

      setUploadProgress({ active: true, current: 0, total: arr.length, currentName: arr[0].name });
      const created: FileRecord[] = [];

      try {
        for (let i = 0; i < arr.length; i++) {
          const file = arr[i];
          setUploadProgress({ active: true, current: i + 1, total: arr.length, currentName: file.name });
          const rec = await ingestBrowserFile(file, folderId, settings);
          created.push(rec);
          await logActivity('Uploaded & indexed file', file.name, 'my-files');
        }
        setRawFiles((prev) => [...created, ...prev]);
        pushToast({
          type: 'success',
          title: `${created.length} file${created.length > 1 ? 's' : ''} added`,
          description: 'Stored locally in IndexedDB with SHA-256 fingerprint.',
        });
      } catch (err) {
        pushToast({
          type: 'error',
          title: 'Upload interrupted',
          description: err instanceof Error ? err.message : 'Could not store file locally.',
        });
      } finally {
        setUploadProgress({ active: false, current: 0, total: 0, currentName: '' });
      }
      return created;
    },
    [logActivity, pushToast, settings]
  );

  const importFromFileSystemPicker = useCallback(
    async (folderId: string | null = null) => {
      const win = window as unknown as {
        showOpenFilePicker?: (opts?: { multiple?: boolean }) => Promise<Array<{ getFile: () => Promise<File> }>>;
      };
      if (!win.showOpenFilePicker) {
        pushToast({
          type: 'info',
          title: 'File System Access API not supported in this browser',
          description: 'Use the standard Upload Files button or drag-and-drop instead.',
        });
        return;
      }
      try {
        const handles = await win.showOpenFilePicker({ multiple: true });
        const pickedFiles = await Promise.all(handles.map((h) => h.getFile()));
        await uploadFiles(pickedFiles, folderId);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        pushToast({
          type: 'error',
          title: 'File picker error',
          description: err instanceof Error ? err.message : 'Permission denied or cancelled.',
        });
      }
    },
    [pushToast, uploadFiles]
  );

  const createFolder = useCallback(
    async (name: string, parentId: string | null = null, color = '#3478FF') => {
      const folder: FolderRecord = {
        id: createId('fld'),
        name: name.trim(),
        parentId,
        createdAt: Date.now(),
        color,
        isDemo: false,
      };
      await storageAdapter.saveFolder(folder);
      setRawFolders((prev) => [...prev, folder]);
      await logActivity('Created folder', folder.name, 'my-files');
      pushToast({ type: 'success', title: `Folder "${folder.name}" created` });
      return folder;
    },
    [logActivity, pushToast]
  );

  const updateFile = useCallback(async (updated: FileRecord) => {
    await storageAdapter.saveFileMetadata(updated);
    setRawFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
  }, []);

  const renameFolder = useCallback(
    async (folderId: string, newName: string) => {
      const cleaned = newName.trim();
      if (!cleaned) return;
      const target = rawFolders.find((f) => f.id === folderId);
      if (!target) return;
      const updated = { ...target, name: cleaned };
      await storageAdapter.saveFolder(updated);
      setRawFolders((prev) => prev.map((f) => (f.id === folderId ? updated : f)));
      await logActivity('Renamed folder', `${target.name} → ${cleaned}`, 'my-files');
      pushToast({ type: 'success', title: `Renamed folder to "${cleaned}"` });
    },
    [logActivity, pushToast, rawFolders]
  );

  const renameFile = useCallback(
    async (file: FileRecord, newName: string) => {
      const cleaned = newName.trim();
      if (!cleaned || cleaned === file.name) return;
      const parts = cleaned.split('.');
      const ext = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : file.extension;
      const updated: FileRecord = {
        ...file,
        name: cleaned,
        extension: ext,
        lastModified: Date.now(),
      };
      await storageAdapter.saveFileMetadata(updated);
      setRawFiles((prev) => prev.map((f) => (f.id === file.id ? updated : f)));
      if (previewFile?.id === file.id) setPreviewFile(updated);
      await logActivity('Renamed file', `${file.name} → ${cleaned}`, 'my-files');
      pushToast({ type: 'success', title: `Renamed to "${cleaned}"` });
    },
    [logActivity, previewFile, pushToast]
  );

  const requestConfirm = useCallback((state: ConfirmState) => {
    setConfirmState(state);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState(null);
  }, []);

  const deleteFileSafely = useCallback(
    (file: FileRecord) => {
      requestConfirm({
        title: 'Delete file from FILEVERSE?',
        message: `Are you sure you want to remove "${file.name}"? ${
          file.isDemo
            ? 'This removes the sample demo entry from your local view.'
            : 'This permanently removes the local IndexedDB copy (your original OS file is untouched).'
        }`,
        confirmLabel: 'Delete File',
        danger: true,
        onConfirm: async () => {
          await storageAdapter.deleteFile(file.id);
          setRawFiles((prev) => prev.filter((f) => f.id !== file.id));
          await logActivity('Deleted file', file.name, 'my-files');
          pushToast({ type: 'info', title: `Removed "${file.name}"` });
          if (previewFile?.id === file.id) setPreviewFile(null);
        },
      });
    },
    [logActivity, previewFile, pushToast, requestConfirm]
  );

  const deleteMultipleFilesSafely = useCallback(
    (filesToDelete: FileRecord[]) => {
      if (filesToDelete.length === 0) return;
      requestConfirm({
        title: `Delete ${filesToDelete.length} selected files?`,
        message:
          'Review complete: these files will be removed from FILEVERSE local storage. Your original OS files outside the browser are never modified.',
        confirmLabel: `Delete ${filesToDelete.length} Files`,
        danger: true,
        onConfirm: async () => {
          for (const f of filesToDelete) {
            await storageAdapter.deleteFile(f.id);
          }
          const ids = new Set(filesToDelete.map((f) => f.id));
          setRawFiles((prev) => prev.filter((f) => !ids.has(f.id)));
          await logActivity(`Cleaned up ${filesToDelete.length} files`, 'SpaceSaver Cleanup', 'spacesaver');
          pushToast({
            type: 'success',
            title: `Removed ${filesToDelete.length} files`,
          });
        },
      });
    },
    [logActivity, pushToast, requestConfirm]
  );

  const saveWorkspace = useCallback(
    async (ws: WorkspaceRecord) => {
      await storageAdapter.saveWorkspace(ws);
      setWorkspaces((prev) => {
        const exists = prev.some((w) => w.id === ws.id);
        return exists ? prev.map((w) => (w.id === ws.id ? ws : w)) : [ws, ...prev];
      });
    },
    []
  );

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      storageAdapter.saveSettings(next);
      return next;
    });
  }, []);

  const resetDemoDataset = useCallback(async () => {
    await storageAdapter.resetDemoData();
    await refreshAll();
    pushToast({ type: 'success', title: 'Demo dataset restored' });
  }, [pushToast, refreshAll]);

  const contextValue = useMemo(
    () => ({
      activeModule,
      setActiveModule,
      globalSearchQuery,
      setGlobalSearchQuery,
      files,
      allFilesIncludingDemo: rawFiles,
      folders,
      workspaces,
      activities,
      settings,
      cloudStatus,
      loading,
      uploadProgress,
      previewFile,
      setPreviewFile,
      toasts,
      pushToast,
      dismissToast,
      confirmState,
      requestConfirm,
      closeConfirm,
      uploadFiles,
      importFromFileSystemPicker,
      createFolder,
      renameFolder,
      updateFile,
      renameFile,
      deleteFileSafely,
      deleteMultipleFilesSafely,
      saveWorkspace,
      logActivity,
      updateSettings,
      resetDemoDataset,
      refreshAll,
    }),
    [
      activeModule,
      activities,
      closeConfirm,
      cloudStatus,
      confirmState,
      createFolder,
      deleteFileSafely,
      deleteMultipleFilesSafely,
      dismissToast,
      files,
      folders,
      globalSearchQuery,
      importFromFileSystemPicker,
      loading,
      logActivity,
      previewFile,
      pushToast,
      rawFiles,
      refreshAll,
      renameFile,
      renameFolder,
      requestConfirm,
      resetDemoDataset,
      saveWorkspace,
      settings,
      toasts,
      updateFile,
      updateSettings,
      uploadFiles,
      uploadProgress,
      workspaces,
    ]
  );

  return (
    <FileverseContext.Provider value={contextValue}>
      {children}
    </FileverseContext.Provider>
  );
};

export function useFileverse(): FileverseContextValue {
  const ctx = useContext(FileverseContext);
  if (!ctx) throw new Error('useFileverse must be used inside FileverseProvider');
  return ctx;
}
