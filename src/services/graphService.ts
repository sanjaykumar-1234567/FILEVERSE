import { FileRecord, FolderRecord } from '../types/fileverse';

export type GraphNodeKind = 'pdf' | 'image' | 'document' | 'code' | 'folder' | 'other';

export interface GraphNode {
  id: string;
  label: string;
  kind: GraphNodeKind;
  file?: FileRecord;
  folder?: FolderRecord;
  x: number;
  y: number;
  degree: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  reasons: string[];
  kinds: Array<'folder' | 'tag' | 'keyword' | 'text' | 'category' | 'filename' | 'entity'>;
}

export interface FileGraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

const GRAPH_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were', 'have', 'has',
  'not', 'but', 'you', 'your', 'all', 'can', 'will', 'one', 'two', 'page', 'pdf', 'txt',
  'file', 'document', 'data', 'using', 'into', 'more', 'about', 'other', 'their', 'which',
]);

function extractTokens(text: string, limit = 20): Set<string> {
  if (!text) return new Set();
  const counts = new Map<string, number>();
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !GRAPH_STOPWORDS.has(w) && !/^\d+$/.test(w));

  for (const w of words) {
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return new Set(
    Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([w]) => w)
  );
}

function filenameTokens(name: string): Set<string> {
  const base = name.replace(/\.[^.]+$/, '');
  return new Set(
    base
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2 && !/^\d+$/.test(t) && !['final', 'copy', 'doc', 'file', 'new'].includes(t))
  );
}

function resolveNodeKind(file: FileRecord): GraphNodeKind {
  if (file.extension.toLowerCase() === 'pdf') return 'pdf';
  if (file.category === 'Image') return 'image';
  if (file.category === 'Code') return 'code';
  if (file.category === 'Document' || file.category === 'Spreadsheet') return 'document';
  return 'other';
}

