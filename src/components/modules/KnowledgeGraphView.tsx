import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Eye, Network, Search } from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { buildFileGraph, GraphNodeKind } from '../../services/graphService';
import { formatBytes } from '../../utils/format';

export const KnowledgeGraphView: React.FC = () => {
  const { files, folders, setPreviewFile } = useFileverse();

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<GraphNodeKind | 'all'>('all');
  const [relFilter, setRelFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const graph = useMemo(() => buildFileGraph(files, folders, { includeFolders: true }), [files, folders]);

  const visibleNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return graph.nodes.filter((n) => {
      if (kindFilter !== 'all' && n.kind !== kindFilter) return false;
      if (q && !n.label.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [graph.nodes, kindFilter, search]);

  const nodeIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(
    () =>
      graph.edges.filter((e) => {
        if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) return false;
        if (relFilter !== 'all' && !e.kinds.includes(relFilter as never)) return false;
        return true;
      }),
    [graph.edges, nodeIds, relFilter]
  );

  const relDistChart = useMemo(() => {
    const counts: Record<string, number> = {
      entity: 0,
      keyword: 0,
      tag: 0,
      category: 0,
      folder: 0,
      filename: 0,
    };
    for (const e of visibleEdges) {
      for (const k of e.kinds) {
        if (k in counts) counts[k]++;
      }
    }
    return Object.entries(counts).map(([type, count]) => ({ type, count }));
  }, [visibleEdges]);

  const nodeMap = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);
  const selectedNode = selectedId ? nodeMap.get(selectedId) || null : null;

  const recommendations = useMemo(() => {
    if (!selectedNode) return [];
    return visibleEdges
      .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
      .sort((a, b) => b.weight - a.weight)
      .map((e) => ({
        edge: e,
        node: nodeMap.get(e.source === selectedNode.id ? e.target : e.source),
      }))
      .filter((x) => Boolean(x.node));
  }, [selectedNode, visibleEdges, nodeMap]);

  return (
    <div className="page-transition space-y-5">
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 px-3 py-1 text-[11px] font-semibold text-[#DDD6FE]">
            <Network className="h-3.5 w-3.5" />
            KnowledgeGraph • Document Relationship Engine
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Entity, Keyword &amp; Topic Knowledge Network</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Transparent relationship scoring across extracted entities, keywords, tags, categories, filenames, and folders.
          </p>
        </div>

        <div className="text-xs rounded-xl border border-white/10 bg-[#070B18] px-3.5 py-2 text-[#CBD5E1]">
          {visibleNodes.length} Nodes • {visibleEdges.length} Relationships
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#8E9BB8]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search nodes..."
              className="rounded-xl border border-white/15 bg-[#070B18] py-1.5 pl-8 pr-3 text-xs text-white"
            />
          </div>
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as GraphNodeKind | 'all')}
            className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white"
          >
            <option value="all">All File Types</option>
            <option value="pdf">PDF</option>
            <option value="document">Documents</option>
            <option value="image">Images</option>
            <option value="code">Code</option>
            <option value="folder">Folders</option>
          </select>
          <select
            value={relFilter}
            onChange={(e) => setRelFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white"
          >
            <option value="all">All Relationships</option>
            <option value="entity">Shared Entities</option>
            <option value="keyword">Shared Keywords</option>
            <option value="tag">Common Tags</option>
            <option value="category">Shared Classification</option>
            <option value="folder">Folder Links</option>
            <option value="filename">Similar Filenames</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))} className="rounded-lg bg-white/5 px-2.5 py-1 text-white">-</button>
          <span className="text-[#8E9BB8]">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(2.2, z + 0.2))} className="rounded-lg bg-white/5 px-2.5 py-1 text-white">+</button>
        </div>
      </div>

      {/* Graph + Recommendations + Analytics */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-2 lg:col-span-8">
          <svg viewBox="0 0 900 560" className="h-[460px] w-full rounded-xl bg-[#050814]">
            <g transform={`translate(450, 280) scale(${zoom}) translate(-450, -280)`}>
              {visibleEdges.map((e) => {
                const s = nodeMap.get(e.source);
                const t = nodeMap.get(e.target);
                if (!s || !t) return null;
                const hi = selectedId === e.source || selectedId === e.target;
                return (
                  <line
                    key={e.id}
                    x1={s.x}
                    y1={s.y}
                    x2={t.x}
                    y2={t.y}
                    stroke={hi ? '#00E5FF' : '#8B5CF6'}
                    strokeOpacity={hi ? 0.9 : 0.3}
                    strokeWidth={hi ? 2.5 : 1.2}
                  />
                );
              })}
              {visibleNodes.map((n) => (
                <g
                  key={n.id}
                  transform={`translate(${n.x}, ${n.y})`}
                  className="cursor-pointer"
                  onClick={() => setSelectedId(n.id)}
                >
                  <circle
                    r={n.kind === 'folder' ? 12 : 11}
                    fill={n.kind === 'folder' ? '#D6B66A' : n.kind === 'pdf' ? '#EF4444' : '#3478FF'}
                    stroke={selectedId === n.id ? '#FFFFFF' : '#00E5FF'}
                    strokeWidth={selectedId === n.id ? 3 : 1}
                  />
                  <text y={22} textAnchor="middle" fill="#E2E8F0" fontSize="10">
                    {n.label.length > 16 ? `${n.label.slice(0, 14)}…` : n.label}
                  </text>
                </g>
              ))}
            </g>
          </svg>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="glass-card rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
              Related Document Recommendations
            </h3>
            {selectedNode ? (
              <>
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span className="truncate">{selectedNode.label}</span>
                  {selectedNode.file && (
                    <button
                      type="button"
                      onClick={() => setPreviewFile(selectedNode.file!)}
                      className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </button>
                  )}
                </div>
                {selectedNode.file && (
                  <div className="text-[11px] text-[#8E9BB8]">{formatBytes(selectedNode.file.size)}</div>
                )}
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {recommendations.map(({ edge, node }) => (
                    <div key={edge.id} className="rounded-xl border border-white/10 bg-[#070B18] p-2.5 text-xs">
                      <div className="font-semibold text-[#00E5FF]">{node!.label}</div>
                      <div className="mt-0.5 text-[11px] text-[#CBD5E1]">{edge.reasons.join(' • ')}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-[#8E9BB8]">Select a node to inspect connected documents and relationship scores.</p>
            )}
          </div>

          <div className="glass-card rounded-2xl p-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
              Relationship Distribution
            </h3>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={relDistChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="type" stroke="#8E9BB8" fontSize={10} />
                  <YAxis stroke="#8E9BB8" fontSize={10} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                  <Bar dataKey="count" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
