import { openDB, IDBPDatabase } from 'idb';
import {
  ActivityEvent,
  AppSettings,
  AskMyFilesMessage,
  CloudStatus,
  FileRecord,
  FolderRecord,
  OrganizationHistoryEntry,
  OrganizationRule,
  StoredFileVersion,
  WorkspaceRecord,
} from '../types/fileverse';
import {
  DEMO_ACTIVITIES,
  DEMO_FILES,
  DEMO_FOLDERS,
  DEMO_WORKSPACES,
} from '../utils/demoData';

const DB_NAME = 'fileverse-local-db';
const DB_VERSION = 4;

export interface StorageAdapter {
  name: string;
  getCloudStatus(): CloudStatus;
  listFiles(): Promise<FileRecord[]>;
  saveFileMetadata(file: FileRecord): Promise<void>;
  saveFileWithBlob(file: FileRecord, blob: Blob): Promise<void>;
  saveFileBlob(id: string, blob: Blob): Promise<void>;
  getFileBlob(id: string): Promise<Blob | undefined>;
  deleteFile(id: string): Promise<void>;
  listFolders(): Promise<FolderRecord[]>;
  saveFolder(folder: FolderRecord): Promise<void>;
  deleteFolder(id: string): Promise<void>;
  listWorkspaces(): Promise<WorkspaceRecord[]>;
  saveWorkspace(ws: WorkspaceRecord): Promise<void>;
  listActivities(): Promise<ActivityEvent[]>;
  addActivity(event: ActivityEvent): Promise<void>;
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;
  listOrganizationRules(): Promise<OrganizationRule[]>;
  saveOrganizationRule(rule: OrganizationRule): Promise<void>;
  deleteOrganizationRule(id: string): Promise<void>;
  listOrganizationHistory(): Promise<OrganizationHistoryEntry[]>;
  saveOrganizationHistory(entry: OrganizationHistoryEntry): Promise<void>;
  getAskMyFilesHistory(): Promise<AskMyFilesMessage[]>;
  saveAskMyFilesHistory(messages: AskMyFilesMessage[]): Promise<void>;
  listFileVersions(fileId?: string): Promise<StoredFileVersion[]>;
  saveFileVersionWithBlob(version: StoredFileVersion, blob: Blob): Promise<void>;
  getVersionBlob(versionId: string): Promise<Blob | undefined>;
  deleteFileVersion(versionId: string): Promise<void>;
  resetDemoData(): Promise<void>;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('blobs')) {
          db.createObjectStore('blobs');
        }
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('workspaces')) {
          db.createObjectStore('workspaces', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('activities')) {
          db.createObjectStore('activities', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
        // v2: AutoPilot organization rules & undoable move history
        if (!db.objectStoreNames.contains('organization_rules')) {
          db.createObjectStore('organization_rules', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('organization_history')) {
          db.createObjectStore('organization_history', { keyPath: 'id' });
        }
        // v3: FileTime Machine version metadata + binary blobs
        if (!db.objectStoreNames.contains('file_versions')) {
          const store = db.createObjectStore('file_versions', { keyPath: 'id' });
          store.createIndex('by-fileId', 'fileId');
        }
        if (!db.objectStoreNames.contains('version_blobs')) {
          db.createObjectStore('version_blobs');
        }
        // v4: Advanced Storage, Distributed Systems & Observability stores
        if (!db.objectStoreNames.contains('backups')) {
          db.createObjectStore('backups', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('shared_blobs')) {
          db.createObjectStore('shared_blobs', { keyPath: 'hash' });
        }
        if (!db.objectStoreNames.contains('file_blob_refs')) {
          const refStore = db.createObjectStore('file_blob_refs', { keyPath: 'fileId' });
          refStore.createIndex('by-hash', 'hash');
        }
        if (!db.objectStoreNames.contains('workflows')) {
          db.createObjectStore('workflows', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('workflow_runs')) {
          db.createObjectStore('workflow_runs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('system_events')) {
          db.createObjectStore('system_events', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sync_manifests')) {
          db.createObjectStore('sync_manifests', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sync_jobs')) {
          db.createObjectStore('sync_jobs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('job_queue')) {
          db.createObjectStore('job_queue', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

const DEFAULT_SETTINGS: AppSettings = {
  showDemoData: true,
  hasCompletedOnboarding: false,
  aiModel: 'gpt-4o-mini',
};

/**
 * Local-first IndexedDB implementation of StorageAdapter.
 * Stores metadata separately from binary blobs to keep queries fast and handle quota limits safely.
 */
export class LocalIndexedDBAdapter implements StorageAdapter {
  name = 'IndexedDB (Local-First)';

  getCloudStatus(): CloudStatus {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
    if (supabaseUrl && supabaseKey) {
      return {
        mode: 'supabase-configured',
        supabaseUrl,
        authenticatedUser: null,
        lastChecked: Date.now(),
      };
    }
    return {
      mode: 'local-only',
      authenticatedUser: null,
      lastChecked: Date.now(),
    };
  }

  async ensureSeeded(): Promise<void> {
    const db = await getDB();
    const existingFiles = await db.count('files');
    const seededFlag = await db.get('settings', 'seeded_v1');
    if (!seededFlag && existingFiles === 0) {
      const tx = db.transaction(['files', 'folders', 'workspaces', 'activities', 'settings'], 'readwrite');
      for (const f of DEMO_FILES) await tx.objectStore('files').put(f);
      for (const fld of DEMO_FOLDERS) await tx.objectStore('folders').put(fld);
      for (const ws of DEMO_WORKSPACES) await tx.objectStore('workspaces').put(ws);
      for (const act of DEMO_ACTIVITIES) await tx.objectStore('activities').put(act);
      await tx.objectStore('settings').put(true, 'seeded_v1');
      await tx.done;
    }
  }

  async listFiles(): Promise<FileRecord[]> {
    await this.ensureSeeded();
    const db = await getDB();
    const all = (await db.getAll('files')) as FileRecord[];
    return all.sort((a, b) => b.lastModified - a.lastModified);
  }

  async saveFileMetadata(file: FileRecord): Promise<void> {
    const db = await getDB();
    await db.put('files', file);
  }

  async saveFileWithBlob(file: FileRecord, blob: Blob): Promise<void> {
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        if (est.quota && est.usage !== undefined && est.usage + blob.size > est.quota) {
          throw new Error(
            `Not enough browser storage space for "${file.name}". Available space is smaller than the file size. Delete unused files in SpaceSaver first.`
          );
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('Not enough browser storage')) throw err;
      }
    }

    const db = await getDB();
    try {
      const tx = db.transaction(['files', 'blobs'], 'readwrite');
      await tx.objectStore('files').put(file);
      await tx.objectStore('blobs').put(blob, file.id);
      await tx.done;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        throw new Error(
          `Browser IndexedDB storage quota exceeded while saving "${file.name}". Nothing was partially saved. Free up space in SpaceSaver and retry.`
        );
      }
      throw err;
    }
  }

  async saveFileBlob(id: string, blob: Blob): Promise<void> {
    const db = await getDB();
    try {
      await db.put('blobs', blob, id);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        throw new Error(
          'Browser IndexedDB storage quota exceeded. File metadata was saved, but binary content could not be cached locally.'
        );
      }
      throw err;
    }
  }

  async getFileBlob(id: string): Promise<Blob | undefined> {
    const db = await getDB();
    return (await db.get('blobs', id)) as Blob | undefined;
  }

  async deleteFile(id: string): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(['files', 'blobs'], 'readwrite');
    await tx.objectStore('files').delete(id);
    await tx.objectStore('blobs').delete(id);
    await tx.done;
  }

  async listFolders(): Promise<FolderRecord[]> {
    await this.ensureSeeded();
    const db = await getDB();
    return (await db.getAll('folders')) as FolderRecord[];
  }

  async saveFolder(folder: FolderRecord): Promise<void> {
    const db = await getDB();
    await db.put('folders', folder);
  }

  async deleteFolder(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('folders', id);
  }

  async listWorkspaces(): Promise<WorkspaceRecord[]> {
    await this.ensureSeeded();
    const db = await getDB();
    return (await db.getAll('workspaces')) as WorkspaceRecord[];
  }

  async saveWorkspace(ws: WorkspaceRecord): Promise<void> {
    const db = await getDB();
    await db.put('workspaces', ws);
  }

  async listActivities(): Promise<ActivityEvent[]> {
    await this.ensureSeeded();
    const db = await getDB();
    const all = (await db.getAll('activities')) as ActivityEvent[];
    return all.sort((a, b) => b.timestamp - a.timestamp).slice(0, 40);
  }

  async addActivity(event: ActivityEvent): Promise<void> {
    const db = await getDB();
    await db.put('activities', event);
  }

  async getSettings(): Promise<AppSettings> {
    const db = await getDB();
    const saved = (await db.get('settings', 'app_settings')) as AppSettings | undefined;
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    const db = await getDB();
    await db.put('settings', settings, 'app_settings');
  }

  async listOrganizationRules(): Promise<OrganizationRule[]> {
    const db = await getDB();
    const all = (await db.getAll('organization_rules')) as OrganizationRule[];
    return all.sort((a, b) => b.priority - a.priority);
  }

  async saveOrganizationRule(rule: OrganizationRule): Promise<void> {
    const db = await getDB();
    await db.put('organization_rules', rule);
  }

  async deleteOrganizationRule(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('organization_rules', id);
  }

  async listOrganizationHistory(): Promise<OrganizationHistoryEntry[]> {
    const db = await getDB();
    const all = (await db.getAll('organization_history')) as OrganizationHistoryEntry[];
    return all.sort((a, b) => b.timestamp - a.timestamp).slice(0, 100);
  }

  async saveOrganizationHistory(entry: OrganizationHistoryEntry): Promise<void> {
    const db = await getDB();
    await db.put('organization_history', entry);
  }

  async getAskMyFilesHistory(): Promise<AskMyFilesMessage[]> {
    const db = await getDB();
    const saved = (await db.get('settings', 'askmyfiles_history')) as AskMyFilesMessage[] | undefined;
    return Array.isArray(saved) ? saved : [];
  }

  async saveAskMyFilesHistory(messages: AskMyFilesMessage[]): Promise<void> {
    const db = await getDB();
    await db.put('settings', messages.slice(-60), 'askmyfiles_history');
  }

  async listFileVersions(fileId?: string): Promise<StoredFileVersion[]> {
    const db = await getDB();
    const all = fileId
      ? ((await db.getAllFromIndex('file_versions', 'by-fileId', fileId)) as StoredFileVersion[])
      : ((await db.getAll('file_versions')) as StoredFileVersion[]);
    return all.sort((a, b) => b.versionNumber - a.versionNumber || b.timestamp - a.timestamp);
  }

  async saveFileVersionWithBlob(version: StoredFileVersion, blob: Blob): Promise<void> {
    const db = await getDB();
    try {
      const tx = db.transaction(['file_versions', 'version_blobs'], 'readwrite');
      await tx.objectStore('file_versions').put(version);
      await tx.objectStore('version_blobs').put(blob, version.id);
      await tx.done;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        throw new Error(
          `Browser IndexedDB storage quota exceeded while saving version snapshot for "${version.fileName}".`
        );
      }
      throw err;
    }
  }

  async getVersionBlob(versionId: string): Promise<Blob | undefined> {
    const db = await getDB();
    return (await db.get('version_blobs', versionId)) as Blob | undefined;
  }

  async deleteFileVersion(versionId: string): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(['file_versions', 'version_blobs'], 'readwrite');
    await tx.objectStore('file_versions').delete(versionId);
    await tx.objectStore('version_blobs').delete(versionId);
    await tx.done;
  }

  async resetDemoData(): Promise<void> {
    const db = await getDB();
    const tx = db.transaction(['files', 'folders', 'workspaces', 'activities'], 'readwrite');
    for (const f of DEMO_FILES) await tx.objectStore('files').put(f);
    for (const fld of DEMO_FOLDERS) await tx.objectStore('folders').put(fld);
    for (const ws of DEMO_WORKSPACES) await tx.objectStore('workspaces').put(ws);
    for (const act of DEMO_ACTIVITIES) await tx.objectStore('activities').put(act);
    await tx.done;
  }
}

export const storageAdapter = new LocalIndexedDBAdapter();