export function buildFileGraph(
  files: FileRecord[],
  folders: FolderRecord[],
  options?: { includeFolders?: boolean }
): FileGraphData {
  const includeFolders = options?.includeFolders ?? true;
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  const width = 900;
  const height = 560;
  const cx = width / 2;
  const cy = height / 2;

  // Add folder nodes
  const folderMap = new Map<string, FolderRecord>();
  if (includeFolders) {
    folders.forEach((fld, i) => {
      folderMap.set(fld.id, fld);
      const angle = (i / Math.max(1, folders.length)) * Math.PI * 2;
      nodes.push({
        id: `folder:${fld.id}`,
        label: fld.name,
        kind: 'folder',
        folder: fld,
        x: cx + Math.cos(angle) * 140,
        y: cy + Math.sin(angle) * 110,
        degree: 0,
      });
    });
  }

  // Precompute per-file tokens
  const fileFeatures = files.map((file) => {
    const corpus = [file.extractedText, file.ocrText, file.summary, file.description]
      .filter(Boolean)
      .join(' ')
      .slice(0, 15000);
    return {
      file,
      keywords: extractTokens(corpus, 22),
      nameTokens: filenameTokens(file.name),
      tags: new Set(file.tags.map((t) => t.toLowerCase()).filter((t) => t.length > 1)),
    };
  });

  // Add file nodes in deterministic spiral
  fileFeatures.forEach((feat, i) => {
    const angle = i * 2.39996; // golden angle
    const radius = 95 + Math.sqrt(i + 1) * 42;
    nodes.push({
      id: `file:${feat.file.id}`,
      label: feat.file.name,
      kind: resolveNodeKind(feat.file),
      file: feat.file,
      x: cx + Math.cos(angle) * Math.min(370, radius),
      y: cy + Math.sin(angle) * Math.min(230, radius * 0.75),
      degree: 0,
    });

    if (includeFolders && feat.file.folderId && folderMap.has(feat.file.folderId)) {
      const fld = folderMap.get(feat.file.folderId)!;
      edges.push({
        id: `edge:fld:${feat.file.id}:${fld.id}`,
        source: `file:${feat.file.id}`,
        target: `folder:${fld.id}`,
        weight: 2,
        reasons: [`Located in folder "${fld.name}"`],
        kinds: ['folder'],
      });
    }
  });

  // Pairwise file relationships
  for (let i = 0; i < fileFeatures.length; i++) {
    for (let j = i + 1; j < fileFeatures.length; j++) {
      const a = fileFeatures[i];
      const b = fileFeatures[j];
      const reasons: string[] = [];
      const kinds: GraphEdge['kinds'] = [];
      let weight = 0;

      // 1. Shared tags
      const sharedTags = Array.from(a.tags).filter((t) => b.tags.has(t));
      if (sharedTags.length > 0) {
        weight += sharedTags.length * 2;
        kinds.push('tag');
        reasons.push(`Common tags: ${sharedTags.slice(0, 3).map((t) => `#${t}`).join(', ')}`);
      }

      // 2. Shared AI classification
      if (a.file.aiCategory && b.file.aiCategory && a.file.aiCategory === b.file.aiCategory) {
        weight += 2;
        kinds.push('category');
        reasons.push(`Shared classification: ${a.file.aiCategory}`);
      } else if (a.file.category === b.file.category && a.file.category !== 'Other') {
        // Weak signal alone; only contributes if paired or noted
        weight += 0.5;
      }

      // 2b. Shared extracted entities (people, orgs, dates, amounts)
      const entsA = new Set((a.file.keyEntities || []).map((e) => e.toLowerCase()));
      const entsB = new Set((b.file.keyEntities || []).map((e) => e.toLowerCase()));
      const sharedEnts = Array.from(entsA).filter((e) => entsB.has(e));
      if (sharedEnts.length > 0) {
        weight += sharedEnts.length * 2.5;
        kinds.push('entity');
        reasons.push(`Shared entities: ${sharedEnts.slice(0, 3).join(', ')}`);
      }

      // 3. Shared extracted/OCR keywords & text similarity
      if (a.keywords.size > 0 && b.keywords.size > 0) {
        const sharedKw = Array.from(a.keywords).filter((k) => b.keywords.has(k));
        const unionSize = a.keywords.size + b.keywords.size - sharedKw.length;
        const sim = unionSize > 0 ? sharedKw.length / unionSize : 0;

        if (sharedKw.length >= 3) {
          weight += Math.min(6, sharedKw.length);
          kinds.push('keyword');
          reasons.push(`Shared keywords: ${sharedKw.slice(0, 4).join(', ')}`);
        }
        if (sim >= 0.16) {
          weight += 3;
          kinds.push('text');
          reasons.push(`Similar extracted text (${Math.round(sim * 100)}% keyword overlap)`);
        }
      }

      // 4. Similar filenames
      const sharedName = Array.from(a.nameTokens).filter((t) => b.nameTokens.has(t));
      if (sharedName.length > 0) {
        weight += sharedName.length * 2;
        kinds.push('filename');
        reasons.push(`Similar filename (${sharedName.slice(0, 2).join(', ')})`);
      }

      // 5. Same non-null folder
      if (a.file.folderId && a.file.folderId === b.file.folderId && !includeFolders) {
        const fldName = folderMap.get(a.file.folderId)?.name || 'Same folder';
        weight += 2;
        kinds.push('folder');
        reasons.push(`Same folder: ${fldName}`);
      }

      if (reasons.length > 0 && weight >= 2) {
        edges.push({
          id: `edge:${a.file.id}:${b.file.id}`,
          source: `file:${a.file.id}`,
          target: `file:${b.file.id}`,
          weight,
          reasons,
          kinds,
        });
      }
    }
  }

  // Compute node degrees
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  for (const e of edges) {
    const s = nodeMap.get(e.source);
    const t = nodeMap.get(e.target);
    if (s) s.degree++;
    if (t) t.degree++;
  }

  // Lightweight deterministic force relaxation (30 iterations, O(N^2) capped safely for library sizes)
  if (nodes.length <= 120) {
    for (let iter = 0; iter < 30; iter++) {
      // Repulsion
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[j].x - nodes[i].x;
          const dy = nodes[j].y - nodes[i].y;
          const distSq = Math.max(100, dx * dx + dy * dy);
          const dist = Math.sqrt(distSq);
          const force = 950 / distSq;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          nodes[i].x -= fx;
          nodes[i].y -= fy;
          nodes[j].x += fx;
          nodes[j].y += fy;
        }
      }
      // Spring attraction along edges
      for (const e of edges) {
        const s = nodeMap.get(e.source);
        const t = nodeMap.get(e.target);
        if (!s || !t) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
        const targetDist = 115;
        const pull = (dist - targetDist) * 0.04;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        s.x += fx;
        s.y += fy;
        t.x -= fx;
        t.y -= fy;
      }
      // Gentle center gravity + bounds clamp
      for (const n of nodes) {
        n.x += (cx - n.x) * 0.02;
        n.y += (cy - n.y) * 0.02;
        n.x = Math.max(50, Math.min(width - 50, n.x));
        n.y = Math.max(45, Math.min(height - 45, n.y));
      }
    }
  }

  return { nodes, edges };
}
