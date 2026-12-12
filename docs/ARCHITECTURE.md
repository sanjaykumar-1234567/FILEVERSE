# FILEVERSE 2.0 — Technical Architecture & Engineering Documentation

## 1. System Architecture

FILEVERSE is a local-first, modular file management and intelligence platform built with **React 19, TypeScript, Vite 6, Tailwind CSS v4, Recharts, and IndexedDB (`idb`)**. Every core and advanced module operates offline using local browser storage and deterministic algorithms, while programming against provider-independent interfaces (`src/adapters/cloud-interfaces/providers.ts`) for future cloud expansion.

```mermaid
flowchart TB
  UI["React 19 Modular UI (Lazy-Loaded Views)"] --> Context["FileverseContext (Shared State & Actions)"]
  UI --> Registry["ProviderRegistry & ModuleRegistry"]
  Context --> Storage["StorageAdapter (LocalIndexedDBAdapter v4)"]
  Context --> EventBus["LocalEventBus (system_events)"]
  UI --> Services["Domain Services (DocuMind, OCR, Diff, Dedup, Backup, Sync, Workflow, Pipeline, Graph, Security)"]
  Services --> Storage
  Services --> EventBus
  Services --> CloudIfaces["Provider Interfaces (StorageProvider, BackupProvider, JobQueueProvider, EventProvider, MetricsProvider, SyncProvider, AuthProvider)"]
  CloudIfaces -.-> Future["Future Backend Proxy (AWS S3, SQS, EventBridge, CloudWatch, DynamoDB, Cognito)"]
```

---

## 2. Module Interaction & Unified Event Bus

```mermaid
flowchart LR
  Upload["My Files / CloudVault Upload"] -->|emitSystemEvent| Bus["LocalEventBus (system_events)"]
  Bus --> EventFlow["EventFlow Automation"]
  EventFlow -->|triggers| Pipeline["Processing Pipeline (Concurrency Queue)"]
  Pipeline -->|extracts & classifies| DocuMind["DocuMind / OCR"]
  DocuMind --> KnowledgeGraph["KnowledgeGraph & AskMyFiles"]
  Bus --> CloudOps["CloudOps Observability"]
  Bus --> SecureStore["SecureStore Audit & SHA-256"]
  Dedup["Deduplication Engine (CAS Blobs)"] --> Optimizer["Storage Optimizer"]
  CloudVault["CloudVault Containers"] --> Backup["Backup & DR Center"]
```

---

## 3. Storage & Content-Addressable Deduplication Architecture

FILEVERSE separates **file metadata** (`files`), **active binary blobs** (`blobs`), **version snapshots** (`file_versions`, `version_blobs`), **backups** (`backups`), and **content-addressable shared blobs** (`shared_blobs`, `file_blob_refs`) inside IndexedDB `fileverse-local-db` (Schema v4).

```mermaid
flowchart LR
  FileRec["FileRecord (files store)"] -->|fileId| BlobRef["file_blob_refs {fileId, hash, size}"]
  BlobRef -->|by-hash index| SharedBlob["shared_blobs {hash, blob, refCount}"]
  FileRec -->|version snapshots| VerMeta["file_versions {id, fileId, versionNumber}"]
  VerMeta --> VerBlob["version_blobs {versionId -> Blob}"]
```

### Deduplication Algorithm
1. For each file, fetch binary `Blob` and compute SHA-256 via `crypto.subtle.digest('SHA-256', buffer)`.
2. Inside an atomic `readwrite` IndexedDB transaction across `shared_blobs` and `file_blob_refs`:
   - Map `fileId → hash` in `file_blob_refs`.
   - If `shared_blobs[hash]` exists, increment `refCount` without duplicating the binary.
   - Otherwise, store `{ hash, size, mimeType, blob, refCount: 1 }`.
3. Never delete a shared blob while `refCount > 0`.

---

## 4. Backup & Disaster Recovery Workflow

1. **Snapshot Creation**: Reads actual binary payloads from IndexedDB `blobs`, computes per-file SHA-256 and a canonical `manifestChecksum` across all entries, and persists to `backups` (or exports `.fileverse-backup.json`).
2. **Integrity Verification**: Recomputes SHA-256 for every entry payload and compares against the stored `sha256` and `manifestChecksum` to detect corruption or missing payloads.
3. **Recovery Simulation & Safe Restore**: `simulateBackupRecovery` previews `wouldAdd`, `wouldOverwrite`, and `wouldSkip` counts before any mutation; `restoreFromBackup` requires explicit user confirmation before overwriting existing files.

---

## 5. Synchronization & Conflict Resolution

`SyncEngine` compares two local workspace/folder manifests (`SyncManifestEntry[]` containing `fileId`, `name`, `hash`, `size`, `lastModified`):
- **New in Source**: Filename not in target → copy/sync to target.
- **Renamed**: Same SHA-256 hash, different filename → rename target entry.
- **Modified / Conflict**: Same filename, different SHA-256 hash → marked `conflict` if target has a newer `lastModified`.
- **Conflict Resolution**: User chooses `Keep Local`, `Keep Target`, or `Keep Both` (`sync-copy-...`) before executing sync.

---

## 6. Event Processing & Controlled-Concurrency Pipeline

- **EventFlow**: Evaluates `Trigger → Condition (extension, category, size, always) → Actions (verify_hash, classify_and_summarize, suggest_folder, notify_user)` with Dry-Run testing and execution logs.
- **Processing Pipeline**: Priority-sorted queue (`high` > `normal` > `low`) running `N` parallel async workers (`1–4`), tracking `queued → running → completed | failed | cancelled`, supporting mid-flight cancellation and retries.

---

## 7. Future Cloud Integration Architecture

All cloud integrations (`S3Provider`, `AzureBlobProvider`, `GoogleCloudStorageProvider`, `SQSProvider`, `EventBridgeProvider`, `CloudWatchProvider`, `RemoteSyncProvider`, `CognitoProvider`) are defined as documented interfaces in `src/adapters/cloud-interfaces/providers.ts` and registered in `src/services/providerRegistry.ts`. Switching from local to cloud later requires implementing the interface against a secure backend proxy (never embedding AWS/cloud credentials in frontend code) without modifying module business logic.

---

## 8. Setup, Build & Testing

```bash
cd FILEVERSE
npm install
npm run dev      # Start local dev server
npm run build    # TypeScript check (tsc -b) + Vite production build
```
