import {
  FileRecord,
  FolderRecord,
  OrganizationRule,
  OrganizationSuggestion,
} from '../types/fileverse';
import { createId } from '../utils/format';

export const DEFAULT_ORGANIZATION_RULES: OrganizationRule[] = [
  {
    id: 'rule-pdf-resumes',
    name: 'PDF Resumes',
    enabled: true,
    isDefault: true,
    documentTypeLabel: 'Resume / CV',
    targetFolderPath: 'Career/Resumes',
    extensions: ['pdf', 'docx', 'doc'],
    keywords: ['resume', 'curriculum vitae', 'cv', 'work experience', 'linkedin', 'github', 'bachelor'],
    categories: ['Document'],
    priority: 95,
  },
  {
    id: 'rule-academic-certs',
    name: 'Academic Certificates',
    enabled: true,
    isDefault: true,
    documentTypeLabel: 'Academic Certificate',
    targetFolderPath: 'Academic/Certificates',
    extensions: ['pdf', 'png', 'jpg', 'jpeg'],
    keywords: ['certificate', 'certified', 'awarded to', 'diploma', 'transcript', 'gpa', 'completion'],
    categories: ['Document', 'Image'],
    priority: 90,
  },
  {
    id: 'rule-invoices',
    name: 'Invoices & Receipts',
    enabled: true,
    isDefault: true,
    documentTypeLabel: 'Invoice / Financial',
    targetFolderPath: 'Finance/Invoices',
    extensions: ['pdf', 'csv', 'xlsx', 'txt'],
    keywords: ['invoice', 'receipt', 'total due', 'subtotal', 'billing', 'tax', 'amount due', 'payment'],
    categories: ['Document', 'Spreadsheet'],
    priority: 88,
  },
  {
    id: 'rule-screenshots',
    name: 'Screenshots',
    enabled: true,
    isDefault: true,
    documentTypeLabel: 'Screenshot',
    targetFolderPath: 'Images/Screenshots',
    extensions: ['png', 'jpg', 'jpeg', 'webp'],
    keywords: ['screenshot', 'screen shot', 'screen_shot', 'capture', 'snip'],
    categories: ['Image'],
    mimePrefixes: ['image/'],
    priority: 85,
  },
  {
    id: 'rule-dev-code',
    name: 'Programming Source Files',
    enabled: true,
    isDefault: true,
    documentTypeLabel: 'Source Code',
    targetFolderPath: 'Development/Code',
    extensions: [
      'ts', 'tsx', 'js', 'jsx', 'py', 'java', 'cpp', 'c', 'cs', 'go', 'rs', 'sql', 'html', 'css', 'json', 'yaml', 'yml',
    ],
    keywords: ['function', 'import ', 'export ', 'const ', 'class ', 'interface ', 'schema', 'endpoint'],
    categories: ['Code'],
    priority: 82,
  },
  {
    id: 'rule-academic-notes',
    name: 'Academic Notes',
    enabled: true,
    isDefault: true,
    documentTypeLabel: 'Academic Notes',
    targetFolderPath: 'Academic/Notes',
    extensions: ['pdf', 'md', 'txt'],
    keywords: ['lecture', 'syllabus', 'assignment', 'homework', 'study guide', 'coursework', 'exam', 'semester'],
    categories: ['Document'],
    priority: 75,
  },
  {
    id: 'rule-reports',
    name: 'Reports & Research',
    enabled: true,
    isDefault: true,
    documentTypeLabel: 'Report / Research',
    targetFolderPath: 'Documents/Reports',
    extensions: ['pdf', 'md', 'txt'],
    keywords: ['executive summary', 'methodology', 'findings', 'conclusion', 'quarterly report', 'annual report', 'research'],
    categories: ['Document'],
    priority: 70,
  },
];

export function getFolderPath(folderId: string | null, folders: FolderRecord[]): string {
  if (!folderId) return 'Root';
  const map = new Map(folders.map((f) => [f.id, f]));
  const parts: string[] = [];
  let curr: FolderRecord | undefined = map.get(folderId);
  let guard = 0;
  while (curr && guard < 10) {
    parts.unshift(curr.name);
    curr = curr.parentId ? map.get(curr.parentId) : undefined;
    guard++;
  }
  return parts.length > 0 ? parts.join('/') : 'Root';
}

