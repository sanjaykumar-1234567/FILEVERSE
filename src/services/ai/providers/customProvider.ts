import {
  AIGenerateOptions,
  AIGenerateResult,
  AIModelInfo,
  AIProviderAdapter,
  CustomProviderConfig,
  ProviderConnectionTestResult,
} from '../types';

function validateBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid custom provider URL. Include https:// or http://localhost.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Custom endpoint must use http: or https:.');
  }
  return trimmed;
}

export const customProvider: AIProviderAdapter = {
  id: 'custom',
  displayName: 'Custom OpenAI-Compatible',

  async testConnection(
    apiKey: string,
    extra?: CustomProviderConfig
  ): Promise<ProviderConnectionTestResult> {
    const start = Date.now();
    if (!extra?.baseUrl?.trim()) {
      return { ok: false, message: 'Enter an API base URL first.', latencyMs: 0 };
    }
    try {
      const base = validateBaseUrl(extra.baseUrl);
      const headers: Record<string, string> = {};
      if (apiKey.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;
      const resp = await fetch(`${base}/models`, { headers });
      if (!resp.ok) {
        return {
          ok: false,
          message: `Endpoint responded with HTTP ${resp.status}. Verify OpenAI-compatible /models or /chat/completions.`,
          latencyMs: Date.now() - start,
        };
      }
      const data = await resp.json().catch(() => ({}));
      const count = Array.isArray(data?.data) ? data.data.length : undefined;
      return {
        ok: true,
        message: `Connected to ${extra.name || 'Custom Endpoint'}${count !== undefined ? ` (${count} models)` : ''}.`,
        modelCount: count,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to connect to custom endpoint.',
        latencyMs: Date.now() - start,
      };
    }
  },

  async listModels(apiKey?: string, extra?: CustomProviderConfig): Promise<AIModelInfo[]> {
    if (!extra?.baseUrl?.trim()) return [];
    const base = validateBaseUrl(extra.baseUrl);
    const headers: Record<string, string> = {};
    if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;

    try {
      const resp = await fetch(`${base}/models`, { headers });
      if (resp.ok) {
        const data = await resp.json();
        const raw = Array.isArray(data?.data) ? data.data : [];
        if (raw.length > 0) {
          return raw.map((m: Record<string, unknown>) => ({
            id: String(m.id || extra.modelId),
            name: String(m.id || extra.displayName || extra.modelId),
            provider: 'custom' as const,
            providerLabel: extra.name || 'Custom Provider',
            capabilities: { text: true, streaming: false, json: true, vision: false },
            tier: 'unknown' as const,
            pricingLabel: extra.pricingNote || 'Custom endpoint pricing',
          }));
        }
      }
    } catch {
      // Fallback to manually configured modelId if /models is not exposed
    }

    if (!extra.modelId?.trim()) return [];
    return [
      {
        id: extra.modelId.trim(),
        name: extra.displayName?.trim() || extra.modelId.trim(),
        provider: 'custom',
        providerLabel: extra.name || 'Custom Provider',
        capabilities: { text: true, streaming: false, json: true, vision: false },
        tier: 'unknown',
        pricingLabel: extra.pricingNote || 'Custom endpoint pricing',
      },
    ];
  },

  async generateText(
    prompt: string,
    apiKey: string,
    options?: AIGenerateOptions,
    extra?: CustomProviderConfig
  ): Promise<AIGenerateResult> {
    const start = Date.now();
    if (!extra?.baseUrl?.trim()) {
      throw new Error('Custom provider base URL is required.');
    }
    const base = validateBaseUrl(extra.baseUrl);
    const model = options?.model || extra.modelId?.trim();
    if (!model) throw new Error('Custom provider model ID is required.');

    const chatUrl = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;

    const resp = await fetch(chatUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [
          ...(options?.systemPrompt ? [{ role: 'system', content: options.systemPrompt }] : []),
          { role: 'user', content: prompt },
        ],
        ...(options?.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options?.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
      }),
    });

    if (!resp.ok) {
      const err = await resp.text().catch(() => '');
      throw new Error(`Custom API error (${resp.status}): ${err.slice(0, 180)}`);
    }

    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('Incompatible response format: missing choices[0].message.content.');

    return {
      text,
      provider: 'custom',
      model,
      responseTimeMs: Date.now() - start,
      usage: data?.usage
        ? {
            promptTokens: data.usage.prompt_tokens,
            completionTokens: data.usage.completion_tokens,
            totalTokens: data.usage.total_tokens,
          }
        : undefined,
    };
  },
};
