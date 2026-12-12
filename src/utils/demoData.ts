import { ActivityEvent, FileRecord, FolderRecord, WorkspaceRecord } from '../types/fileverse';

const now = Date.now();
const day = 86400000;

export const DEMO_FOLDERS: FolderRecord[] = [
  { id: 'fld_career', name: 'Career Documents', parentId: null, createdAt: now - 14 * day, color: '#3478FF', isDemo: true },
  { id: 'fld_academic', name: 'Academic & Certificates', parentId: null, createdAt: now - 30 * day, color: '#8B5CF6', isDemo: true },
  { id: 'fld_finance', name: 'Financial Records', parentId: null, createdAt: now - 20 * day, color: '#D6B66A', isDemo: true },
  { id: 'fld_screenshots', name: 'Screenshots & UI', parentId: null, createdAt: now - 7 * day, color: '#00E5FF', isDemo: true },
  { id: 'fld_projects', name: 'Engineering Specs', parentId: null, createdAt: now - 5 * day, color: '#10B981', isDemo: true },
];

export const DEMO_FILES: FileRecord[] = [
  {
    id: 'demo_resume_pdf',
    name: 'Aarav_Sharma_FullStack_Resume.pdf',
    extension: 'pdf',
    mimeType: 'application/pdf',
    size: 482300,
    lastModified: now - 2 * day,
    createdAt: now - 10 * day,
    lastAccessedAt: now - 3600000 * 2,
    folderId: 'fld_career',
    category: 'Document',
    tags: ['resume', 'career', 'react', 'typescript'],
    storageLocation: 'demo',
    hash: 'a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff01',
    syncStatus: 'demo',
    isDemo: true,
    aiCategory: 'Resume / CV',
    suggestedFolder: 'Career Documents',
    summary:
      'Full-Stack Software Engineer with 3+ years of experience in React, TypeScript, Node.js, PostgreSQL, and cloud-native architectures. Led development of a real-time analytics platform serving 40k MAU.',
    extractedText:
      'Aarav Sharma - Senior Full-Stack Developer. Email: aarav.sharma@example.com. Skills: React, TypeScript, Tailwind CSS, Node.js, Python, FastAPI, PostgreSQL, Docker, AWS. Experience: Software Engineer at NovaCloud (2023-2026). Education: B.Tech in Computer Science (2022).',
    keyEntities: ['Aarav Sharma', 'React', 'TypeScript', 'NovaCloud', 'B.Tech Computer Science'],
    vault: {
      enabled: true,
      category: 'Career',
      important: true,
      notes: 'Primary technical interview resume',
    },
    versions: [
      { version: 1, timestamp: now - 10 * day, size: 451200, author: 'You (Demo)', note: 'Initial draft' },
      { version: 2, timestamp: now - 2 * day, size: 482300, author: 'You (Demo)', note: 'Updated project metrics' },
    ],
  },
  {
    id: 'demo_resume_dup',
    name: 'Aarav_Sharma_Resume_Copy.pdf',
    extension: 'pdf',
    mimeType: 'application/pdf',
    size: 482300,
    lastModified: now - 1 * day,
    createdAt: now - 1 * day,
    lastAccessedAt: now - 1 * day,
    folderId: 'fld_career',
    category: 'Document',
    tags: ['resume', 'duplicate'],
    storageLocation: 'demo',
    hash: 'a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff01',
    syncStatus: 'demo',
    isDemo: true,
    aiCategory: 'Resume / CV',
    suggestedFolder: 'Career Documents',
    summary: 'Exact duplicate of Aarav_Sharma_FullStack_Resume.pdf detected by SHA-256 hash.',
    extractedText:
      'Aarav Sharma - Senior Full-Stack Developer. Email: aarav.sharma@example.com. Skills: React, TypeScript, Tailwind CSS, Node.js, Python, FastAPI, PostgreSQL.',
  },
  {
    id: 'demo_aws_cert',
    name: 'AWS_Solutions_Architect_Certificate.pdf',
    extension: 'pdf',
    mimeType: 'application/pdf',
    size: 1245000,
    lastModified: now - 28 * day,
    createdAt: now - 28 * day,
    lastAccessedAt: now - 5 * day,
    folderId: 'fld_academic',
    category: 'Document',
    tags: ['certificate', 'academic', 'aws', 'cloud'],
    storageLocation: 'demo',
    hash: 'b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff02',
    syncStatus: 'demo',
    isDemo: true,
    aiCategory: 'Academic Certificate',
    suggestedFolder: 'Academic & Certificates',
    summary: 'Verified cloud architecture certification valid for 3 years. Covers IAM, VPC, S3, Lambda, and high-availability design.',
    extractedText:
      'Certificate of Achievement. Academic & Professional Credential: AWS Certified Solutions Architect Associate. Awarded to Aarav Sharma. Valid until 2027-03-15.',
    keyEntities: ['AWS Certified Solutions Architect', '2027-03-15'],
    vault: {
      enabled: true,
      category: 'Academic',
      expiryDate: '2027-03-15',
      important: true,
      notes: 'Renewal reminder set 60 days prior',
    },
  },
  {
    id: 'demo_passport',
    name: 'Passport_Scan_Encrypted_Ref.pdf',
    extension: 'pdf',
    mimeType: 'application/pdf',
    size: 2840000,
    lastModified: now - 95 * day,
    createdAt: now - 95 * day,
    lastAccessedAt: now - 12 * day,
    folderId: null,
    category: 'Document',
    tags: ['identity', 'passport', 'vault'],
    storageLocation: 'demo',
    hash: 'c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff03',
    syncStatus: 'demo',
    isDemo: true,
    aiCategory: 'Identity Document',
    suggestedFolder: 'VaultX / Identity',
    summary: 'Identity document metadata entry stored in demo mode.',
    extractedText: 'Identity Document Reference - Passport. Expiration Date: 2027-01-20.',
    vault: {
      enabled: true,
      category: 'Identity',
      expiryDate: '2027-01-20',
      important: true,
      notes: 'Demo identity record — upload real encrypted scans locally only.',
    },
  },
  {
    id: 'demo_invoice_q4',
    name: 'Q4_Cloud_Infrastructure_Invoice.pdf',
    extension: 'pdf',
    mimeType: 'application/pdf',
    size: 318400,
    lastModified: now - 18 * day,
    createdAt: now - 18 * day,
    lastAccessedAt: now - 3 * day,
    folderId: 'fld_finance',
    category: 'Document',
    tags: ['invoice', 'financial', 'q4'],
    storageLocation: 'demo',
    hash: 'd4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff04',
    syncStatus: 'demo',
    isDemo: true,
    aiCategory: 'Financial / Invoice',
    suggestedFolder: 'Financial Records',
    summary: 'Q4 infrastructure billing statement totaling $412.80 across compute, object storage, and managed Postgres.',
    extractedText:
      'Invoice #INV-2026-0412. Vendor: CloudCore Hosting. Total Due: $412.80. Period: Oct 1 - Dec 31. Payment Status: Paid.',
    keyEntities: ['INV-2026-0412', '$412.80', 'CloudCore Hosting'],
    vault: {
      enabled: true,
      category: 'Financial',
      important: false,
      notes: 'Tax deductible infrastructure expense',
    },
  },
  {
    id: 'demo_arch_spec',
    name: 'FILEVERSE_System_Architecture.md',
    extension: 'md',
    mimeType: 'text/markdown',
    size: 18420,
    lastModified: now - 1 * day,
    createdAt: now - 5 * day,
    lastAccessedAt: now - 1800000,
    folderId: 'fld_projects',
    category: 'Document',
    tags: ['architecture', 'local-first', 'indexeddb'],
    storageLocation: 'demo',
    hash: 'e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff05',
    syncStatus: 'demo',
    isDemo: true,
    aiCategory: 'Technical Specification',
    suggestedFolder: 'Engineering Specs',
    summary:
      'Describes FILEVERSE local-first IndexedDB storage engine, Web Crypto SHA-256 deduplication, and optional Supabase/S3 storage adapter.',
    extractedText:
      '# FILEVERSE System Architecture\n\nFILEVERSE uses a StorageAdapter abstraction layer so local IndexedDB and browser File System Access API work offline without cloud credentials, while Supabase and AWS S3 can be plugged in via environment variables.',
    versions: [
      { version: 1, timestamp: now - 5 * day, size: 12100, author: 'You (Demo)', note: 'Initial RFC' },
      { version: 2, timestamp: now - 1 * day, size: 18420, author: 'Maya Lin (Demo)', note: 'Added StorageAdapter diagram' },
    ],
  },
  {
    id: 'demo_screenshot_error',
    name: 'webpack_build_error_screenshot.png',
    extension: 'png',
    mimeType: 'image/png',
    size: 642000,
    lastModified: now - 4 * day,
    createdAt: now - 4 * day,
    lastAccessedAt: now - 4 * day,
    folderId: 'fld_screenshots',
    category: 'Image',
    tags: ['screenshot', 'error', 'debug'],
    storageLocation: 'demo',
    hash: 'f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff06',
    syncStatus: 'demo',
    isDemo: true,
    width: 1280,
    height: 720,
    description: 'Terminal screenshot showing TypeScript module resolution error.',
    ocrText: 'ERROR in ./src/App.tsx: Cannot find module ./components/VaultX or its corresponding type declarations.',
  },
  {
    id: 'demo_ui_mockup',
    name: 'neon_dashboard_concept.png',
    extension: 'png',
    mimeType: 'image/png',
    size: 1850000,
    lastModified: now - 6 * day,
    createdAt: now - 6 * day,
    lastAccessedAt: now - 2 * day,
    folderId: 'fld_screenshots',
    category: 'Image',
    tags: ['ui', 'design', 'neon', 'mockup'],
    storageLocation: 'demo',
    hash: '0718293a4b5c6d7e8f90112233445566778899aabbccddeeff07',
    syncStatus: 'demo',
    isDemo: true,
    width: 1920,
    height: 1080,
    description: 'Dark navy and electric blue glassmorphism dashboard concept.',
    ocrText: 'FILEVERSE Overview Storage Analytics Total Files',
  },
  {
    id: 'demo_large_archive',
    name: 'Legacy_Dataset_Backup_2025.zip',
    extension: 'zip',
    mimeType: 'application/zip',
    size: 48500000,
    lastModified: now - 210 * day,
    createdAt: now - 210 * day,
    lastAccessedAt: now - 190 * day,
    folderId: 'fld_projects',
    category: 'Archive',
    tags: ['backup', 'archive', 'legacy'],
    storageLocation: 'demo',
    hash: '18293a4b5c6d7e8f90112233445566778899aabbccddeeff08',
    syncStatus: 'demo',
    isDemo: true,
  },
  {
    id: 'demo_metrics_csv',
    name: 'Q4_User_Retention_Metrics.csv',
    extension: 'csv',
    mimeType: 'text/csv',
    size: 94200,
    lastModified: now - 8 * day,
    createdAt: now - 8 * day,
    lastAccessedAt: now - 1 * day,
    folderId: 'fld_finance',
    category: 'Spreadsheet',
    tags: ['metrics', 'analytics', 'csv'],
    storageLocation: 'demo',
    hash: '293a4b5c6d7e8f90112233445566778899aabbccddeeff09',
    syncStatus: 'demo',
    isDemo: true,
    extractedText: 'month,active_users,retention_pct,storage_gb\nOct,12400,84.2,142\nNov,14850,86.7,168\nDec,17200,89.1,195',
  },
];

