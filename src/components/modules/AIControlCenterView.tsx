import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  FlaskConical,
  KeyRound,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unplug,
  Zap,
} from 'lucide-react';
import { useFileverse } from '../../context/FileverseContext';
import {
  disconnectProvider,
  fetchProviderModels,
  getProviderKey,
  hasProviderKey,
  loadAIState,
  runAIRequest,
  setProviderKey,
  testProviderConnection,
  updateAIState,
} from '../../services/ai/aiProviderService';
import { clearAIUsage, listAIUsage } from '../../services/ai/aiUsageService';
import {
  AIGenerateResult,
  AIModelInfo,
  AIProviderId,
  AIProviderRuntimeState,
  AIUsageRecord,
  ProviderConnectionTestResult,
} from '../../services/ai/types';

type CenterTab = 'overview' | 'explorer' | 'playground' | 'compare';

const PROVIDERS_META: Array<{
  id: AIProviderId;
  name: string;
  badge: string;
  tierNote: string;
  accent: string;
}> = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    badge: 'PRIMARY',
    tierNote: 'Free-tier Flash models + Paid Pro',
    accent: '#00E5FF',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    badge: 'MULTI-MODEL',
    tierNote: 'Zero-cost free models + Paid catalogue',
    accent: '#10B981',
  },
  {
    id: 'claude',
    name: 'Anthropic Claude',
    badge: 'PAID API',
    tierNote: 'Paid API credits required (no free tier)',
    accent: '#D6B66A',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    badge: 'PAID API',
    tierNote: 'Paid API billing applies',
    accent: '#8B5CF6',
  },
  {
    id: 'custom',
    name: 'Custom Endpoint',
    badge: 'OPENAI-COMPAT',
    tierNote: 'Local Ollama / vLLM / Proxy URL',
    accent: '#3478FF',
  },
];

