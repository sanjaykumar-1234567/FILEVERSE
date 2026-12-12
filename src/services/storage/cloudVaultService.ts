import {
  FUTURE_CLOUD_PROVIDERS,
  ProviderDescriptor,
  StorageProvider,
} from '../../adapters/cloud-interfaces/providers';
import { FileRecord, FolderRecord } from '../../types/fileverse';
import { storageAdapter } from '../storageAdapter';

export interface ContainerSummary {
  id: string; // 'root' or folder.id
  name: string;
  fileCount: number;
  totalBytes: number;
  categories: Record<string, number>;
}

export class LocalIndexedDBStorageProvider implements StorageProvider {
  readonly descriptor: ProviderDescriptor = {
    domain: 'storage',
    id: 'local-indexeddb',
    name: 'LocalIndexedDBProvider',
    status: 'active-local',
    description: 'Active local IndexedDB object & metadata storage engine.',
  };

  async listContainers(): Promise<string[]> {
    const folders = await storageAdapter.listFolders();
    return ['Root Container', ...folders.filter((f) => f.parentId === null).map((f) => f.name)];
  }

  async getObjectBlob(key: string): Promise<Blob | undefined> {
    return storageAdapter.getFileBlob(key);
  }

  async putObjectBlob(key: string, blob: Blob): Promise<void> {
    return storageAdapter.saveFileBlob(key, blob);
  }

  async deleteObjectBlob(key: string): Promise<void> {
    return storageAdapter.deleteFile(key);
  }
}

export const activeStorageProvider = new LocalIndexedDBStorageProvider();

export function getCloudVaultProviders(): ProviderDescriptor[] {
  return [
    activeStorageProvider.descriptor,
    ...FUTURE_CLOUD_PROVIDERS.filter((p) => p.domain === 'storage'),
  ];
}

export function computeContainerSummaries(
  files: FileRecord[],
  folders: FolderRecord[]
): ContainerSummary[] {
  const folderMap = new Map(folders.map((f) => [f.id, f]));
  const rootFolderOf = (folderId: string | null): { id: string; name: string } => {
    if (!folderId) return { id: 'root', name: 'Root Container' };
    let curr = folderMap.get(folderId);
    let guard = 0;
    while (curr && curr.parentId && guard < 10) {
      const parent = folderMap.get(curr.parentId);
      if (!parent) break;
      curr = parent;
      guard++;
    }
    return curr ? { id: curr.id, name: curr.name } : { id: 'root', name: 'Root Container' };
  };

  const map = new Map<string, ContainerSummary>();
  map.set('root', { id: 'root', name: 'Root Container', fileCount: 0, totalBytes: 0, categories: {} });
  for (const fld of folders) {
    if (fld.parentId === null) {
      map.set(fld.id, { id: fld.id, name: fld.name, fileCount: 0, totalBytes: 0, categories: {} });
    }
  }

  for (const file of files) {
    const container = rootFolderOf(file.folderId);
    const entry = map.get(container.id) || {
      id: container.id,
      name: container.name,
      fileCount: 0,
      totalBytes: 0,
      categories: {},
    };
    entry.fileCount++;
    entry.totalBytes += file.size;
    entry.categories[file.category] = (entry.categories[file.category] || 0) + 1;
    map.set(container.id, entry);
  }

  return Array.from(map.values()).sort((a, b) => b.totalBytes - a.totalBytes);
}