export const DEMO_WORKSPACES: WorkspaceRecord[] = [
  {
    id: 'ws_product_eng',
    name: 'FILEVERSE Core Engineering',
    description: 'Local demonstration workspace for architecture specs, UI mockups, and release docs.',
    createdAt: now - 15 * day,
    members: [
      { id: 'mem_1', name: 'You (Local Owner)', email: 'owner@fileverse.local', role: 'admin', avatarColor: '#3478FF' },
      { id: 'mem_2', name: 'Maya Lin (Demo)', email: 'maya@demo.local', role: 'editor', avatarColor: '#00E5FF' },
      { id: 'mem_3', name: 'Rohan Patel (Demo)', email: 'rohan@demo.local', role: 'viewer', avatarColor: '#8B5CF6' },
    ],
    sharedFolderIds: ['fld_projects', 'fld_screenshots'],
    sharedFileIds: ['demo_arch_spec', 'demo_ui_mockup'],
    isDemo: true,
  },
  {
    id: 'ws_career_review',
    name: 'Portfolio & Placement Review',
    description: 'Demo workspace for sharing resumes, certificates, and interview prep.',
    createdAt: now - 7 * day,
    members: [
      { id: 'mem_1', name: 'You (Local Owner)', email: 'owner@fileverse.local', role: 'admin', avatarColor: '#3478FF' },
      { id: 'mem_4', name: 'Career Mentor (Demo)', email: 'mentor@demo.local', role: 'viewer', avatarColor: '#D6B66A' },
    ],
    sharedFolderIds: ['fld_career', 'fld_academic'],
    sharedFileIds: ['demo_resume_pdf', 'demo_aws_cert'],
    isDemo: true,
  },
];