export const AIControlCenterView: React.FC = () => {
  const { pushToast } = useFileverse();

  const [tab, setTab] = useState<CenterTab>('overview');
  const [aiState, setAiState] = useState<AIProviderRuntimeState | null>(null);
  const [usageLogs, setUsageLogs] = useState<AIUsageRecord[]>([]);
  const [modelsByProvider, setModelsByProvider] = useState<Partial<Record<AIProviderId, AIModelInfo[]>>>({});
  const [testResults, setTestResults] = useState<Partial<Record<AIProviderId, ProviderConnectionTestResult>>>({});
  const [testingProvider, setTestingProvider] = useState<AIProviderId | null>(null);
  const [configuringProvider, setConfiguringProvider] = useState<AIProviderId | null>(null);
  const [keyDraft, setKeyDraft] = useState('');

  // Custom provider drafts
  const [customName, setCustomName] = useState('Custom Endpoint');
  const [customUrl, setCustomUrl] = useState('');
  const [customModelId, setCustomModelId] = useState('');
  const [customPricingNote, setCustomPricingNote] = useState('');

  // Model Explorer state
  const [modelSearch, setModelSearch] = useState('');
  const [filterProvider, setFilterProvider] = useState<AIProviderId | 'all'>('all');
  const [filterTier, setFilterTier] = useState<'all' | 'free' | 'paid'>('all');
  const [filterCap, setFilterCap] = useState<'all' | 'vision' | 'reasoning' | 'coding' | 'fast'>('all');
  const [loadingModels, setLoadingModels] = useState(false);

  // Playground state
  const [pgProvider, setPgProvider] = useState<AIProviderId>('gemini');
  const [pgModel, setPgModel] = useState('');
  const [pgPrompt, setPgPrompt] = useState('');
  const [pgTemp, setPgTemp] = useState(0.3);
  const [pgMaxTokens, setPgMaxTokens] = useState(1024);
  const [pgStreaming, setPgStreaming] = useState(true);
  const [pgOutput, setPgOutput] = useState('');
  const [pgResultMeta, setPgResultMeta] = useState<AIGenerateResult | null>(null);
  const [pgError, setPgError] = useState('');
  const [pgRunning, setPgRunning] = useState(false);
  const [copiedPg, setCopiedPg] = useState(false);

  // Comparison state
  const [cmpPrompt, setCmpPrompt] = useState('');
  const [cmpProviders, setCmpProviders] = useState<AIProviderId[]>(['gemini', 'openrouter']);
  const [cmpRunning, setCmpRunning] = useState(false);
  const [cmpResults, setCmpResults] = useState<
    Array<{ provider: AIProviderId; ok: boolean; result?: AIGenerateResult; error?: string }>
  >([]);

  const refreshAll = useCallback(async () => {
    const state = await loadAIState();
    setAiState(state);
    setPgProvider(state.activeProvider);
    setPgModel(state.selectedModels[state.activeProvider] || '');
    setCustomName(state.customConfig.name || 'Custom Endpoint');
    setCustomUrl(state.customConfig.baseUrl || '');
    setCustomModelId(state.customConfig.modelId || '');
    setCustomPricingNote(state.customConfig.pricingNote || '');

    const logs = await listAIUsage();
    setUsageLogs(logs);

    // Load baseline Gemini + OpenRouter free catalogue safely
    const [gemModels, orModels] = await Promise.all([
      fetchProviderModels('gemini').catch(() => []),
      fetchProviderModels('openrouter').catch(() => []),
    ]);
    setModelsByProvider((prev) => ({ ...prev, gemini: gemModels, openrouter: orModels }));
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const allModels = useMemo(
    () => (Object.values(modelsByProvider).flat() as AIModelInfo[]).filter(Boolean),
    [modelsByProvider]
  );

  const freeModelsCount = useMemo(
    () => allModels.filter((m) => m.tier === 'free').length,
    [allModels]
  );

  const connectedCount = useMemo(
    () =>
      PROVIDERS_META.filter((p) =>
        p.id === 'custom' ? Boolean(aiState?.customConfig.baseUrl.trim()) : hasProviderKey(p.id)
      ).length,
    [aiState, testResults]
  );

  const usageStats = useMemo(() => {
    const totalRequests = usageLogs.length;
    const totalTokens = usageLogs.reduce((sum, u) => sum + (u.totalTokens || 0), 0);
    const knownCosts = usageLogs.filter((u) => u.estimatedCostUsd !== undefined);
    const totalCost =
      knownCosts.length > 0
        ? knownCosts.reduce((sum, u) => sum + (u.estimatedCostUsd || 0), 0)
        : null;
    return { totalRequests, totalTokens, totalCost };
  }, [usageLogs]);

  const handleOpenConfigure = (id: AIProviderId) => {
    setConfiguringProvider(configuringProvider === id ? null : id);
    setKeyDraft(getProviderKey(id));
  };

  const handleSaveProviderConfig = async (id: AIProviderId) => {
    await setProviderKey(id, keyDraft);
    if (id === 'custom') {
      const next = await updateAIState({
        customConfig: {
          name: customName.trim() || 'Custom Endpoint',
          baseUrl: customUrl.trim(),
          modelId: customModelId.trim(),
          pricingNote: customPricingNote.trim(),
        },
        selectedModels: {
          ...aiState!.selectedModels,
          custom: customModelId.trim(),
        },
      });
      setAiState(next);
    }
    setConfiguringProvider(null);
    setKeyDraft('');
    pushToast({ type: 'success', title: `Saved ${id.toUpperCase()} configuration` });
  };

  const handleTestConnection = async (id: AIProviderId) => {
    setTestingProvider(id);
    try {
      const res = await testProviderConnection(id);
      setTestResults((prev) => ({ ...prev, [id]: res }));
      if (res.ok) {
        const models = await fetchProviderModels(id, true).catch(() => []);
        setModelsByProvider((prev) => ({ ...prev, [id]: models }));
        pushToast({ type: 'success', title: `${id.toUpperCase()} connected`, description: res.message });
      } else {
        pushToast({ type: 'error', title: `${id.toUpperCase()} test failed`, description: res.message });
      }
    } finally {
      setTestingProvider(null);
    }
  };

  const handleDisconnect = async (id: AIProviderId) => {
    await disconnectProvider(id);
    setTestResults((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    pushToast({ type: 'info', title: `Cleared key for ${id.toUpperCase()}` });
  };

  const handleSelectActiveModel = async (provider: AIProviderId, model: AIModelInfo) => {
    if (model.tier === 'paid' && !aiState?.allowPaidModels) {
      pushToast({
        type: 'warning',
        title: 'Paid model blocked by safety guard',
        description: 'Enable "Allow Paid Models" in AI Overview before selecting a paid model.',
      });
      return;
    }
    const next = await updateAIState({
      activeProvider: provider,
      selectedModels: { ...aiState!.selectedModels, [provider]: model.id },
    });
    setAiState(next);
    setPgProvider(provider);
    setPgModel(model.id);
    pushToast({
      type: 'success',
      title: `Active model set to ${model.name}`,
      description: `${model.providerLabel} • ${model.pricingLabel}`,
    });
  };

  const handleRefreshCatalogues = async () => {
    setLoadingModels(true);
    try {
      const entries = await Promise.all(
        PROVIDERS_META.map(async (p) => {
          const list = await fetchProviderModels(p.id, true).catch(() => []);
          return [p.id, list] as const;
        })
      );
      const next: Partial<Record<AIProviderId, AIModelInfo[]>> = {};
      for (const [id, list] of entries) next[id] = list;
      setModelsByProvider(next);
      pushToast({ type: 'success', title: 'Refreshed live model catalogues' });
    } finally {
      setLoadingModels(false);
    }
  };

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return allModels.filter((m) => {
      if (filterProvider !== 'all' && m.provider !== filterProvider) return false;
      if (filterTier !== 'all' && m.tier !== filterTier) return false;
      if (filterCap !== 'all' && !m.capabilities[filterCap]) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allModels, filterCap, filterProvider, filterTier, modelSearch]);

  const handleRunPlayground = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pgPrompt.trim() || pgRunning) return;
    setPgRunning(true);
    setPgOutput('');
    setPgError('');
    setPgResultMeta(null);

    try {
      const res = await runAIRequest(pgPrompt.trim(), {
        provider: pgProvider,
        model: pgModel || aiState?.selectedModels[pgProvider],
        temperature: pgTemp,
        maxTokens: pgMaxTokens,
        feature: 'playground',
        onChunk: pgStreaming
          ? (delta) => setPgOutput((prev) => prev + delta)
          : undefined,
      });
      setPgOutput(res.text);
      setPgResultMeta(res);
      setUsageLogs(await listAIUsage());
    } catch (err) {
      setPgError(err instanceof Error ? err.message : 'Playground request failed.');
      setUsageLogs(await listAIUsage());
    } finally {
      setPgRunning(false);
    }
  };

  const handleRunComparison = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmpPrompt.trim() || cmpProviders.length === 0 || cmpRunning) return;
    setCmpRunning(true);
    setCmpResults([]);

    try {
      const results = await Promise.all(
        cmpProviders.map(async (prov) => {
          try {
            const res = await runAIRequest(cmpPrompt.trim(), {
              provider: prov,
              model: aiState?.selectedModels[prov],
              feature: 'provider-comparison',
            });
            return { provider: prov, ok: true, result: res };
          } catch (err) {
            return {
              provider: prov,
              ok: false,
              error: err instanceof Error ? err.message : 'Failed',
            };
          }
        })
      );
      setCmpResults(results);
      setUsageLogs(await listAIUsage());
    } finally {
      setCmpRunning(false);
    }
  };

  if (!aiState) return null;

  return (
    <div className="page-transition space-y-5">
      {/* Header */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3478FF]/35 bg-[#3478FF]/15 px-3 py-1 text-[11px] font-semibold text-[#00E5FF]">
            <Cpu className="h-3.5 w-3.5" />
            AI Control Center • Multi-Provider Hub
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-white">Unified AI Providers, Models &amp; Playground</h2>
          <p className="mt-0.5 text-xs text-[#8E9BB8]">
            Google Gemini primary integration, OpenRouter free-model discovery, Claude, OpenAI, and custom OpenAI-compatible endpoints.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
              aiState.externalConsentGranted
                ? 'border border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]'
                : 'border border-amber-500/35 bg-amber-500/10 text-amber-300'
            }`}
          >
            {aiState.externalConsentGranted ? 'External AI Consent: Granted' : 'Local-Only (External AI Off)'}
          </span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview' as const, label: 'AI Overview & Providers', icon: Activity },
          { id: 'explorer' as const, label: `Model Explorer (${allModels.length})`, icon: Layers },
          { id: 'playground' as const, label: 'AI Playground', icon: FlaskConical },
          { id: 'compare' as const, label: 'Provider Comparison', icon: Sparkles },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? 'neon-btn-primary text-white'
                  : 'border border-white/10 bg-[#0D1528] text-[#8E9BB8] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & PROVIDERS */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* KPI Row */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Connected Providers</div>
              <div className="mt-1 text-xl font-extrabold text-white">{connectedCount} / 5</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Active Provider</div>
              <div className="mt-1 text-sm font-bold text-[#00E5FF] uppercase">{aiState.activeProvider}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Active Model</div>
              <div className="mt-1 truncate text-xs font-bold text-white">
                {aiState.selectedModels[aiState.activeProvider] || 'Not selected'}
              </div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Free Models Found</div>
              <div className="mt-1 text-xl font-extrabold text-[#10B981]">{freeModelsCount}</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Requests / Tokens</div>
              <div className="mt-1 text-sm font-bold text-white">
                {usageStats.totalRequests} req • {usageStats.totalTokens.toLocaleString()} tok
              </div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-[11px] text-[#8E9BB8]">Est. API Spend</div>
              <div className="mt-1 text-sm font-bold text-[#D6B66A]">
                {usageStats.totalCost !== null ? `$${usageStats.totalCost.toFixed(4)}` : 'N/A'}
              </div>
            </div>
          </div>

          {/* Security & Consent Controls */}
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>Privacy &amp; Key Security:</strong> API keys remain in browser memory by default and are cleared on refresh unless you explicitly opt in to local IndexedDB persistence. Browser storage is never as secure as a backend proxy. External AI requests only run when you grant consent below.
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#070B18]/80 p-3 text-xs">
                <div>
                  <div className="font-semibold text-white">External AI Consent</div>
                  <div className="text-[10px] text-[#8E9BB8]">Allow sending prompts/excerpts</div>
                </div>
                <button
                  type="button"
                  onClick={async () =>
                    setAiState(await updateAIState({ externalConsentGranted: !aiState.externalConsentGranted }))
                  }
                  className={`rounded-lg px-3 py-1 font-semibold ${
                    aiState.externalConsentGranted
                      ? 'bg-[#10B981]/20 text-[#10B981]'
                      : 'bg-white/10 text-[#8E9BB8]'
                  }`}
                >
                  {aiState.externalConsentGranted ? 'Granted' : 'Off'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#070B18]/80 p-3 text-xs">
                <div>
                  <div className="font-semibold text-white">Allow Paid Models</div>
                  <div className="text-[10px] text-[#8E9BB8]">Prevent silent paid-tier calls</div>
                </div>
                <button
                  type="button"
                  onClick={async () =>
                    setAiState(await updateAIState({ allowPaidModels: !aiState.allowPaidModels }))
                  }
                  className={`rounded-lg px-3 py-1 font-semibold ${
                    aiState.allowPaidModels
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-white/10 text-[#8E9BB8]'
                  }`}
                >
                  {aiState.allowPaidModels ? 'Allowed' : 'Blocked'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#070B18]/80 p-3 text-xs">
                <div>
                  <div className="font-semibold text-white">Persist Keys (Opt-In)</div>
                  <div className="text-[10px] text-[#8E9BB8]">Memory-only when disabled</div>
                </div>
                <button
                  type="button"
                  onClick={async () =>
                    setAiState(await updateAIState({ persistKeysLocally: !aiState.persistKeysLocally }))
                  }
                  className={`rounded-lg px-3 py-1 font-semibold ${
                    aiState.persistKeysLocally
                      ? 'bg-[#3478FF]/25 text-[#00E5FF]'
                      : 'bg-white/10 text-[#8E9BB8]'
                  }`}
                >
                  {aiState.persistKeysLocally ? 'IndexedDB' : 'Memory Only'}
                </button>
              </div>
            </div>
          </div>

          {/* Provider Cards */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {PROVIDERS_META.map((p) => {
              const configured =
                p.id === 'custom' ? Boolean(aiState.customConfig.baseUrl.trim()) : hasProviderKey(p.id);
              const test = testResults[p.id];
              const isActive = aiState.activeProvider === p.id;
              const modelCount = modelsByProvider[p.id]?.length;

              return (
                <div
                  key={p.id}
                  className={`glass-card rounded-2xl p-4 space-y-3 ${
                    isActive ? 'neon-border-active' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Bot className="h-4 w-4" style={{ color: p.accent }} />
                        <span className="text-sm font-bold text-white">{p.name}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#8E9BB8]">{p.tierNote}</div>
                    </div>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[9px] font-bold text-[#00E5FF]">
                      {p.badge}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#070B18]/75 p-2.5 text-[11px] space-y-1">
                    <div className="flex justify-between">
                      <span className="text-[#8E9BB8]">Status</span>
                      <span className={configured ? 'font-semibold text-[#10B981]' : 'text-[#8E9BB8]'}>
                        {test ? (test.ok ? 'Verified' : 'Error') : configured ? 'Key Loaded' : 'Not Connected'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#8E9BB8]">Selected Model</span>
                      <span className="truncate font-mono text-white">
                        {aiState.selectedModels[p.id] || 'None'}
                      </span>
                    </div>
                    {modelCount !== undefined && (
                      <div className="flex justify-between">
                        <span className="text-[#8E9BB8]">Catalogued Models</span>
                        <span className="text-[#00E5FF]">{modelCount}</span>
                      </div>
                    )}
                  </div>

                  {test && (
                    <div
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] ${
                        test.ok ? 'bg-[#10B981]/15 text-[#10B981]' : 'bg-red-500/15 text-red-300'
                      }`}
                    >
                      {test.message} ({test.latencyMs}ms)
                    </div>
                  )}

                  {configuringProvider === p.id && (
                    <div className="space-y-2 rounded-xl border border-[#3478FF]/30 bg-[#070B18] p-3">
                      {p.id === 'custom' && (
                        <>
                          <input
                            type="text"
                            value={customName}
                            onChange={(e) => setCustomName(e.target.value)}
                            placeholder="Provider Name"
                            className="w-full rounded-lg border border-white/15 bg-[#0D1528] px-2.5 py-1.5 text-xs text-white"
                          />
                          <input
                            type="url"
                            value={customUrl}
                            onChange={(e) => setCustomUrl(e.target.value)}
                            placeholder="https://api.example.com/v1"
                            className="w-full rounded-lg border border-white/15 bg-[#0D1528] px-2.5 py-1.5 text-xs text-white"
                          />
                          <input
                            type="text"
                            value={customModelId}
                            onChange={(e) => setCustomModelId(e.target.value)}
                            placeholder="Model ID (e.g. llama-3.3-70b)"
                            className="w-full rounded-lg border border-white/15 bg-[#0D1528] px-2.5 py-1.5 text-xs text-white"
                          />
                        </>
                      )}
                      <input
                        type="password"
                        value={keyDraft}
                        onChange={(e) => setKeyDraft(e.target.value)}
                        placeholder={`Paste ${p.name} API key...`}
                        className="w-full rounded-lg border border-white/15 bg-[#0D1528] px-2.5 py-1.5 text-xs text-white"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveProviderConfig(p.id)}
                          className="neon-btn-primary rounded-lg px-3 py-1 text-[11px] font-semibold text-white"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleOpenConfigure(p.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/10"
                    >
                      <KeyRound className="h-3 w-3" />
                      {configured ? 'Configure' : 'Connect'}
                    </button>
                    <button
                      type="button"
                      disabled={testingProvider === p.id}
                      onClick={() => handleTestConnection(p.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#3478FF]/35 bg-[#3478FF]/15 px-2.5 py-1 text-[11px] font-semibold text-[#00E5FF] hover:bg-[#3478FF]/25 disabled:opacity-50"
                    >
                      {testingProvider === p.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Zap className="h-3 w-3" />
                      )}
                      Test
                    </button>
                    {!isActive && (
                      <button
                        type="button"
                        onClick={async () =>
                          setAiState(await updateAIState({ activeProvider: p.id }))
                        }
                        className="rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:bg-white/10"
                      >
                        Set Active
                      </button>
                    )}
                    {configured && (
                      <button
                        type="button"
                        onClick={() => handleDisconnect(p.id)}
                        className="ml-auto rounded-lg bg-white/5 p-1.5 text-red-300 hover:bg-red-500/20"
                        title="Disconnect & clear key"
                      >
                        <Unplug className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recent AI Activity */}
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                Recent AI Activity ({usageLogs.length})
              </h3>
              {usageLogs.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await clearAIUsage();
                    setUsageLogs([]);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#8E9BB8] hover:text-white"
                >
                  <Trash2 className="h-3 w-3" /> Clear Logs
                </button>
              )}
            </div>
            {usageLogs.length === 0 ? (
              <p className="text-xs text-[#8E9BB8]">No AI requests recorded yet.</p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {usageLogs.slice(0, 12).map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#070B18]/75 px-3 py-2 text-[11px]"
                  >
                    <div className="flex items-center gap-2">
                      {u.success ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                      )}
                      <span className="font-semibold text-white uppercase">{u.provider}</span>
                      <span className="font-mono text-[#00E5FF]">{u.model}</span>
                      <span className="text-[#8E9BB8]">• {u.feature}</span>
                    </div>
                    <div className="text-[#8E9BB8]">
                      {u.responseTimeMs > 0 ? `${u.responseTimeMs}ms` : ''}
                      {u.totalTokens ? ` • ${u.totalTokens} tok` : ''}
                      {u.errorMessage ? ` • ${u.errorMessage.slice(0, 60)}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MODEL EXPLORER */}
      {tab === 'explorer' && (
        <div className="space-y-4">
          <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#8E9BB8]" />
                <input
                  type="text"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Search models..."
                  className="rounded-xl border border-white/15 bg-[#070B18] py-1.5 pl-8 pr-3 text-xs text-white"
                />
              </div>

              <select
                value={filterProvider}
                onChange={(e) => setFilterProvider(e.target.value as AIProviderId | 'all')}
                className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="all">All Providers</option>
                {PROVIDERS_META.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                value={filterTier}
                onChange={(e) => setFilterTier(e.target.value as 'all' | 'free' | 'paid')}
                className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="all">Free &amp; Paid</option>
                <option value="free">Free Tier Only</option>
                <option value="paid">Paid Only</option>
              </select>

              <select
                value={filterCap}
                onChange={(e) =>
                  setFilterCap(e.target.value as 'all' | 'vision' | 'reasoning' | 'coding' | 'fast')
                }
                className="rounded-xl border border-white/15 bg-[#070B18] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="all">All Capabilities</option>
                <option value="vision">Vision / Image</option>
                <option value="reasoning">Reasoning</option>
                <option value="coding">Coding</option>
                <option value="fast">Fast / Flash</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleRefreshCatalogues}
              disabled={loadingModels}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478FF]/40 bg-[#3478FF]/15 px-3 py-1.5 text-xs font-semibold text-[#00E5FF]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingModels ? 'animate-spin' : ''}`} />
              Refresh Catalogues
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredModels.slice(0, 60).map((m) => {
              const isSelected =
                aiState.activeProvider === m.provider && aiState.selectedModels[m.provider] === m.id;
              return (
                <div
                  key={`${m.provider}:${m.id}`}
                  className={`glass-card flex flex-col justify-between rounded-2xl p-4 space-y-2.5 ${
                    isSelected ? 'neon-border-active' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-white">{m.name}</span>
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                          m.tier === 'free'
                            ? 'bg-[#10B981]/20 text-[#10B981]'
                            : m.tier === 'paid'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-white/10 text-[#CBD5E1]'
                        }`}
                      >
                        {m.tier}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-[#00E5FF]">{m.id}</div>
                    <div className="mt-1 text-[11px] text-[#8E9BB8]">
                      {m.providerLabel}
                      {m.contextLength ? ` • ${(m.contextLength / 1000).toFixed(0)}k ctx` : ''}
                    </div>
                    <div className="mt-1 text-[11px] text-[#CBD5E1]">{m.pricingLabel}</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectActiveModel(m.provider, m)}
                    className={`w-full rounded-xl py-1.5 text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-[#10B981]/20 text-[#10B981]'
                        : 'neon-btn-primary text-white'
                    }`}
                  >
                    {isSelected ? 'Active Model' : 'Use Model'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: AI PLAYGROUND */}
      {tab === 'playground' && (
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <form onSubmit={handleRunPlayground} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-[#8E9BB8]">Provider</label>
                <select
                  value={pgProvider}
                  onChange={(e) => {
                    const p = e.target.value as AIProviderId;
                    setPgProvider(p);
                    setPgModel(aiState.selectedModels[p] || '');
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                >
                  {PROVIDERS_META.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#8E9BB8]">Model ID</label>
                <input
                  type="text"
                  value={pgModel}
                  onChange={(e) => setPgModel(e.target.value)}
                  placeholder="Model ID"
                  className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#8E9BB8]">Temperature ({pgTemp})</label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.1}
                  value={pgTemp}
                  onChange={(e) => setPgTemp(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#8E9BB8]">Max Output Tokens</label>
                <input
                  type="number"
                  min={64}
                  max={8192}
                  value={pgMaxTokens}
                  onChange={(e) => setPgMaxTokens(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-[#070B18] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <textarea
              rows={4}
              value={pgPrompt}
              onChange={(e) => setPgPrompt(e.target.value)}
              placeholder="Enter a prompt to test the selected provider and model..."
              className="w-full rounded-xl border border-white/15 bg-[#070B18] p-3 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={pgStreaming}
                  onChange={(e) => setPgStreaming(e.target.checked)}
                />
                Stream response (when supported)
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPgOutput('');
                    setPgError('');
                    setPgResultMeta(null);
                  }}
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-[#8E9BB8] hover:text-white"
                >
                  Clear
                </button>
                <button
                  type="submit"
                  disabled={pgRunning || !pgPrompt.trim()}
                  className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {pgRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  {pgRunning ? 'Generating...' : 'Run Prompt'}
                </button>
              </div>
            </div>
          </form>

          {pgError && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200">
              {pgError}
            </div>
          )}

          {(pgOutput || pgResultMeta) && (
            <div className="rounded-xl border border-[#3478FF]/30 bg-[#070B18]/85 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E9BB8]">
                <span>
                  {pgResultMeta
                    ? `${pgResultMeta.provider.toUpperCase()} • ${pgResultMeta.model} • ${pgResultMeta.responseTimeMs}ms${
                        pgResultMeta.usage?.totalTokens ? ` • ${pgResultMeta.usage.totalTokens} tokens` : ''
                      }`
                    : 'Streaming...'}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(pgOutput);
                    setCopiedPg(true);
                    setTimeout(() => setCopiedPg(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline"
                >
                  {copiedPg ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedPg ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="whitespace-pre-wrap text-xs leading-relaxed text-[#E2E8F0]">{pgOutput}</div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PROVIDER COMPARISON */}
      {tab === 'compare' && (
        <div className="space-y-4">
          <form onSubmit={handleRunComparison} className="glass-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#8E9BB8]">Compare Providers:</span>
              {PROVIDERS_META.map((p) => {
                const selected = cmpProviders.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setCmpProviders((prev) =>
                        prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                      )
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      selected
                        ? 'bg-[#3478FF] text-white'
                        : 'border border-white/10 bg-[#070B18] text-[#8E9BB8]'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={3}
              value={cmpPrompt}
              onChange={(e) => setCmpPrompt(e.target.value)}
              placeholder="Enter a prompt to compare responses side-by-side..."
              className="w-full rounded-xl border border-white/15 bg-[#070B18] p-3 text-xs text-white"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={cmpRunning || !cmpPrompt.trim() || cmpProviders.length === 0}
                className="neon-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {cmpRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Compare Side-by-Side
              </button>
            </div>
          </form>

          {cmpResults.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {cmpResults.map((item) => (
                <div key={item.provider} className="glass-card rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#00E5FF] uppercase">{item.provider}</span>
                    {item.ok && item.result ? (
                      <span className="text-[11px] text-[#8E9BB8]">
                        {item.result.responseTimeMs}ms • {item.result.text.length} chars
                        {item.result.usage?.totalTokens ? ` • ${item.result.usage.totalTokens} tok` : ''}
                      </span>
                    ) : (
                      <span className="text-[11px] text-red-400">Failed</span>
                    )}
                  </div>
                  {item.ok && item.result ? (
                    <div className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-[#070B18] p-3 text-xs text-[#E2E8F0]">
                      {item.result.text}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                      {item.error}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
