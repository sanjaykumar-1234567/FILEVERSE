export type AIProviderId = 'gemini' | 'claude' | 'openrouter' | 'openai' | 'custom';

export type ModelTier = 'free' | 'paid' | 'unknown';

export interface ModelCapabilities {
  text: boolean;
  streaming: boolean;
  json: boolean;
  vision: boolean;
  reasoning?: boolean;
  coding?: boolean;
  fast?: boolean;
}

export interface AIModelInfo {
  id: string;
  name: string;
  provider: AIProviderId;
  providerLabel: string;
  contextLength?: number;
  maxOutputTokens?: number;
  capabilities: ModelCapabilities;
  tier: ModelTier;
  pricingLabel: string;
  inputPricePer1M?: number;
  outputPricePer1M?: number;
  description?: string;
}

export interface CustomProviderConfig {
  name: string;
  baseUrl: string;
  modelId: string;
  displayName?: string;
  pricingNote?: string;
}

export interface AIProviderRuntimeState {
  activeProvider: AIProviderId;
  selectedModels: Record<AIProviderId, string>;
  externalConsentGranted: boolean;
  persistKeysLocally: boolean;
  customConfig: CustomProviderConfig;
  allowPaidModels: boolean;
}

export interface AIGenerateOptions {
  model?: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  imageBase64?: string;
  imageMimeType?: string;
  feature?: string;
}

export interface AIGenerateResult {
  text: string;
  provider: AIProviderId;
  model: string;
  responseTimeMs: number;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  estimatedCostUsd?: number;
}

export interface AIUsageRecord {
  id: string;
  timestamp: number;
  provider: AIProviderId;
  model: string;
  feature: string;
  success: boolean;
  responseTimeMs: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number;
  tier: ModelTier;
  errorMessage?: string;
}

export interface ProviderConnectionTestResult {
  ok: boolean;
  message: string;
  modelCount?: number;
  latencyMs: number;
}

export interface AIProviderAdapter {
  id: AIProviderId;
  displayName: string;
  testConnection(apiKey: string, extra?: CustomProviderConfig): Promise<ProviderConnectionTestResult>;
  listModels(apiKey?: string, extra?: CustomProviderConfig): Promise<AIModelInfo[]>;
  generateText(
    prompt: string,
    apiKey: string,
    options?: AIGenerateOptions,
    extra?: CustomProviderConfig
  ): Promise<AIGenerateResult>;
  streamText?(
    prompt: string,
    apiKey: string,
    onChunk: (delta: string) => void,
    options?: AIGenerateOptions,
    extra?: CustomProviderConfig
  ): Promise<AIGenerateResult>;
}
