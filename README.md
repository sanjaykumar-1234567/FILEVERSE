# FILEVERSE 2.0 — AI-Powered Unified File Intelligence & Cloud-Ready Storage Platform

FILEVERSE is a local-first, modular file management, document intelligence, and storage engineering platform built with **React 19, TypeScript, Vite 6, Tailwind CSS v4, Recharts, and IndexedDB (`idb`)**. It runs 100% in the browser with zero mandatory cloud accounts or paid APIs, while providing clean provider interfaces (`StorageProvider`, `BackupProvider`, `JobQueueProvider`, `EventProvider`, `MetricsProvider`, `SyncProvider`, `AuthenticationProvider`) for future AWS / cloud backend integration.

For detailed system diagrams, storage/CAS schemas, and module workflows, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Platform Modules

### Core Platform
1. **Overview Dashboard (`OverviewDashboard`)** — Library KPIs, Recharts analytics across all modules, **FILEVERSE Insight Engine**, **Library Health Radar**, and **Storage & Growth Simulators**.
2. **My Files (`MyFilesView`)** — Upload, organize, preview, rename, tag, and manage local files & nested folders.
3. **DocuMind AI (`DocuMindView`)** — Full-document multi-page PDF & text extraction (reading-order sorted, header/footer stripped), **Short / Medium / Detailed** LexRank + TF-IDF extractive summarization with page citations, structured sections, TXT export, and optional opt-in LLM mode.
4. **AI Control Center (`AIControlCenterView`)** — Unified multi-provider LLM hub supporting **Google Gemini** (primary, `gemini-3.8-flash` default), **OpenRouter** (live free-model discovery), **Anthropic Claude**, **OpenAI**, and **Custom OpenAI-compatible** endpoints, with Model Explorer, streaming AI Playground, Provider Comparison, in-memory key security, and paid-model safety guards.
5. **SpaceSaver (`SpaceSaverView`)** — SHA-256 exact duplicate detection, large/aging file analysis, and safe review-before-delete workflows.
6. **VaultX + SmartExpiry (`VaultXView`)** — Critical record tracking across Identity, Academic, Financial, Career, and Personal categories with phrase-grounded expiry detection (`90 / 30 / 7 / 1` day alerts), user confirmation workflow, and renewal tracking.
7. **SnapSort (`SnapSortView`)** — Visual media gallery with **multi-pass Canvas-preprocessed Tesseract OCR** (auto-upscaling, contrast normalization, dark-mode inversion, and Otsu binarization).
8. **FileForge (`FileForgeView`)** — Browser-based PDF Merge, Split, Optimize (`pdf-lib`), Image Format Conversion & Resizing, and File Inspector.
9. **SyncSpace (`SyncSpaceView`)** — Collaboration workspaces UI (clearly labeled Local Demonstration Mode when no cloud backend is configured).
10. **Findly (`FindlyView`)** — Natural-language & structured search across filenames, tags, extracted document text, and OCR results.

### Storage & Reliability
11. **CloudVault (`CloudVaultView`)** — Virtual container & object storage manager backed by `LocalIndexedDBProvider` behind a cloud-ready `StorageProvider` interface.
12. **Backup & DR Center (`BackupCenterView`)** — Full-content backup snapshots (binaries + metadata), SHA-256 manifest verification, `.fileverse-backup.json` export/import, recovery simulation, and confirmation-gated restore.
13. **Storage Optimizer (`StorageOptimizerView`)** — Transparent 0–100 Storage Efficiency Score, compression savings simulator, allocation recommendations, and retention/growth projections.
14. **Deduplication Engine (`DeduplicationView`)** — Content-addressable `shared_blobs` store keyed by SHA-256 with `file_blob_refs` reference counting and atomic IndexedDB transactions.
15. **SyncEngine (`SyncEngineView`)** — Local two-workspace manifest comparison (`new`, `modified`, `renamed`, `conflict`), pause/resume controls, and conflict resolution (`Keep Local`, `Keep Target`, `Keep Both`).
16. **Time Machine (`VersionHistoryPanel`)** — Explicit binary version snapshots in IndexedDB with timeline, preview, download, two-version diff, and non-destructive restore.

