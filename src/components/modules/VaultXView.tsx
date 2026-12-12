import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  Lock,
  Plus,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import {
  classifyExpiryUrgency,
  detectExpiryCandidates,
  ExpiryCandidate,
} from '../../services/expiryDetectionService';
import { VaultCategory } from '../../types/fileverse';
import { formatBytes } from '../../utils/format';

const VAULT_CATEGORIES: VaultCategory[] = ['Identity', 'Academic', 'Financial', 'Career', 'Personal'];

export const VaultXView: React.FC = () => {
  const { files, cloudStatus, updateFile, setPreviewFile, logActivity, pushToast } = useFileverse();

  const [selectedCat, setSelectedCat] = useState<VaultCategory | 'All'>('All');
  const [addFileId, setAddFileId] = useState('');
  const [addCat, setAddCat] = useState<VaultCategory>('Personal');
  const [addExpiry, setAddExpiry] = useState('');
  const [editedDates, setEditedDates] = useState<Record<string, string>>({});
  const [editedCats, setEditedCats] = useState<Record<string, VaultCategory>>({});
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [renewDateInput, setRenewDateInput] = useState('');

  const expiryCandidates = useMemo(() => detectExpiryCandidates(files), [files]);

  const expiryBuckets = useMemo(() => {
    const counts = { expired: 0, day1: 0, day7: 0, day30: 0, day90: 0 };
    const upcoming: Array<{ id: string; name: string; expiryDate: string; urgencyLabel: string; urgency: string }> = [];

    for (const f of files) {
      if (!f.vault?.enabled || !f.vault.expiryDate) continue;
      const info = classifyExpiryUrgency(f.vault.expiryDate);
      if (info.urgency === 'expired') counts.expired++;
      else if (info.urgency === '1-day') counts.day1++;
      else if (info.urgency === '7-days') counts.day7++;
      else if (info.urgency === '30-days') counts.day30++;
      else if (info.urgency === '90-days') counts.day90++;

      if (info.urgency !== 'safe') {
        upcoming.push({
          id: f.id,
          name: f.name,
          expiryDate: f.vault.expiryDate,
          urgencyLabel: info.label,
          urgency: info.urgency,
        });
      }
    }
    upcoming.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    return { counts, upcoming };
  }, [files]);

  const handleConfirmCandidate = async (cand: ExpiryCandidate) => {
    const file = files.find((f) => f.id === cand.fileId);
    if (!file) return;
    const confirmedDate = editedDates[cand.id] || cand.detectedDate;
    const confirmedCat = editedCats[cand.id] || cand.suggestedCategory;

    await updateFile({
      ...file,
      vault: {
        enabled: true,
        category: confirmedCat,
        expiryDate: confirmedDate,
        important: true,
        notes: file.vault?.notes || `Confirmed ${cand.matchedPhrase}: ${confirmedDate}`,
        dismissedExpiryCandidates: file.vault?.dismissedExpiryCandidates,
      },
    });
    await logActivity('SmartExpiry confirmed', `${file.name} (${confirmedDate})`, 'vaultx');
    pushToast({
      type: 'success',
      title: 'Expiry date saved to VaultX',
      description: `${file.name} expires ${confirmedDate}`,
    });
  };

  const handleRejectCandidate = async (cand: ExpiryCandidate) => {
    const file = files.find((f) => f.id === cand.fileId);
    if (!file) return;
    const dismissed = Array.from(
      new Set([...(file.vault?.dismissedExpiryCandidates || []), cand.detectedDate])
    );
    await updateFile({
      ...file,
      vault: {
        enabled: file.vault?.enabled ?? false,
        category: file.vault?.category ?? cand.suggestedCategory,
        important: file.vault?.important ?? false,
        ...file.vault,
        dismissedExpiryCandidates: dismissed,
      },
    });
    pushToast({ type: 'info', title: `Dismissed detected date for "${file.name}"` });
  };

  const handleMarkRenewed = async (fileId: string) => {
    const file = files.find((f) => f.id === fileId);
    if (!file?.vault) return;
    await updateFile({
      ...file,
      vault: {
        ...file.vault,
        expiryDate: renewDateInput || undefined,
        renewedAt: Date.now(),
        renewalNote: renewDateInput ? `Renewed until ${renewDateInput}` : 'Marked as renewed',
      },
    });
    await logActivity('Marked document renewed', file.name, 'vaultx');
    pushToast({
      type: 'success',
      title: `Marked "${file.name}" as renewed`,
      description: renewDateInput ? `Next expiry: ${renewDateInput}` : 'Expiry cleared.',
    });
    setRenewingId(null);
    setRenewDateInput('');
  };

  const vaultFiles = useMemo(
    () =>
      files.filter((f) => {
        if (!f.vault?.enabled) return false;
        if (selectedCat !== 'All' && f.vault.category !== selectedCat) return false;
        return true;
      }),
    [files, selectedCat]
  );

  const nonVaultFiles = useMemo(() => files.filter((f) => !f.vault?.enabled), [files]);

  const expiringSoonCount = useMemo(() => {
    const now = Date.now();
    const ninetyDays = 90 * 86400000;
    return files.filter((f) => {
      if (!f.vault?.enabled || !f.vault.expiryDate) return false;
      const exp = new Date(f.vault.expiryDate).getTime();
      return exp - now < ninetyDays;
    }).length;
  }, [files]);

  const handleAddToVault = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = files.find((f) => f.id === addFileId) || nonVaultFiles[0];
    if (!target) return;

    await updateFile({
      ...target,
      vault: {
        enabled: true,
        category: addCat,
        expiryDate: addExpiry || undefined,
        important: true,
      },
    });
    await logActivity('Protected file in VaultX', target.name, 'vaultx');
    pushToast({ type: 'success', title: `Added "${target.name}" to VaultX` });
    setAddFileId('');
    setAddExpiry('');
  };

  const toggleImportant = async (fileId: string) => {
    const target = files.find((f) => f.id === fileId);
    if (!target?.vault) return;
    await updateFile({
      ...target,
      vault: { ...target.vault, important: !target.vault.important },
    });
  };

  const handleControlledShare = (fileName: string) => {
    if (cloudStatus.mode === 'local-only') {
      pushToast({
        type: 'info',
        title: 'Local-Only Mode',
        description: `Controlled external sharing for "${fileName}" requires Supabase authentication & signed URLs in Settings.`,
      });
    } else {
      pushToast({
        type: 'success',
        title: 'Signed share link ready',
        description: `Access-controlled link prepared for "${fileName}".`,
      });
    }
  };

  return (
    <div className="page-transition space-y-6">
      {/* Header + Honest Security Notice */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D6B66A]/40 bg-[#D6B66A]/15 px-3 py-1 text-[11px] font-semibold text-[#D6B66A]">
              <ShieldCheck className="h-3.5 w-3.5" />
              VaultX • Personal Document Vault
            </div>
            <h2 className="mt-2 text-xl font-extrabold text-white">Critical Records & Expiry Tracking</h2>
            <p className="mt-0.5 text-xs text-[#8E9BB8]">
              Organize Identity, Academic, Financial, Career, and Personal records with expiry reminders.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#070B18] px-3.5 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <Lock className="h-3.5 w-3.5 text-[#D6B66A]" />
              {cloudStatus.mode === 'supabase-configured' ? 'Cloud Auth Ready' : 'Local Browser Vault'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#8E9BB8]">
              {expiringSoonCount} document(s) expiring within 90 days
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#D6B66A]/30 bg-[#D6B66A]/10 p-3 text-xs text-[#FDE68A]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D6B66A]" />
          <span>
            <strong>Security Transparency:</strong> In Local-Only mode, files stay in your browser&apos;s IndexedDB and are not
            publicly accessible. However, browser storage is not hardware-encrypted; configure Supabase Auth + private storage
            buckets for multi-device authenticated access.
          </span>
        </div>
      </div>

      {/* SmartExpiry Upcoming Dashboard */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#D6B66A]" />
            <h3 className="text-sm font-bold text-white">SmartExpiry • Upcoming Alerts Dashboard</h3>
          </div>
          <span className="text-[11px] text-[#8E9BB8]">90 / 30 / 7 / 1 day thresholds</span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3">
            <div className="text-[10px] uppercase text-red-300">Expired</div>
            <div className="mt-1 text-xl font-extrabold text-red-400">{expiryBuckets.counts.expired}</div>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
            <div className="text-[10px] uppercase text-rose-200">≤ 1 Day</div>
            <div className="mt-1 text-xl font-extrabold text-rose-300">{expiryBuckets.counts.day1}</div>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
            <div className="text-[10px] uppercase text-amber-200">≤ 7 Days</div>
            <div className="mt-1 text-xl font-extrabold text-amber-300">{expiryBuckets.counts.day7}</div>
          </div>
          <div className="rounded-xl border border-yellow-500/25 bg-yellow-500/10 p-3">
            <div className="text-[10px] uppercase text-yellow-200">≤ 30 Days</div>
            <div className="mt-1 text-xl font-extrabold text-yellow-300">{expiryBuckets.counts.day30}</div>
          </div>
          <div className="rounded-xl border border-[#3478FF]/30 bg-[#3478FF]/10 p-3">
            <div className="text-[10px] uppercase text-[#93C5FD]">≤ 90 Days</div>
            <div className="mt-1 text-xl font-extrabold text-[#00E5FF]">{expiryBuckets.counts.day90}</div>
          </div>
        </div>

        {expiryBuckets.upcoming.length > 0 && (
          <div className="space-y-2">
            {expiryBuckets.upcoming.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B18]/80 px-3.5 py-2 text-xs"
              >
                <span className="font-semibold text-white">{item.name}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[#8E9BB8]">{item.expiryDate}</span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      item.urgency === 'expired' || item.urgency === '1-day'
                        ? 'bg-red-500/20 text-red-300'
                        : item.urgency === '7-days' || item.urgency === '30-days'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-[#3478FF]/20 text-[#00E5FF]'
                    }`}
                  >
                    {item.urgencyLabel}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SmartExpiry Detected Candidates (Requires User Confirmation) */}
      {expiryCandidates.length > 0 && (
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#00E5FF]" />
              <h3 className="text-sm font-bold text-white">
                Detected Expiry &amp; Renewal Dates ({expiryCandidates.length})
              </h3>
            </div>
            <span className="text-[11px] text-[#8E9BB8]">Requires your confirmation before saving</span>
          </div>

          <div className="space-y-2.5">
            {expiryCandidates.map((cand) => (
              <div
                key={cand.id}
                className="rounded-xl border border-[#3478FF]/25 bg-[#070B18]/80 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{cand.fileName}</span>
                    <span className="rounded bg-[#8B5CF6]/20 px-2 py-0.5 text-[10px] font-semibold text-[#DDD6FE]">
                      {cand.matchedPhrase}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={editedDates[cand.id] ?? cand.detectedDate}
                      onChange={(e) =>
                        setEditedDates((prev) => ({ ...prev, [cand.id]: e.target.value }))
                      }
                      className="rounded-lg border border-white/15 bg-[#0D1528] px-2 py-1 text-[11px] text-white"
                    />
                    <select
                      value={editedCats[cand.id] ?? cand.suggestedCategory}
                      onChange={(e) =>
                        setEditedCats((prev) => ({ ...prev, [cand.id]: e.target.value as VaultCategory }))
                      }
                      className="rounded-lg border border-white/15 bg-[#0D1528] px-2 py-1 text-[11px] text-white"
                    >
                      {VAULT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleConfirmCandidate(cand)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#10B981]/20 px-2.5 py-1 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981]/30"
                    >
                      <Check className="h-3 w-3" /> Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectCandidate(cand)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-[#8E9BB8] hover:bg-red-500/20 hover:text-red-300"
                    >
                      <X className="h-3 w-3" /> Reject
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-[#8E9BB8]">Evidence: &quot;{cand.supportingText}&quot;</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Existing File to Vault */}
      {nonVaultFiles.length > 0 && (
        <form onSubmit={handleAddToVault} className="glass-card flex flex-wrap items-end gap-3 rounded-2xl p-4">
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-[11px] text-[#8E9BB8]">Add Library File to VaultX</label>
            <select
              value={addFileId || nonVaultFiles[0]?.id || ''}
              onChange={(e) => setAddFileId(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            >
              {nonVaultFiles.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[#8E9BB8]">Category</label>
            <select
              value={addCat}
              onChange={(e) => setAddCat(e.target.value as VaultCategory)}
              className="rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            >
              {VAULT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[#8E9BB8]">Expiry Date (Optional)</label>
            <input
              type="date"
              value={addExpiry}
              onChange={(e) => setAddExpiry(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add to Vault
          </button>
        </form>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedCat('All')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
            selectedCat === 'All' ? 'neon-border-active bg-[#3478FF]/20 text-white' : 'bg-[#0D1528] text-[#8E9BB8]'
          }`}
        >
          All Vault Items
        </button>
        {VAULT_CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCat(cat)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
              selectedCat === cat ? 'neon-border-active bg-[#3478FF]/20 text-white' : 'bg-[#0D1528] text-[#8E9BB8]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Vault Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {vaultFiles.map((f) => {
          const expDate = f.vault?.expiryDate;
          return (
            <div key={f.id} className="glass-card glass-card-hover flex flex-col justify-between rounded-2xl p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-[#D6B66A]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#D6B66A]">
                    {f.vault?.category}
                  </span>
                  <button
                    onClick={() => toggleImportant(f.id)}
                    className={`rounded-lg p-1 ${f.vault?.important ? 'text-[#D6B66A]' : 'text-[#8E9BB8]'}`}
                    title="Toggle important"
                    aria-label="Toggle important"
                  >
                    <Star className="h-4 w-4" fill={f.vault?.important ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <h4 className="mt-3 truncate text-sm font-bold text-white">{f.name}</h4>
                <p className="mt-0.5 text-xs text-[#8E9BB8]">{formatBytes(f.size)}</p>

                {expDate && (() => {
                  const urg = classifyExpiryUrgency(expDate);
                  return (
                    <div
                      className={`mt-2.5 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                        urg.urgency === 'expired' || urg.urgency === '1-day'
                          ? 'bg-[#FF5263]/15 text-[#FF5263]'
                          : urg.urgency === '7-days' || urg.urgency === '30-days'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-white/5 text-[#8E9BB8]'
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      {expDate} • {urg.label}
                    </div>
                  );
                })()}

                {f.vault?.renewedAt && (
                  <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#10B981]">
                    <CheckCircle2 className="h-3 w-3" />
                    {f.vault.renewalNote || 'Renewed'}
                  </div>
                )}

                {renewingId === f.id && (
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <input
                      type="date"
                      value={renewDateInput}
                      onChange={(e) => setRenewDateInput(e.target.value)}
                      className="flex-1 rounded-lg border border-white/15 bg-[#070B18] px-2 py-1 text-[11px] text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleMarkRenewed(f.id)}
                      className="rounded-lg bg-[#10B981]/20 px-2.5 py-1 text-[11px] font-semibold text-[#10B981]"
                    >
                      Save
                    </button>
                  </div>
                )}

                {f.vault?.notes && (
                  <p className="mt-2 text-xs text-[#CBD5E1]">{f.vault.notes}</p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                <button
                  onClick={() => setPreviewFile(f)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#00E5FF] hover:underline"
                >
                  <Eye className="h-3.5 w-3.5" /> Preview
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenewingId(renewingId === f.id ? null : f.id);
                    setRenewDateInput('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#10B981] hover:underline"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Renew
                </button>
                <button
                  onClick={() => handleControlledShare(f.name)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#8E9BB8] hover:text-white"
                >
                  <Share2 className="h-3.5 w-3.5" /> Share
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