export const DEMO_ACTIVITIES: ActivityEvent[] = [
  {
    id: 'act_1',
    action: 'Analyzed document & suggested folder',
    target: 'Aarav_Sharma_FullStack_Resume.pdf',
    module: 'documind',
    timestamp: now - 3600000 * 2,
    isDemo: true,
  },
  {
    id: 'act_2',
    action: 'Detected exact SHA-256 duplicate',
    target: 'Aarav_Sharma_Resume_Copy.pdf',
    module: 'spacesaver',
    timestamp: now - 3600000 * 5,
    isDemo: true,
  },
  {
    id: 'act_3',
    action: 'Indexed OCR text from screenshot',
    target: 'webpack_build_error_screenshot.png',
    module: 'snapsort',
    timestamp: now - day,
    isDemo: true,
  },
  {
    id: 'act_4',
    action: 'Updated version v2 in workspace',
    target: 'FILEVERSE_System_Architecture.md',
    module: 'syncspace',
    timestamp: now - 2 * day,
    isDemo: true,
  },
];

/**
 * Generates a clean SVG preview data URL for demo image files so SnapSort & My Files
 * render crisp visual previews without external network dependencies.
 */
export function getDemoImageDataUrl(file: FileRecord): string {
  const isError = file.name.toLowerCase().includes('error');
  const accent = isError ? '#FF5263' : '#00E5FF';
  const secondary = isError ? '#8B5CF6' : '#3478FF';
  const label = isError ? 'BUILD ERROR CAPTURE (DEMO)' : 'NEON DASHBOARD MOCKUP (DEMO)';
  const sub = isError
    ? 'ERROR in ./src/App.tsx: Cannot find module ./components/VaultX'
    : 'FILEVERSE • Storage Analytics • AI Document Engine';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#070B18"/>
        <stop offset="100%" stop-color="#0D1528"/>
      </linearGradient>
      <linearGradient id="glow" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${secondary}" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="${accent}" stop-opacity="0.35"/>
      </linearGradient>
    </defs>
    <rect width="800" height="450" fill="url(#bg)"/>
    <rect x="28" y="28" width="744" height="394" rx="16" fill="#0B1224" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.5"/>
    <rect x="48" y="48" width="704" height="42" rx="8" fill="url(#glow)"/>
    <circle cx="70" cy="69" r="6" fill="#FF5263"/>
    <circle cx="90" cy="69" r="6" fill="#D6B66A"/>
    <circle cx="110" cy="69" r="6" fill="#10B981"/>
    <text x="135" y="74" fill="#F5F7FF" font-family="Inter, sans-serif" font-size="14" font-weight="700">${label}</text>
    <rect x="48" y="112" width="210" height="120" rx="12" fill="#101B36" stroke="${secondary}" stroke-opacity="0.3"/>
    <rect x="278" y="112" width="210" height="120" rx="12" fill="#101B36" stroke="${accent}" stroke-opacity="0.3"/>
    <rect x="508" y="112" width="244" height="120" rx="12" fill="#101B36" stroke="#8B5CF6" stroke-opacity="0.3"/>
    <rect x="48" y="252" width="704" height="142" rx="12" fill="#080E1D" stroke="${accent}" stroke-opacity="0.25"/>
    <text x="68" y="292" fill="${accent}" font-family="monospace" font-size="14">${sub}</text>
    <text x="68" y="324" fill="#8E9BB8" font-family="Inter, sans-serif" font-size="13">Sample Demo Asset • ${file.width || 1280}x${file.height || 720}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
