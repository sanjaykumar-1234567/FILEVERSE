import React, { useMemo, useRef, useState } from 'react';
import {
  Eye,
  Filter,
  GitFork,
  Maximize2,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import { buildFileGraph, GraphEdge, GraphNode, GraphNodeKind } from '../../services/graphService';
import { formatBytes } from '../../utils/format';

const KIND_STYLES: Record<GraphNodeKind, { fill: string; stroke: string; label: string }> = {
  pdf: { fill: '#EF4444', stroke: '#FCA5A5', label: 'PDF' },
  image: { fill: '#8B5CF6', stroke: '#DDD6FE', label: 'Image' },
  document: { fill: '#3478FF', stroke: '#93C5FD', label: 'Document' },
  code: { fill: '#10B981', stroke: '#6EE7B7', label: 'Code' },
  folder: { fill: '#D6B66A', stroke: '#FDE68A', label: 'Folder' },
  other: { fill: '#64748B', stroke: '#CBD5E1', label: 'Other' },
};

export const FileGraphView: React.FC = () => {
  const { files, folders, setPreviewFile } = useFileverse();

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<GraphNodeKind | 'all'>('all');
  const [includeFolders, setIncludeFolders] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  // Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const draggingRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const graph = useMemo(
    () => buildFileGraph(files, folders, { includeFolders }),
    [files, folders, includeFolders]
  );

  const visibleNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return graph.nodes.filter((n) => {
      if (kindFilter !== 'all' && n.kind !== kindFilter) return false;
      if (q && !n.label.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [graph.nodes, kindFilter, search]);

  const visibleNodeSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(
    () => graph.edges.filter((e) => visibleNodeSet.has(e.source) && visibleNodeSet.has(e.target)),
    [graph.edges, visibleNodeSet]
  );

  const nodeMap = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

  const selectedNode: GraphNode | null = selectedNodeId ? nodeMap.get(selectedNodeId) || null : null;
  const selectedEdge: GraphEdge | null = selectedEdgeId
    ? graph.edges.find((e) => e.id === selectedEdgeId) || null
    : null;

  const connectedToSelected = useMemo(() => {
    if (!selectedNode) return [];
    return visibleEdges
      .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
      .map((e) => {
        const otherId = e.source === selectedNode.id ? e.target : e.source;
        return {
          edge: e,
          node: nodeMap.get(otherId),
        };
      })
      .filter((item): item is { edge: GraphEdge; node: GraphNode } => Boolean(item.node));
  }, [selectedNode, visibleEdges, nodeMap]);

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((z) => Math.max(0.45, Math.min(2.6, Number((z + delta).toFixed(2)))));
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).tagName !== 'svg') return;
    draggingRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!draggingRef.current.active) return;
    const dx = (e.clientX - draggingRef.current.startX) / zoom;
    const dy = (e.clientY - draggingRef.current.startY) / zoom;
    setPan({
      x: draggingRef.current.origX + dx,
      y: draggingRef.current.origY + dy,
    });
  };

  const handleMouseUp = () => {
    draggingRef.current.active = false;
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <GitFork className="h-3.5 w-3.5" />
            FileGraph • Visual Relationship Map
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Local File Knowledge Graph</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Discovers real connections from shared keywords, text overlap, tags, categories, filenames, and folders. Click any node to inspect or preview.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-xl border border-white/10 bg-[#070B18] px-3 py-1.5 text-[#CBD5E1]">
            {visibleNodes.length} Nodes • {visibleEdges.length} Connections
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#8E9BB8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter nodes by name..."
              className="rounded-xl border border-white/15 bg-[#070B18] py-1.5 pl-8 pr-3 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-[#8E9BB8]" />
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as GraphNodeKind | 'all')}
              className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white"
            >
              <option value="all">All Node Types</option>
              <option value="pdf">PDFs</option>
              <option value="document">Documents</option>
              <option value="image">Images</option>
              <option value="code">Code</option>
              <option value="folder">Folders</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setIncludeFolders((v) => !v)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              includeFolders
                ? 'bg-[#D6B66A]/20 text-[#FDE68A] border border-[#D6B66A]/40'
                : 'border border-white/10 bg-[#070B18] text-[#8E9BB8]'
            }`}
          >
            {includeFolders ? 'Folders Shown' : 'Folders Hidden'}
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.2).toFixed(2))))}
            className="rounded-lg border border-white/10 bg-[#070B18] p-1.5 text-[#CBD5E1] hover:text-white"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[44px] text-center text-xs text-[#8E9BB8]">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
            className="rounded-lg border border-white/10 bg-[#070B18] p-1.5 text-[#CBD5E1] hover:text-white"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded-lg border border-white/10 bg-[#070B18] p-1.5 text-[#CBD5E1] hover:text-white"
            title="Reset view"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Graph Canvas + Detail Panel */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card relative overflow-hidden rounded-2xl p-2 lg:col-span-8">
          {/* Legend */}
          <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-wrap gap-2 rounded-xl border border-white/10 bg-[#070B18]/85 px-3 py-1.5 text-[10px]">
            {(Object.keys(KIND_STYLES) as GraphNodeKind[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1 text-[#CBD5E1]">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: KIND_STYLES[k].fill }}
                />
                {KIND_STYLES[k].label}
              </span>
            ))}
          </div>

          <svg
            viewBox="0 0 900 560"
            className="h-[520px] w-full cursor-grab rounded-xl bg-[#050814] active:cursor-grabbing"
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          >
            <g transform={`translate(${450 + pan.x * zoom}, ${280 + pan.y * zoom}) scale(${zoom}) translate(-450, -280)`}>
              {/* Edges */}
              {visibleEdges.map((edge) => {
                const s = nodeMap.get(edge.source);
                const t = nodeMap.get(edge.target);
                if (!s || !t) return null;
                const isHighlighted =
                  selectedEdgeId === edge.id ||
                  selectedNodeId === edge.source ||
                  selectedNodeId === edge.target;
                return (
                  <line
                    key={edge.id}
                    x1={s.x}
                    y1={s.y}
                    x2={t.x}
                    y2={t.y}
                    stroke={isHighlighted ? '#00E5FF' : '#3478FF'}
                    strokeOpacity={isHighlighted ? 0.9 : 0.28}
                    strokeWidth={isHighlighted ? Math.min(4, 1.5 + edge.weight * 0.3) : 1.2}
                    className="cursor-pointer transition-opacity"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedEdgeId(edge.id);
                      setSelectedNodeId(null);
                    }}
                  />
                );
              })}

              {/* Nodes */}
              {visibleNodes.map((node) => {
                const style = KIND_STYLES[node.kind];
                const isSelected = selectedNodeId === node.id;
                const radius = node.kind === 'folder' ? 14 : Math.min(18, 10 + node.degree * 1.2);
                const shortLabel =
                  node.label.length > 18 ? `${node.label.slice(0, 16)}…` : node.label;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedNodeId(node.id);
                      setSelectedEdgeId(null);
                    }}
                  >
                    {node.kind === 'folder' ? (
                      <rect
                        x={-13}
                        y={-11}
                        width={26}
                        height={22}
                        rx={5}
                        fill={style.fill}
                        stroke={isSelected ? '#FFFFFF' : style.stroke}
                        strokeWidth={isSelected ? 3 : 1.5}
                      />
                    ) : (
                      <circle
                        r={radius}
                        fill={style.fill}
                        stroke={isSelected ? '#FFFFFF' : style.stroke}
                        strokeWidth={isSelected ? 3 : 1.5}
                      />
                    )}
                    <text
                      y={radius + 13}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize="10"
                      fontWeight={isSelected ? '700' : '500'}
                    >
                      {shortLabel}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Detail Panel */}
        <div className="glass-card rounded-2xl p-5 lg:col-span-4 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Relationship Inspector
          </h3>

          {selectedNode ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#070B18]/80 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold text-white">{selectedNode.label}</span>
                  <span
                    className="shrink-0 rounded px-2 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: KIND_STYLES[selectedNode.kind].fill }}
                  >
                    {KIND_STYLES[selectedNode.kind].label}
                  </span>
                </div>

                {selectedNode.file && (
                  <>
                    <div className="text-[11px] text-[#8E9BB8]">
                      {selectedNode.file.aiCategory || selectedNode.file.category} •{' '}
                      {formatBytes(selectedNode.file.size)}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewFile(selectedNode.file!)}
                      className="neon-btn-primary mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white"
                    >
                      <Eye className="h-3.5 w-3.5" /> Open File Preview
                    </button>
                  </>
                )}
              </div>

              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8E9BB8]">
                  Connected Nodes ({connectedToSelected.length})
                </div>
                {connectedToSelected.length === 0 ? (
                  <p className="text-xs text-[#8E9BB8]">No detected connections for this node.</p>
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {connectedToSelected.map(({ edge, node }) => (
                      <div
                        key={edge.id}
                        className="rounded-xl border border-white/10 bg-[#070B18]/70 p-2.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(node.id)}
                          className="font-bold text-[#00E5FF] hover:underline text-left"
                        >
                          {node.label}
                        </button>
                        <ul className="mt-1 space-y-0.5 text-[11px] text-[#CBD5E1]">
                          {edge.reasons.map((r, i) => (
                            <li key={i}>• {r}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : selectedEdge ? (
            <div className="rounded-xl border border-[#00E5FF]/30 bg-[#070B18]/80 p-4 space-y-2 text-xs">
              <div className="font-bold text-white">Connection Details</div>
              <div className="text-[#00E5FF]">
                {nodeMap.get(selectedEdge.source)?.label} ↔ {nodeMap.get(selectedEdge.target)?.label}
              </div>
              <ul className="space-y-1 text-[#CBD5E1]">
                {selectedEdge.reasons.map((r, i) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#070B18]/60 p-6 text-center text-xs text-[#8E9BB8]">
              Click any node or connecting line in the graph to view relationship reasons and open file previews.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
