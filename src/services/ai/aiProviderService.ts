import { openDB } from 'idb';
import { recordAIUsage } from './aiUsageService';
import { claudeProvider } from './providers/claudeProvider';
import { customProvider } from './providers/customProvider';
import { GEMINI_DEFAULT_MODEL, geminiProvider } from './providers/geminiProvider';
import { openAIProvider } from './providers/openAIProvider';
import { openRouterProvider } from './providers/openRouterProvider';
import {
  AIGenerateOptions,
  AIGenerateResult,
  AIModelInfo,
  AIProviderAdapter,
  AIProviderId,
  AIProviderRuntimeState,
  ProviderConnectionTestResult,
} from './types';

const STATE_KEY = 'ai_control_center_state_v1';
const OPT_IN_KEYS_KEY = 'ai_control_center_keys_optin_v1';

const ADAPTERS: Record<AIProviderId, AIProviderAdapter> = {
  gemini: geminiProvider,
  claude: claudeProvider,
  openrouter: openRouterProvider,
  openai: openAIProvider,
  custom: customProvider,
};

// API keys live in memory by default (never hardcoded, never logged)
const inMemoryKeys: Partial<Record<AIProviderId, string>> = {};
const modelCatalogueCache: Partial<Record<AIProviderId, { models: AIModelInfo[]; fetchedAt: number }>> = {};

const DEFAULT_STATE: AIProviderRuntimeState = {
  activeProvider: 'gemini',
  selectedModels: {
    gemini: GEMINI_DEFAULT_MODEL,
    openrouter: 'openrouter/free',
    claude: 'claude-3-5-haiku-latest',
    openai: 'gpt-4o-mini',
    custom: '',
  },
  externalConsentGranted: false,
  persistKeysLocally: false,
  allowPaidModels: false,
  customConfig: {
    name: 'Custom Endpoint',
    baseUrl: '',
    modelId: '',
    displayName: '',
    pricingNote: '',
  },
};

let runtimeState: AIProviderRuntimeState = { ...DEFAULT_STATE };
let stateLoaded = false;

export function getProviderAdapter(id: AIProviderId): AIProviderAdapter {
  return ADAPTERS[id];
}

export async function loadAIState(): Promise<AIProviderRuntimeState> {
  if (stateLoaded) return runtimeState;
  try {
    const db = await openDB('fileverse-local-db');
    const saved = (await db.get('settings', STATE_KEY)) as Partial<AIProviderRuntimeState> | undefined;
    if (saved) {
      runtimeState = {
        ...DEFAULT_STATE,
        ...saved,
        selectedModels: { ...DEFAULT_STATE.selectedModels, ...(saved.selectedModels || {}) },
        customConfig: { ...DEFAULT_STATE.customConfig, ...(saved.customConfig || {}) },
      };
    }
    if (runtimeState.persistKeysLocally) {
      const savedKeys = (await db.get('settings', OPT_IN_KEYS_KEY)) as
        | Partial<Record<AIProviderId, string>>
        | undefined;
      if (savedKeys) {
        Object.assign(inMemoryKeys, savedKeys);
      }
    }
  } catch {
    // Non-fatal in non-browser contexts
  }
  stateLoaded = true;
  return runtimeState;
}

export async function updateAIState(
  partial: Partial<AIProviderRuntimeState>
): Promise<AIProviderRuntimeState> {
  await loadAIState();
  runtimeState = {
    ...runtimeState,
    ...partial,
    selectedModels: {
      ...runtimeState.selectedModels,
      ...(partial.selectedModels || {}),
    },
    customConfig: {
      ...runtimeState.customConfig,
      ...(partial.customConfig || {}),
    },
  };

  try {
    const db = await openDB('fileverse-local-db');
    await db.put('settings', runtimeState, STATE_KEY);
    if (!runtimeState.persistKeysLocally) {
      await db.delete('settings', OPT_IN_KEYS_KEY);
    } else {
      await db.put('settings', { ...inMemoryKeys }, OPT_IN_KEYS_KEY);
    }
  } catch {
    // ignore
  }
  return runtimeState;
}

export function getProviderKey(provider: AIProviderId): string {
  return inMemoryKeys[provider] || '';
}

export function hasProviderKey(provider: AIProviderId): boolean {
  return Boolean(inMemoryKeys[provider]?.trim());
}

export async function setProviderKey(provider: AIProviderId, key: string): Promise<void> {
  const clean = key.trim();
  if (clean) {
    inMemoryKeys[provider] = clean;
  } else {
    delete inMemoryKeys[provider];
  }
  if (runtimeState.persistKeysLocally) {
    try {
      const db = await openDB('fileverse-local-db');
      await db.put('settings', { ...inMemoryKeys }, OPT_IN_KEYS_KEY);
    } catch {
      // ignore
    }
  }
}

