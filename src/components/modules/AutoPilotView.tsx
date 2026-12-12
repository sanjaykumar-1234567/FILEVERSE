import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCheck,
  Edit3,
  FolderKanban,
  History,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import {
  DEFAULT_ORGANIZATION_RULES,
  ensureNestedFolderPath,
  generateOrganizationSuggestions,
} from '../../services/organizationService';
import { storageAdapter } from '../../services/storageAdapter';
import {
  FileCategory,
  OrganizationHistoryEntry,
  OrganizationRule,
  OrganizationSuggestion,
} from '../../types/fileverse';
import { createId } from '../../utils/format';

const ALL_CATEGORIES: FileCategory[] = [
  'Document',
  'Image',
  'Spreadsheet',
  'Code',
  'Archive',
  'Audio',
  'Video',
  'Other',
];

export const AutoPilotView: React.FC = () => {
  const { files, folders, updateFile, createFolder, logActivity, pushToast } = useFileverse();

  const [rules, setRules] = useState<OrganizationRule[]>([]);
  const [history, setHistory] = useState<OrganizationHistoryEntry[]>([]);
  const [rejectedFileIds, setRejectedFileIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<'suggestions' | 'rules' | 'history'>('suggestions');
  const [overrideTarget, setOverrideTarget] = useState<Record<string, string>>({});
  const [editingOverrideId, setEditingOverrideId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Rule Editor State
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleName, setRuleName] = useState('');
  const [ruleTargetPath, setRuleTargetPath] = useState('');
  const [ruleDocType, setRuleDocType] = useState('');
  const [ruleExtensions, setRuleExtensions] = useState('');
  const [ruleKeywords, setRuleKeywords] = useState('');
  const [ruleCategories, setRuleCategories] = useState<FileCategory[]>(['Document']);
  const [rulePriority, setRulePriority] = useState(80);

  const loadRulesAndHistory = useCallback(async () => {
    let storedRules = await storageAdapter.listOrganizationRules();
    if (storedRules.length === 0) {
      for (const r of DEFAULT_ORGANIZATION_RULES) {
        await storageAdapter.saveOrganizationRule(r);
      }
      storedRules = await storageAdapter.listOrganizationRules();
    }
    const storedHistory = await storageAdapter.listOrganizationHistory();
    setRules(storedRules);
    setHistory(storedHistory);
  }, []);

  useEffect(() => {
    loadRulesAndHistory();
  }, [loadRulesAndHistory]);

  const suggestions: OrganizationSuggestion[] = useMemo(() => {
    return generateOrganizationSuggestions(files, rules, folders).filter(
      (s) => !rejectedFileIds.has(s.fileId)
    );
  }, [files, rules, folders, rejectedFileIds]);

  const applyMove = async (
    fileId: string,
    targetFolderPath: string,
    suggestionLabel?: string
  ) => {
    const file = files.find((f) => f.id === fileId);
    if (!file) return;
    setBusyId(fileId);
    try {
      const targetFolder = await ensureNestedFolderPath(targetFolderPath, folders, createFolder);
      const entry: OrganizationHistoryEntry = {
        id: createId('orghist'),
        fileId: file.id,
        fileName: file.name,
        previousFolderId: file.folderId,
        newFolderId: targetFolder.id,
        suggestedFolderPath: targetFolderPath,
        timestamp: Date.now(),
        undone: false,
      };
      await updateFile({ ...file, folderId: targetFolder.id });
      await storageAdapter.saveOrganizationHistory(entry);
      setHistory((prev) => [entry, ...prev]);
      await logActivity(
        suggestionLabel ? `AutoPilot moved (${suggestionLabel})` : 'AutoPilot moved',
        `${file.name} → ${targetFolderPath}`,
        'autopilot'
      );
      pushToast({
        type: 'success',
        title: `Moved "${file.name}"`,
        description: `Placed in ${targetFolderPath}`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Move failed',
        description: err instanceof Error ? err.message : 'Could not move file.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveAll = async () => {
    for (const sug of suggestions) {
      await applyMove(sug.fileId, sug.suggestedFolderPath, sug.documentType);
    }
  };

  const handleReject = (fileId: string, fileName: string) => {
    setRejectedFileIds((prev) => new Set([...prev, fileId]));
    pushToast({
      type: 'info',
      title: 'Suggestion dismissed',
      description: `Kept "${fileName}" in its current folder.`,
    });
  };

  const handleUndo = async (entry: OrganizationHistoryEntry) => {
    if (entry.undone) return;
    const file = files.find((f) => f.id === entry.fileId);
    if (!file) {
      pushToast({ type: 'error', title: 'File no longer exists' });
      return;
    }
    setBusyId(entry.id);
    try {
      await updateFile({ ...file, folderId: entry.previousFolderId });
      const updatedEntry = { ...entry, undone: true };
      await storageAdapter.saveOrganizationHistory(updatedEntry);
      setHistory((prev) => prev.map((h) => (h.id === entry.id ? updatedEntry : h)));
      await logActivity('AutoPilot Undo', file.name, 'autopilot');
      pushToast({
        type: 'success',
        title: `Restored "${file.name}"`,
        description: 'Returned to its previous folder.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const resetRuleForm = () => {
    setEditingRuleId(null);
    setRuleName('');
    setRuleTargetPath('');
    setRuleDocType('');
    setRuleExtensions('');
    setRuleKeywords('');
    setRuleCategories(['Document']);
    setRulePriority(80);
    setShowRuleForm(false);
  };

  const startEditRule = (rule: OrganizationRule) => {
    setEditingRuleId(rule.id);
    setRuleName(rule.name);
    setRuleTargetPath(rule.targetFolderPath);
    setRuleDocType(rule.documentTypeLabel);
    setRuleExtensions(rule.extensions.join(', '));
    setRuleKeywords(rule.keywords.join(', '));
    setRuleCategories(rule.categories);
    setRulePriority(rule.priority);
    setShowRuleForm(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim() || !ruleTargetPath.trim()) return;
    const newRule: OrganizationRule = {
      id: editingRuleId || createId('rule'),
      name: ruleName.trim(),
      enabled: true,
      isDefault: editingRuleId
        ? rules.find((r) => r.id === editingRuleId)?.isDefault
        : false,
      documentTypeLabel: ruleDocType.trim() || ruleName.trim(),
      targetFolderPath: ruleTargetPath.trim().replace(/^\/+|\/+$/g, ''),
      extensions: ruleExtensions
        .split(',')
        .map((s) => s.trim().toLowerCase().replace(/^\./, ''))
        .filter(Boolean),
      keywords: ruleKeywords
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      categories: ruleCategories.length > 0 ? ruleCategories : ['Document'],
      priority: Number(rulePriority) || 80,
    };
    await storageAdapter.saveOrganizationRule(newRule);
    await loadRulesAndHistory();
    resetRuleForm();
    pushToast({
      type: 'success',
      title: editingRuleId ? 'Rule updated' : 'Custom rule created',
      description: `${newRule.name} → ${newRule.targetFolderPath}`,
    });
  };

  const handleToggleRule = async (rule: OrganizationRule) => {
    const updated = { ...rule, enabled: !rule.enabled };
    await storageAdapter.saveOrganizationRule(updated);
    setRules((prev) => prev.map((r) => (r.id === rule.id ? updated : r)));
  };

  const handleDeleteRule = async (rule: OrganizationRule) => {
    await storageAdapter.deleteOrganizationRule(rule.id);
    setRules((prev) => prev.filter((r) => r.id !== rule.id));
    pushToast({ type: 'info', title: `Deleted rule "${rule.name}"` });
  };

  const handleRestoreDefaults = async () => {
    for (const r of DEFAULT_ORGANIZATION_RULES) {
      await storageAdapter.saveOrganizationRule(r);
    }
    await loadRulesAndHistory();
    pushToast({ type: 'success', title: 'Default organization rules restored' });
  };

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <FolderKanban className="h-3.5 w-3.5" />
            AutoPilot Folders • Intelligent Organization
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Automated Folder Suggestions & Rules</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Analyses filenames, extensions, tags, and extracted text locally. Files are never moved without your explicit approval.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {suggestions.length > 0 && activeTab === 'suggestions' && (
            <button
              onClick={handleApproveAll}
              disabled={busyId !== null}
              className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <CheckCheck className="h-4 w-4" />
              Approve All ({suggestions.length})
            </button>
          )}
          <button
            onClick={() => {
              setActiveTab('rules');
              setShowRuleForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478FF]/40 bg-[#3478FF]/15 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#3478FF]/25"
          >
            <Plus className="h-4 w-4" />
            New Rule
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'suggestions' as const, label: `Suggested Organization (${suggestions.length})`, icon: Sparkles },
          { id: 'rules' as const, label: `Organization Rules (${rules.length})`, icon: SlidersHorizontal },
          { id: 'history' as const, label: `Move & Undo History (${history.length})`, icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'neon-btn-primary text-white'
                  : 'border border-white/10 bg-[#0D1528] text-[#8E9BB8] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Suggestions Tab */}
      {activeTab === 'suggestions' && (
        <div className="space-y-3">
          {rejectedFileIds.size > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0D1528] px-4 py-2 text-xs text-[#8E9BB8]">
              <span>{rejectedFileIds.size} suggestion(s) dismissed in this session.</span>
              <button
                onClick={() => setRejectedFileIds(new Set())}
                className="font-semibold text-[#00E5FF] hover:underline"
              >
                Show dismissed
              </button>
            </div>
          )}

          {suggestions.length === 0 ? (
            <div className="glass-card rounded-2xl p-10 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-[#00E5FF]/60" />
              <h3 className="mt-3 text-sm font-bold text-white">All Matched Files Are Organized</h3>
              <p className="mt-1 text-xs text-[#8E9BB8]">
                Upload new documents or create custom rules to generate new folder recommendations.
              </p>
            </div>
          ) : (
            suggestions.map((sug) => {
              const isOverriding = editingOverrideId === sug.id;
              const customPath = overrideTarget[sug.id] ?? sug.suggestedFolderPath;
              return (
                <div key={sug.id} className="glass-card rounded-2xl p-4">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">{sug.fileName}</span>
                        <span className="rounded-md bg-[#8B5CF6]/20 px-2 py-0.5 text-[10px] font-semibold text-[#DDD6FE]">
                          {sug.documentType}
                        </span>
                        <span className="rounded-md bg-[#10B981]/20 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
                          {sug.confidence}% confidence
                        </span>
                      </div>

                      {/* Preview of proposed change */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-lg border border-white/10 bg-[#070B18] px-2.5 py-1 text-[#8E9BB8]">
                          {sug.currentFolderPath}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#00E5FF]" />
                        {isOverriding ? (
                          <input
                            type="text"
                            value={customPath}
                            onChange={(e) =>
                              setOverrideTarget((prev) => ({ ...prev, [sug.id]: e.target.value }))
                            }
                            placeholder="Folder/Subfolder"
                            className="rounded-lg border border-[#00E5FF] bg-[#070B18] px-2.5 py-1 text-xs text-white focus:outline-none"
                          />
                        ) : (
                          <span className="rounded-lg border border-[#3478FF]/40 bg-[#3478FF]/15 px-2.5 py-1 font-semibold text-[#00E5FF]">
                            {customPath}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-[#8E9BB8]">{sug.reason}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setEditingOverrideId(isOverriding ? null : sug.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:bg-white/10"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {isOverriding ? 'Done' : 'Override'}
                      </button>
                      <button
                        onClick={() => handleReject(sug.fileId, sug.fileName)}
                        className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:bg-red-500/15 hover:text-red-300"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                      <button
                        onClick={() => applyMove(sug.fileId, customPath, sug.documentType)}
                        disabled={busyId === sug.fileId || !customPath.trim()}
                        className="neon-btn-primary inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve Move
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Rules Tab */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          {showRuleForm && (
            <form onSubmit={handleSaveRule} className="glass-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  {editingRuleId ? 'Edit Organization Rule' : 'Create Custom Organization Rule'}
                </h3>
                <button type="button" onClick={resetRuleForm} className="text-xs text-[#8E9BB8] hover:text-white">
                  Cancel
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-[#8E9BB8]">Rule Name *</label>
                  <input
                    required
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="e.g. Tax Documents"
                    className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#8E9BB8]">Target Folder Path *</label>
                  <input
                    required
                    value={ruleTargetPath}
                    onChange={(e) => setRuleTargetPath(e.target.value)}
                    placeholder="e.g. Finance/Taxes"
                    className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#8E9BB8]">Document Type Label</label>
                  <input
                    value={ruleDocType}
                    onChange={(e) => setRuleDocType(e.target.value)}
                    placeholder="e.g. Tax Return"
                    className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#8E9BB8]">Extensions (comma-separated)</label>
                  <input
                    value={ruleExtensions}
                    onChange={(e) => setRuleExtensions(e.target.value)}
                    placeholder="pdf, csv, xlsx"
                    className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#8E9BB8]">Keywords (comma-separated)</label>
                  <input
                    value={ruleKeywords}
                    onChange={(e) => setRuleKeywords(e.target.value)}
                    placeholder="w-2, 1099, tax return"
                    className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#8E9BB8]">Priority (1-100)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={rulePriority}
                    onChange={(e) => setRulePriority(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-[#8E9BB8]">File Categories</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_CATEGORIES.map((cat) => {
                    const selected = ruleCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setRuleCategories((prev) =>
                            prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                          )
                        }
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          selected
                            ? 'bg-[#3478FF] text-white'
                            : 'border border-white/10 bg-[#070B18] text-[#8E9BB8]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  className="neon-btn-primary rounded-xl px-4 py-2 text-xs font-semibold text-white"
                >
                  {editingRuleId ? 'Save Changes' : 'Create Rule'}
                </button>
              </div>
            </form>
          )}

          <div className="flex justify-end">
            <button
              onClick={handleRestoreDefaults}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#8E9BB8] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restore Default Rules
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {rules.map((rule) => (
              <div key={rule.id} className="glass-card rounded-2xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{rule.name}</span>
                      <span className="rounded bg-[#3478FF]/20 px-2 py-0.5 text-[10px] font-semibold text-[#00E5FF]">
                        → {rule.targetFolderPath}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#8E9BB8]">
                      Priority: {rule.priority} • Categories: {rule.categories.join(', ')}
                    </div>
                  </div>
                  <button
                    onClick={() => handleToggleRule(rule)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      rule.enabled
                        ? 'bg-[#10B981]/20 text-[#10B981]'
                        : 'bg-white/10 text-[#8E9BB8]'
                    }`}
                  >
                    {rule.enabled ? 'Enabled' : 'Paused'}
                  </button>
                </div>

                {rule.extensions.length > 0 && (
                  <div className="text-[11px] text-[#CBD5E1]">
                    <span className="text-[#8E9BB8]">Extensions:</span> {rule.extensions.join(', ')}
                  </div>
                )}
                {rule.keywords.length > 0 && (
                  <div className="text-[11px] text-[#CBD5E1]">
                    <span className="text-[#8E9BB8]">Keywords:</span> {rule.keywords.join(', ')}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    onClick={() => startEditRule(rule)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:bg-white/10"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                  <button
                    onClick={() => handleDeleteRule(rule)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <div className="space-y-2.5">
          {history.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-[#8E9BB8]">
              No AutoPilot moves have been approved yet.
            </div>
          ) : (
            history.map((entry) => (
              <div
                key={entry.id}
                className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
              >
                <div>
                  <div className="text-xs font-bold text-white">{entry.fileName}</div>
                  <div className="mt-0.5 text-[11px] text-[#8E9BB8]">
                    Moved to <span className="text-[#00E5FF]">{entry.suggestedFolderPath}</span> •{' '}
                    {new Date(entry.timestamp).toLocaleString()}
                  </div>
                </div>
                {entry.undone ? (
                  <span className="rounded-lg bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#8E9BB8]">
                    Undone
                  </span>
                ) : (
                  <button
                    onClick={() => handleUndo(entry)}
                    disabled={busyId === entry.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Undo Move
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
