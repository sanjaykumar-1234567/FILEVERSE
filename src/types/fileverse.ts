export type NavModule =
  | 'overview'
  | 'my-files'
  | 'documind'
  | 'aicontrol'
  | 'autopilot'
  | 'docucompare'
  | 'filegraph'
  | 'askmyfiles'
  | 'timemachine'
  | 'privacy'
  | 'spacesaver'
  | 'vaultx'
  | 'snapsort'
  | 'fileforge'
  | 'syncspace'
  | 'findly'
  | 'cloudvault'
  | 'backup'
  | 'storage-optimizer'
  | 'deduplication'
  | 'syncengine'
  | 'eventflow'
  | 'pipeline'
  | 'knowledgegraph'
  | 'securestore'
  | 'cloudops'
  | 'registry'
  | 'settings';

export type FileCategory =
  | 'Document'
  | 'Image'
  | 'Spreadsheet'
  | 'Code'
  | 'Archive'
  | 'Audio'
  | 'Video'
  | 'Other';

export type StorageLocation = 'indexeddb' | 'fs-handle' | 'demo' | 'supabase';

export type SyncStatus = 'local-only' | 'synced' | 'pending' | 'demo';

export type VaultCategory = 'Identity' | 'Academic' | 'Financial' | 'Career' | 'Personal';

export interface FileVersion {
  version: number;
  timestamp: number;
  size: number;
  author: string;
  note: string;
}

export interface VaultMetadata {
  enabled: boolean;
  category: VaultCategory;
  expiryDate?: string; // ISO YYYY-MM-DD
  important: boolean;
  notes?: string;
  shareId?: string;
  renewedAt?: number;
  renewalNote?: string;
  dismissedExpiryCandidates?: string[];
}

export interface StoredFileVersion {
  id: string;
  fileId: string;
  fileName: string;
  versionNumber: number;
  timestamp: number;
  size: number;
  mimeType: string;
  hash?: string;
  note: string;
  restoredFromVersion?: number;
}

export type SummaryLength = 'short' | 'medium' | 'detailed';

export interface PageText {
  pageNumber: number;
  text: string;
}

export interface ReferencedItem {
  text: string;
  page?: number;
  section?: string;
}

export interface SectionSummary {
  title: string;
  summary: string;
  pages: number[];
}

export interface StructuredSummary {
  length: SummaryLength;
  mode: 'local-extractive' | 'external-abstractive';
  executiveSummary: string;
  keyPoints: ReferencedItem[];
  importantKeywords: string[];
  factsDatesNumbers: ReferencedItem[];
  mainFindings: ReferencedItem[];
  conclusion: string;
  sectionSummaries?: SectionSummary[];
  isScannedOrEmpty?: boolean;
  analyzedPages: number;
  totalPages: number;
  generatedAt: number;
  warning?: string;
}

export interface FileRecord {
  id: string;
  name: string;
  extension: string;
  mimeType: string;
  size: number;
  lastModified: number;
  createdAt: number;
  lastAccessedAt: number;
  folderId: string | null;
  category: FileCategory;
  tags: string[];
  storageLocation: StorageLocation;
  hash?: string; // SHA-256 hex
  syncStatus: SyncStatus;
  isDemo?: boolean;
  // DocuMind / Extraction
  extractedText?: string;
  pageCount?: number;
  pageTexts?: PageText[];
  summary?: string;
  structuredSummary?: StructuredSummary;
  aiCategory?: string;
  suggestedFolder?: string;
  keyEntities?: string[];
  // SnapSort / Images
  ocrText?: string;
  description?: string;
  width?: number;
  height?: number;
  // VaultX
  vault?: VaultMetadata;
  // SyncSpace
  versions?: FileVersion[];
}

export interface FolderRecord {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  color?: string;
  isDemo?: boolean;
}

export interface ActivityEvent {
  id: string;
  action: string;
  target: string;
  module: NavModule;
  timestamp: number;
  isDemo?: boolean;
}

export type WorkspaceRole = 'admin' | 'editor' | 'viewer';

export interface WorkspaceMember {
  id: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  avatarColor: string;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  members: WorkspaceMember[];
  sharedFolderIds: string[];
  sharedFileIds: string[];
  isDemo: boolean;
}

export interface CloudStatus {
  mode: 'local-only' | 'supabase-configured';
  supabaseUrl?: string;
  authenticatedUser?: string | null;
  lastChecked: number;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

export interface OrganizationRule {
  id: string;
  name: string;
  enabled: boolean;
  isDefault?: boolean;
  documentTypeLabel: string;
  targetFolderPath: string;
  extensions: string[];
  keywords: string[];
  categories: FileCategory[];
  mimePrefixes?: string[];
  priority: number;
}

export interface OrganizationSuggestion {
  id: string;
  fileId: string;
  fileName: string;
  currentFolderId: string | null;
  currentFolderPath: string;
  suggestedFolderPath: string;
  documentType: string;
  confidence: number;
  reason: string;
  matchedRuleId?: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface OrganizationHistoryEntry {
  id: string;
  fileId: string;
  fileName: string;
  previousFolderId: string | null;
  newFolderId: string;
  suggestedFolderPath: string;
  timestamp: number;
  undone?: boolean;
}

export interface AskMyFilesCitation {
  fileId: string;
  fileName: string;
  page?: number;
  snippet: string;
  score: number;
}

export interface AskMyFilesMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: AskMyFilesCitation[];
  mode?: 'Local Extractive Retrieval' | 'External Generative AI';
  timestamp: number;
}

export interface AppSettings {
  aiEnabled?: boolean;
  aiEndpoint?: string;
  aiApiKey?: string;
  aiModel?: string;
  showDemoData: boolean;
  hasCompletedOnboarding: boolean;
}