### Automation & Intelligence
17. **AutoPilot Folders (`AutoPilotView`)** — Rule-based & content-aware folder suggestions with confidence scores, custom rules, manual override, and undo history.
18. **DocuCompare (`DocuCompareView`)** — Side-by-side comparison for PDF, TXT, MD, and CSV with paragraph/sentence normalization, word-level diffs, changed dates/numbers, page references, and TXT report export.
19. **AskMyFiles (`AskMyFilesView`)** — Library-wide grounded Q&A across all extracted documents and OCR text with folder/file scoping and clickable citations.
20. **EventFlow (`EventFlowView`)** — Local `Trigger → Condition → Actions` visual workflow builder, templates, dry-run testing, and execution logs.
21. **Processing Pipeline (`ProcessingPipelineView`)** — Controlled-concurrency async job queue (`high / normal / low` priority) with progress tracking, cancellation, and retries.
22. **FileGraph (`FileGraphView`)** & **KnowledgeGraph (`KnowledgeGraphView`)** — Deterministic relationship graphs built from shared entities, keywords, tags, classifications, filenames, and folders.

### Security & Operations
23. **SecureStore (`SecureStoreView`)** — Full-library SHA-256 integrity verification, local risk indicators, duplicate tracking, and JSON audit report export.
24. **Privacy Shield (`SmartRedactionView`)** — Local PII & secret key scanner (emails, phones, IPs, API keys) with `[REDACTED]` TXT export.
25. **CloudOps (`CloudOpsView`)** — Real browser health checks, storage quota telemetry, structured event logs, and latency charts.
26. **Module Registry (`ModuleRegistryView`)** — Live overview of all installed modules, dependencies, and active local vs. future cloud providers.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4
- **Charts & Visualization:** Recharts (`BarChart`, `PieChart`, `AreaChart`, `RadarChart`) & custom interactive SVG graphs
- **Icons:** `lucide-react`
- **Local Persistence:** IndexedDB Schema v4 via `idb`
- **PDF & OCR Engines:** `pdf-lib`, `pdfjs-dist`, `tesseract.js`
- **Hashing:** Web Crypto API (`SHA-256`)

---

## Installation & Running Locally

```bash
cd FILEVERSE
npm install
npm run dev
```

To build for production and verify TypeScript types:

```bash
npm run build
npm run preview
```

---

## Project Structure

```text
FILEVERSE/
├── docs/
│   └── ARCHITECTURE.md          # System, storage, CAS dedup, sync & cloud diagrams
├── src/
│   ├── adapters/
│   │   └── cloud-interfaces/    # Provider-independent interfaces (S3, SQS, EventBridge, etc.)
│   ├── components/
│   │   ├── analytics/           # AnalyticsDashboard, FileHealthRadar, InsightCards, SimulationPanel
│   │   ├── charts/              # Base SVG distribution charts
│   │   ├── common/              # FilePreviewModal, ConfirmDialog, OnboardingModal, ToastContainer
│   │   ├── layout/              # Grouped collapsible Sidebar & Header
│   │   └── modules/             # All 26 module views + Settings
│   ├── context/                 # Shared FileverseContext & ThemeContext
│   ├── services/
│   │   ├── ai/                  # Unified AIProviderService + Gemini, OpenRouter, Claude, OpenAI, Custom
│   │   ├── analytics/           # Analytics aggregations, InsightEngine, Simulations, Optimizer
│   │   ├── backup/              # Full-content SHA-256 Backup & DR service
│   │   ├── events/              # Unified LocalEventBus & EventFlow workflow engine
│   │   ├── jobs/                # Controlled-concurrency File Processing Pipeline
│   │   ├── security/            # SecureStore SHA-256 audit & risk evaluation
│   │   ├── storage/             # CloudVault & Content-Addressable Deduplication Engine
│   │   └── synchronization/     # SyncEngine manifest diff & conflict resolution
│   ├── types/                   # Unified TypeScript data models
│   ├── utils/                   # Formatting, SHA-256 hashing, Demo Dataset
│   └── workers/                 # PDF & Image Web Workers
├── package.json
└── README.md
```

---

## Limitations & Honest Architecture Notes

- **Browser Storage Quota:** IndexedDB storage is subject to browser disk quota limits (handled gracefully with `QuotaExceededError` checks).
- **Local-Only Synchronization & Scheduling:** Browsers cannot run background cron jobs when tabs are closed or perform native OS filesystem watching. SyncEngine synchronizes explicitly selected local FILEVERSE workspaces/folders, and backups/snapshots run manually or during active sessions.
- **Future Cloud Integrations:** AWS S3, SQS, EventBridge, CloudWatch, DynamoDB, and Cognito are defined as documented interfaces only and are **not** active until connected to a secure backend proxy.
