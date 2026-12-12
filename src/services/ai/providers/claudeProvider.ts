import {
  AIGenerateOptions,
  AIGenerateResult,
  AIModelInfo,
  AIProviderAdapter,
  ProviderConnectionTestResult,
} from '../types';

const ANTHROPIC_BASE = 'https://api.anthropic.com/v1';

export const claudeProvider: AIProviderAdapter = {
  id: 'claude',
  displayName: 'Anthropic Claude',

  async testConnection(apiKey: string): Promise<ProviderConnectionTestResult> {
    const start = Date.now();
    if (!apiKey.trim()) {
      return { ok: false, message: 'Enter an Anthropic API key first.', latencyMs: 0 };
    }
    try {
      const models = await this.listModels(apiKey);
      return {
        ok: true,
        message: `Connected to Anthropic API (${models.length} Claude models discovered). Paid API credits required.`,
        modelCount: models.length,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Network error connecting to Anthropic API.',
        latencyMs: Date.now() - start,
      };
    }
  },

  async listModels(apiKey?: string): Promise<AIModelInfo[]> {
    if (!apiKey?.trim()) return [];
    const resp = await fetch(`${ANTHROPIC_BASE}/models`, {
      headers: {
        'x-api-key': apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
    });
    if (!resp.ok) {
      const err = await resp.text().catch(() => '');
      if (resp.status === 401) throw new Error('Invalid Anthropic API key (401).');
      throw new Error(`Anthropic API error (${resp.status}): ${err.slice(0, 160)}`);
    }
    const data = await resp.json();
    const raw = Array.isArray(data?.data) ? data.data : [];
    return raw.map((m: Record<string, unknown>) => {
      const id = String(m.id || '');
      const lower = id.toLowerCase();
      return {
        id,
        name: String(m.display_name || id),
        provider: 'claude' as const,
        providerLabel: 'Anthropic Claude',
        contextLength: 200_000,
        capabilities: {
          text: true,
          streaming: true,
          json: true,
          vision: true,
          reasoning: lower.includes('opus') || lower.includes('sonnet'),
          coding: true,
          fast: lower.includes('haiku'),
        },
        tier: 'paid' as const,
        pricingLabel: 'Paid API (requires Anthropic API credits)',
      };
    });
  },

  async generateText(
    prompt: string,
    apiKey: string,
    options?: AIGenerateOptions
  ): Promise<AIGenerateResult> {
    const start = Date.now();
    const model = options?.model || 'claude-3-5-haiku-latest';
    const content: unknown =
      options?.imageBase64 && options?.imageMimeType
        ? [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: options.imageMimeType,
                data: options.imageBase64,
              },
            },
            { type: 'text', text: prompt },
          ]
        : prompt;

    const resp = await fetch(`${ANTHROPIC_BASE}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: options?.maxTokens ?? 1024,
        ...(options?.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options?.systemPrompt ? { system: options.systemPrompt } : {}),
        messages: [{ role: 'user', content }],
      }),
    });

    if (!resp.ok) {
      const err = await resp.text().catch(() => '');
      throw new Error(`Claude API error (${resp.status}): ${err.slice(0, 180)}`);
    }

    const data = await resp.json();
    const text = Array.isArray(data?.content)
      ? data.content.map((c: { text?: string }) => c.text || '').join('')
      : '';
    if (!text) throw new Error('Claude returned an empty response.');

    return {
      text,
      provider: 'claude',
      model,
      responseTimeMs: Date.now() - start,
      usage: data?.usage
        ? {
            promptTokens: data.usage.input_tokens,
            completionTokens: data.usage.output_tokens,
            totalTokens: (data.usage.input_tokens || 0) + (data.usage.output_tokens || 0),
          }
        : undefined,
    };
  },
};