export async function ensureNestedFolderPath(
  targetPath: string,
  existingFolders: FolderRecord[],
  createFolder: (name: string, parentId?: string | null, color?: string) => Promise<FolderRecord>
): Promise<FolderRecord> {
  const segments = targetPath
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    throw new Error('Target folder path cannot be empty.');
  }

  // Work against a mutable copy so newly created parents are visible to child lookups
  const pool = [...existingFolders];
  let parentId: string | null = null;
  let leaf: FolderRecord | null = null;

  for (const seg of segments) {
    const found = pool.find(
      (f) => f.parentId === parentId && f.name.toLowerCase() === seg.toLowerCase()
    );
    if (found) {
      leaf = found;
      parentId = found.id;
    } else {
      const created = await createFolder(seg, parentId, '#3478FF');
      pool.push(created);
      leaf = created;
      parentId = created.id;
    }
  }

  return leaf!;
}

export function analyzeFileForOrganization(
  file: FileRecord,
  rules: OrganizationRule[],
  folders: FolderRecord[]
): OrganizationSuggestion | null {
  const ext = file.extension.toLowerCase();
  const filenameLower = file.name.toLowerCase();
  const textCorpus = [
    file.name,
    file.tags.join(' '),
    file.aiCategory || '',
    file.description || '',
    (file.extractedText || '').slice(0, 12000),
    (file.ocrText || '').slice(0, 6000),
  ]
    .join(' ')
    .toLowerCase();

  const currentFolderPath = getFolderPath(file.folderId, folders);
  const enabledRules = [...rules].filter((r) => r.enabled).sort((a, b) => b.priority - a.priority);

  let bestMatch: {
    rule: OrganizationRule;
    score: number;
    reasons: string[];
  } | null = null;

  for (const rule of enabledRules) {
    let score = 0;
    const reasons: string[] = [];

    const extMatched = rule.extensions.length === 0 || rule.extensions.includes(ext);
    const catMatched = rule.categories.length === 0 || rule.categories.includes(file.category);
    const mimeMatched =
      !rule.mimePrefixes ||
      rule.mimePrefixes.length === 0 ||
      rule.mimePrefixes.some((prefix) => file.mimeType.toLowerCase().startsWith(prefix));

    if (rule.extensions.length > 0 && rule.extensions.includes(ext)) {
      score += 22;
      reasons.push(`extension .${ext}`);
    }
    if (rule.categories.length > 0 && rule.categories.includes(file.category)) {
      score += 15;
      reasons.push(`category "${file.category}"`);
    }
    if (rule.mimePrefixes && rule.mimePrefixes.some((p) => file.mimeType.toLowerCase().startsWith(p))) {
      score += 10;
    }

    const matchedKeywords: string[] = [];
    for (const kw of rule.keywords) {
      const kwLower = kw.trim().toLowerCase();
      if (!kwLower) continue;
      if (filenameLower.includes(kwLower)) {
        score += 26;
        matchedKeywords.push(kw);
      } else if (textCorpus.includes(kwLower)) {
        score += 18;
        matchedKeywords.push(kw);
      }
    }

    if (matchedKeywords.length > 0) {
      reasons.push(`keywords [${matchedKeywords.slice(0, 3).join(', ')}]`);
    }

    // Require strong evidence: either keyword match(es) or explicit code/category+extension alignment
    const hasSufficientEvidence =
      matchedKeywords.length > 0 || (rule.keywords.length === 0 && extMatched && catMatched && mimeMatched);

    // For Source Code rule, extension + category Code is strong enough even without keywords
    const isCodeRuleMatch = rule.id === 'rule-dev-code' && file.category === 'Code' && extMatched;

    if ((hasSufficientEvidence || isCodeRuleMatch) && extMatched && (catMatched || matchedKeywords.length >= 2)) {
      const normalizedScore = Math.min(98, Math.max(45, score));
      if (!bestMatch || normalizedScore > bestMatch.score) {
        bestMatch = { rule, score: normalizedScore, reasons };
      }
    }
  }

  if (!bestMatch) return null;

  // Skip if already in the suggested folder path
  if (currentFolderPath.toLowerCase() === bestMatch.rule.targetFolderPath.toLowerCase()) {
    return null;
  }

  return {
    id: createId('sug'),
    fileId: file.id,
    fileName: file.name,
    currentFolderId: file.folderId,
    currentFolderPath,
    suggestedFolderPath: bestMatch.rule.targetFolderPath,
    documentType: bestMatch.rule.documentTypeLabel,
    confidence: bestMatch.score,
    reason: `Matched rule "${bestMatch.rule.name}" via ${bestMatch.reasons.join(' + ')}.`,
    matchedRuleId: bestMatch.rule.id,
    status: 'pending',
  };
}

export function generateOrganizationSuggestions(
  files: FileRecord[],
  rules: OrganizationRule[],
  folders: FolderRecord[]
): OrganizationSuggestion[] {
  const suggestions: OrganizationSuggestion[] = [];
  for (const file of files) {
    const sug = analyzeFileForOrganization(file, rules, folders);
    if (sug) suggestions.push(sug);
  }
  return suggestions.sort((a, b) => b.confidence - a.confidence);
}