export async function disconnectProvider(provider: AIProviderId): Promise<void> {
  delete inMemoryKeys[provider];
  delete modelCatalogueCache[provider];
  if (runtimeState.persistKeysLocally) {
    try {
      const db = await openDB('fileverse-local-db');
      await db.put('settings', { ...inMemoryKeys }, OPT_IN_KEYS_KEY);
    } catch {
      // ignore
    }
  }
}

export async function testProviderConnection(
  provider: AIProviderId
): Promise<ProviderConnectionTestResult> {
  await loadAIState();
  const adapter = ADAPTERS[provider];
  const key = getProviderKey(provider);
  return adapter.testConnection(key, runtimeState.customConfig);
}

export async function fetchProviderModels(
  provider: AIProviderId,
  forceRefresh = false
): Promise<AIModelInfo[]> {
  await loadAIState();
  const cached = modelCatalogueCache[provider];
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < 5 * 60_000) {
    return cached.models;
  }
  const adapter = ADAPTERS[provider];
  const models = await adapter.listModels(getProviderKey(provider), runtimeState.customConfig);
  modelCatalogueCache[provider] = { models, fetchedAt: Date.now() };
  return models;
}

export function getCachedModels(provider?: AIProviderId): AIModelInfo[] {
  if (provider) return modelCatalogueCache[provider]?.models || [];
  return (Object.keys(ADAPTERS) as AIProviderId[]).flatMap(
    (p) => modelCatalogueCache[p]?.models || []
  );
}

export function isActiveAIConfiguredAndConsented(): boolean {
  if (!runtimeState.externalConsentGranted) return false;
  const p = runtimeState.activeProvider;
  if (p === 'custom') return Boolean(runtimeState.customConfig.baseUrl.trim());
  return hasProviderKey(p);
}

function estimateCostUsd(modelInfo: AIModelInfo | undefined, usage?: AIGenerateResult['usage']): number | undefined {
  if (!modelInfo || !usage) return undefined;
  if (modelInfo.tier === 'free') return 0;
  if (modelInfo.inputPricePer1M === undefined || modelInfo.outputPricePer1M === undefined) return undefined;
  const inCost = ((usage.promptTokens || 0) / 1_000_000) * modelInfo.inputPricePer1M;
  const outCost = ((usage.completionTokens || 0) / 1_000_000) * modelInfo.outputPricePer1M;
  return Number((inCost + outCost).toFixed(6));
}

export async function runAIRequest(
  prompt: string,
  options?: AIGenerateOptions & { provider?: AIProviderId; onChunk?: (delta: string) => void }
): Promise<AIGenerateResult> {
  await loadAIState();
  if (!runtimeState.externalConsentGranted) {
    throw new Error(
      'External AI processing is disabled. Grant explicit consent in AI Control Center before sending data externally.'
    );
  }

  const provider = options?.provider || runtimeState.activeProvider;
  const adapter = ADAPTERS[provider];
  const apiKey = getProviderKey(provider);

  if (provider !== 'custom' && !apiKey) {
    throw new Error(`No API key configured for ${adapter.displayName}.`);
  }

  const modelId = options?.model || runtimeState.selectedModels[provider];
  const cachedModel = getCachedModels(provider).find((m) => m.id === modelId);

  // Guard: never silently use a paid model unless user explicitly allowed paid models
  if (cachedModel?.tier === 'paid' && !runtimeState.allowPaidModels) {
    throw new Error(
      `Model "${cachedModel.name}" is classified as a PAID model, and "Allow Paid Models" is currently disabled. Enable paid models in AI Control Center or select a free-tier model.`
    );
  }

  const feature = options?.feature || 'general';
  try {
    const res =
      options?.onChunk && adapter.streamText
        ? await adapter.streamText(prompt, apiKey, options.onChunk, { ...options, model: modelId }, runtimeState.customConfig)
        : await adapter.generateText(prompt, apiKey, { ...options, model: modelId }, runtimeState.customConfig);

    const estimatedCostUsd = estimateCostUsd(cachedModel, res.usage);
    await recordAIUsage({
      provider,
      model: res.model,
      feature,
      success: true,
      responseTimeMs: res.responseTimeMs,
      promptTokens: res.usage?.promptTokens,
      completionTokens: res.usage?.completionTokens,
      totalTokens: res.usage?.totalTokens,
      estimatedCostUsd,
      tier: cachedModel?.tier || 'unknown',
    });

    return { ...res, estimatedCostUsd };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI request failed';
    await recordAIUsage({
      provider,
      model: modelId || 'default',
      feature,
      success: false,
      responseTimeMs: 0,
      tier: cachedModel?.tier || 'unknown',
      errorMessage: msg,
    });
    throw err;
  }
}
