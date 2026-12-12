import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  CopyCheck,
  Database,
  Layers,
  Loader2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import {
  analyzeDeduplication,
  FileBlobRef,
  listFileBlobRefs,
  listSharedBlobs,
  runContentAddressableDeduplication,
  SharedBlobRecord,
  verifySharedBlobHash,
} from '../../services/storage/deduplicationService';
import { formatBytes } from '../../utils/format';

export const DeduplicationView: React.FC = () => {
  const { files, deleteFileSafely, logActivity, pushToast } = useFileverse();

  const [sharedBlobs, setSharedBlobs] = useState<SharedBlobRecord[]>([]);
  const [blobRefs, setBlobRefs] = useState<FileBlobRef[]>([]);
  const [running, setRunning] = useState(false);
  const [verifyingHash, setVerifyingHash] = useState<string | null>(null);

  const loadStore = useCallback(async () => {
    const [blobs, refs] = await Promise.all([listSharedBlobs(), listFileBlobRefs()]);
    setSharedBlobs(blobs);
    setBlobRefs(refs);
  }, []);

  useEffect(() => {
    loadStore();
  }, [loadStore, files]);

  const stats = useMemo(
    () => analyzeDeduplication(files, sharedBlobs),
    [files, sharedBlobs]
  );

  const handleRunDedup = async () => {
    setRunning(true);
    try {
      const res = await runContentAddressableDeduplication(files);
      await loadStore();
      await logActivity(
        'Content-addressable deduplication',
        `${res.processed} blobs indexed, ${res.sharedCount} shared`,
        'deduplication'
      );
      pushToast({
        type: 'success',
        title: 'Deduplication index updated',
        description: `Verified ${res.verifiedHashes} SHA-256 hash(es); ${res.sharedCount} shared blob(s).`,
      });
    } finally {
      setRunning(false);
    }
  };

  const handleVerifyBlob = async (hash: string) => {
    setVerifyingHash(hash);
    try {
      const ok = await verifySharedBlobHash(hash);
      pushToast({
        type: ok ? 'success' : 'error',
        title: ok ? 'Blob SHA-256 verified' : 'Blob hash mismatch detected',
        description: `${hash.slice(0, 16)}…`,
      });
    } finally {
      setVerifyingHash(null);
    }
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <Layers className="h-3.5 w-3.5" />
            Deduplication Engine • Content-Addressable Storage
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">SHA-256 Shared Blobs &amp; Reference Counting</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Separates file metadata from content-addressable blobs in IndexedDB, verifying SHA-256 hashes before sharing and preserving reference counts.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunDedup}
          disabled={running}
          className="neon-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
          {running ? 'Indexing Blobs...' : 'Index & Verify Shared Blobs'}
        </button>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] text-[#8E9BB8]">Logical Library Size</div>
          <div className="mt-1 text-xl font-extrabold text-white">{formatBytes(stats.logicalBytes)}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] text-[#8E9BB8]">Physical Unique Blobs</div>
          <div className="mt-1 text-xl font-extrabold text-[#00E5FF]">{formatBytes(stats.physicalUniqueBytes)}</div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] text-[#8E9BB8]">Deduplication Savings</div>
          <div className="mt-1 text-xl font-extrabold text-[#10B981]">
            {formatBytes(stats.savedBytes)} ({stats.dedupRatioPct}%)
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[11px] text-[#8E9BB8]">Unique / Shared Blobs</div>
          <div className="mt-1 text-xl font-extrabold text-white">
            {stats.uniqueBlobsCount} / {stats.sharedBlobsCount}
          </div>
        </div>
      </div>

      {/* Chart + Blob Table */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-5 lg:col-span-5">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Logical vs Physical Storage (KB)
          </h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[
                  { name: 'Logical Files', kb: Math.round(stats.logicalBytes / 1024) },
                  { name: 'Unique Blobs', kb: Math.round(stats.physicalUniqueBytes / 1024) },
                  { name: 'Saved Space', kb: Math.round(stats.savedBytes / 1024) },
                ]}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="name" stroke="#8E9BB8" fontSize={11} />
                <YAxis stroke="#8E9BB8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0D1528', borderColor: '#3478FF', fontSize: 12 }} />
                <Bar dataKey="kb" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 lg:col-span-7 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Content-Addressable Shared Blobs ({sharedBlobs.length}) • File Mappings ({blobRefs.length})
          </h3>
          {sharedBlobs.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#8E9BB8]">
              Click <strong>Index &amp; Verify Shared Blobs</strong> to populate the content-addressable store from your uploaded files.
            </p>
          ) : (
            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {sharedBlobs.map((b) => (
                <div
                  key={b.hash}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B18]/80 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-mono text-[#00E5FF]">{b.hash.slice(0, 20)}…</div>
                    <div className="text-[11px] text-[#8E9BB8]">
                      {formatBytes(b.size)} • RefCount: <strong className="text-white">{b.refCount}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={verifyingHash === b.hash}
                    onClick={() => handleVerifyBlob(b.hash)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-[#10B981] hover:bg-white/10"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Verify SHA-256
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Exact Duplicate Groups */}
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
          <CopyCheck className="h-4 w-4" /> Exact Duplicate Groups ({stats.duplicateGroups.length})
        </div>
        {stats.duplicateGroups.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-[#10B981]">
            <CheckCircle2 className="h-4 w-4" /> Zero exact duplicate groups found.
          </div>
        ) : (
          <div className="space-y-3">
            {stats.duplicateGroups.map((grp) => (
              <div key={grp.hash} className="rounded-xl border border-amber-500/25 bg-[#070B18]/80 p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[#00E5FF]">SHA-256: {grp.hash.slice(0, 18)}…</span>
                  <span className="text-amber-300 font-semibold">
                    {grp.files.length} copies • {formatBytes(grp.wastedBytes)} duplicate
                  </span>
                </div>
                <div className="space-y-1">
                  {grp.files.map((f, idx) => (
                    <div key={f.id} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-1.5">
                      <span className="text-white">
                        {f.name}{' '}
                        {idx === 0 && (
                          <span className="ml-1 rounded bg-[#10B981]/20 px-1.5 py-0.5 text-[10px] text-[#10B981]">
                            Primary
                          </span>
                        )}
                      </span>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => deleteFileSafely(f)}
                          className="inline-flex items-center gap-1 text-[11px] text-red-300 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" /> Safe Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
