import {
  AIGenerateOptions,
  AIGenerateResult,
  AIModelInfo,
  AIProviderAdapter,
  ProviderConnectionTestResult,
} from '../types';

const OPENAI_BASE = 'https://api.openai.com/v1';

export const openAIProvider: AIProviderAdapter = {
  id: 'openai',
  displayName: 'OpenAI',

  async testConnection(apiKey: string): Promise<ProviderConnectionTestResult> {
    const start = Date.now();
    if (!apiKey.trim()) {
      return { ok: false, message: 'Enter an OpenAI API key first.', latencyMs: 0 };
    }
    try {
      const models = await this.listModels(apiKey);
      return {
        ok: true,
        message: `Connected to OpenAI (${models.length} chat models discovered). Paid API billing applies.`,
        modelCount: models.length,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Network error connecting to OpenAI.',
        latencyMs: Date.now() - start,
      };
    }
  },

  async listModels(apiKey?: string): Promise<AIModelInfo[]> {
    if (!apiKey?.trim()) return [];
    const resp = await fetch(`${OPENAI_BASE}/models`, {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
    });
    if (!resp.ok) {
      const err = await resp.text().catch(() => '');
      if (resp.status === 401) throw new Error('Invalid OpenAI API key (401).');
      throw new Error(`OpenAI API error (${resp.status}): ${err.slice(0, 160)}`);
    }
    const data = await resp.json();
    const raw = Array.isArray(data?.data) ? data.data : [];
    return raw
      .filter((m: Record<string, unknown>) => {
        const id = String(m.id || '');
        return /^(gpt-|o1|o3|o4)/.test(id) && !id.includes('realtime') && !id.includes('audio');
      })
      .map((m: Record<string, unknown>) => {
        const id = String(m.id || '');
        const lower = id.toLowerCase();
        return {
          id,
          name: id,
          provider: 'openai' as const,
          providerLabel: 'OpenAI',
          capabilities: {
            text: true,
            streaming: true,
            json: true,
            vision: lower.includes('4o') || lower.includes('4.1') || lower.includes('o3') || lower.includes('o4'),
            reasoning: lower.startsWith('o'),
            coding: true,
            fast: lower.includes('mini') || lower.includes('nano'),
          },
          tier: 'paid' as const,
          pricingLabel: 'Paid API (OpenAI billing)',
        };
      })
      .sort((a: AIModelInfo, b: AIModelInfo) => a.id.localeCompare(b.id));
  },

  async generateText(
    prompt: string,
    apiKey: string,
    options?: AIGenerateOptions
  ): Promise<AIGenerateResult> {
    const start = Date.now();
    const model = options?.model || 'gpt-4o-mini';
    const userContent: unknown =
      options?.imageBase64 && options?.imageMimeType
        ? [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: { url: `data:${options.imageMimeType};base64,${options.imageBase64}` },
            },
          ]
        : prompt;

    const resp = await fetch(`${OPENAI_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          ...(options?.systemPrompt ? [{ role: 'system', content: options.systemPrompt }] : []),
          { role: 'user', content: userContent },
        ],
        ...(options?.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options?.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
        ...(options?.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    if (!resp.ok) {
      const err = await resp.text().catch(() => '');
      throw new Error(`OpenAI API error (${resp.status}): ${err.slice(0, 180)}`);
    }

    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('OpenAI returned an empty response.');

    return {
      text,
      provider: 'openai',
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
