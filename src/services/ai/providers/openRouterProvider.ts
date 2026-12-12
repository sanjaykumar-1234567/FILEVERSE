import {
  AIGenerateOptions,
  AIGenerateResult,
  AIModelInfo,
  AIProviderAdapter,
  ProviderConnectionTestResult,
} from '../types';

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

export const openRouterProvider: AIProviderAdapter = {
  id: 'openrouter',
  displayName: 'OpenRouter',

  async testConnection(apiKey: string): Promise<ProviderConnectionTestResult> {
    const start = Date.now();
    try {
      const models = await this.listModels(apiKey);
      if (apiKey.trim()) {
        // Verify key against /auth/key endpoint
        const keyResp = await fetch(`${OPENROUTER_BASE}/auth/key`, {
          headers: { Authorization: `Bearer ${apiKey.trim()}` },
        });
        if (!keyResp.ok) {
          return {
            ok: false,
            message: `OpenRouter key verification failed (${keyResp.status}).`,
            latencyMs: Date.now() - start,
          };
        }
      }
      const freeCount = models.filter((m) => m.tier === 'free').length;
      return {
        ok: true,
        message: `Connected to OpenRouter (${models.length} models, ${freeCount} zero-cost free models).`,
        modelCount: models.length,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Network error connecting to OpenRouter.',
        latencyMs: Date.now() - start,
      };
    }
  },

  async listModels(): Promise<AIModelInfo[]> {
    const resp = await fetch(`${OPENROUTER_BASE}/models`);
    if (!resp.ok) {
      throw new Error(`OpenRouter catalogue error (${resp.status}).`);
    }
    const data = await resp.json();
    const raw = Array.isArray(data?.data) ? data.data : [];

    const models: AIModelInfo[] = raw.map((m: Record<string, unknown>) => {
      const id = String(m.id || '');
      const pricing = (m.pricing || {}) as Record<string, string | number | undefined>;
      const promptPrice = Number(pricing.prompt ?? NaN);
      const completionPrice = Number(pricing.completion ?? NaN);
      const isFree =
        !Number.isNaN(promptPrice) &&
        !Number.isNaN(completionPrice) &&
        promptPrice === 0 &&
        completionPrice === 0;

      const inputPer1M = !Number.isNaN(promptPrice) ? promptPrice * 1_000_000 : undefined;
      const outputPer1M = !Number.isNaN(completionPrice) ? completionPrice * 1_000_000 : undefined;
      const lower = `${id} ${m.description || ''}`.toLowerCase();
      const arch = (m.architecture || {}) as Record<string, unknown>;
      const modality = String(arch.modality || '').toLowerCase();

      return {
        id,
        name: String(m.name || id),
        provider: 'openrouter' as const,
        providerLabel: 'OpenRouter',
        contextLength: typeof m.context_length === 'number' ? m.context_length : undefined,
        capabilities: {
          text: true,
          streaming: true,
          json: true,
          vision: modality.includes('image') || lower.includes('vision') || lower.includes('vl'),
          reasoning: lower.includes('reason') || lower.includes('r1') || lower.includes('thinking'),
          coding: lower.includes('coder') || lower.includes('code') || lower.includes('deepseek'),
          fast: lower.includes('flash') || lower.includes('mini') || lower.includes('8b') || lower.includes('lite'),
        },
        tier: isFree ? 'free' : !Number.isNaN(promptPrice) ? 'paid' : 'unknown',
        pricingLabel: isFree
          ? 'Free ($0 input / $0 output)'
          : inputPer1M !== undefined && outputPer1M !== undefined
            ? `$${inputPer1M.toFixed(2)} / $${outputPer1M.toFixed(2)} per 1M`
            : 'Check OpenRouter pricing',
        inputPricePer1M: inputPer1M,
        outputPricePer1M: outputPer1M,
        description: typeof m.description === 'string' ? m.description.slice(0, 180) : undefined,
      };
    });

    // Add OpenRouter free-model router option at top if free models exist
    if (models.some((m) => m.tier === 'free')) {
      models.unshift({
        id: 'openrouter/free',
        name: 'OpenRouter Free Models Router',
        provider: 'openrouter',
        providerLabel: 'OpenRouter',
        capabilities: { text: true, streaming: true, json: true, vision: false, fast: true },
        tier: 'free',
        pricingLabel: 'Free ($0 input / $0 output router)',
        inputPricePer1M: 0,
        outputPricePer1M: 0,
        description: 'Routes requests to currently available zero-cost models on OpenRouter.',
      });
    }

    return models.sort((a, b) => {
      if (a.tier === 'free' && b.tier !== 'free') return -1;
      if (b.tier === 'free' && a.tier !== 'free') return 1;
      return a.name.localeCompare(b.name);
    });
  },

  async generateText(
    prompt: string,
    apiKey: string,
    options?: AIGenerateOptions
  ): Promise<AIGenerateResult> {
    const start = Date.now();
    const model = options?.model || 'openrouter/free';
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

    const messages = [
      ...(options?.systemPrompt ? [{ role: 'system', content: options.systemPrompt }] : []),
      { role: 'user', content: userContent },
    ];

    const resp = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
        'X-Title': 'FILEVERSE 2.0',
      },
      body: JSON.stringify({
        model,
        messages,
        ...(options?.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options?.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
        ...(options?.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    if (!resp.ok) {
      const err = await resp.text().catch(() => '');
      if (resp.status === 429) {
        throw new Error('OpenRouter rate limit exceeded (429). Try another free model or wait a moment.');
      }
      throw new Error(`OpenRouter API error (${resp.status}): ${err.slice(0, 180)}`);
    }

    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('OpenRouter returned an empty response.');

    return {
      text,
      provider: 'openrouter',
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

  async streamText(
    prompt: string,
    apiKey: string,
    onChunk: (delta: string) => void,
    options?: AIGenerateOptions
  ): Promise<AIGenerateResult> {
    const start = Date.now();
    const model = options?.model || 'openrouter/free';
    const messages = [
      ...(options?.systemPrompt ? [{ role: 'system', content: options.systemPrompt }] : []),
      { role: 'user', content: prompt },
    ];

    const resp = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
        'X-Title': 'FILEVERSE 2.0',
      },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        ...(options?.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options?.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
      }),
    });

    if (!resp.ok) {
      const err = await resp.text().catch(() => '');
      throw new Error(`OpenRouter streaming error (${resp.status}): ${err.slice(0, 180)}`);
    }

    const reader = resp.body?.getReader();
    if (!reader) return this.generateText(prompt, apiKey, options);

    const decoder = new TextDecoder();
    let fullText = '';
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const delta = parsed?.choices?.[0]?.delta?.content || '';
          if (delta) {
            fullText += delta;
            onChunk(delta);
          }
        } catch {
          // ignore
        }
      }
    }

    return {
      text: fullText,
      provider: 'openrouter',
      model,
      responseTimeMs: Date.now() - start,
    };
  },
};
