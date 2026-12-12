import {
  AIGenerateOptions,
  AIGenerateResult,
  AIModelInfo,
  AIProviderAdapter,
  ProviderConnectionTestResult,
} from '../types';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export const GEMINI_DEFAULT_MODEL = 'gemini-3.8-flash';

// Verified free-tier Flash / Flash-Lite models on Google AI Studio (subject to project rate limits)
const FREE_TIER_GEMINI_IDS = new Set([
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
]);

function classifyGeminiModel(modelId: string): {
  tier: AIModelInfo['tier'];
  pricingLabel: string;
} {
  const clean = modelId.replace(/^models\//, '').toLowerCase();
  if (clean.includes('preview') || clean.includes('exp')) {
    return { tier: 'unknown', pricingLabel: 'Preview/Exp — check billing & rate limits' };
  }
  if (FREE_TIER_GEMINI_IDS.has(clean)) {
    return { tier: 'free', pricingLabel: 'Free tier eligible (rate-limited)' };
  }
  if (clean.includes('pro') || clean.includes('ultra')) {
    return { tier: 'paid', pricingLabel: 'Paid API tier' };
  }
  return { tier: 'unknown', pricingLabel: 'Check AI Studio tier' };
}

function mapGeminiError(status: number, bodyText: string): string {
  const lower = bodyText.toLowerCase();
  if (status === 400 && (lower.includes('api_key') || lower.includes('api key'))) {
    return 'Invalid Gemini API key. Check your key in AI Control Center.';
  }
  if (status === 401 || status === 403) {
    return 'Gemini API authentication failed (401/403). Verify your API key permissions.';
  }
  if (status === 404) {
    return 'Selected Gemini model was not found or is unavailable for your API key.';
  }
  if (status === 429) {
    return 'Gemini API quota or rate limit exceeded (429). Wait a moment or check your AI Studio limits.';
  }
  return `Gemini API error (${status}): ${bodyText.slice(0, 180) || 'Request failed'}`;
}

export const geminiProvider: AIProviderAdapter = {
  id: 'gemini',
  displayName: 'Google Gemini',

  async testConnection(apiKey: string): Promise<ProviderConnectionTestResult> {
    const start = Date.now();
    if (!apiKey.trim()) {
      return { ok: false, message: 'Enter a Gemini API key first.', latencyMs: 0 };
    }
    try {
      const models = await this.listModels(apiKey);
      return {
        ok: true,
        message: `Connected to Google Gemini API (${models.length} generative models discovered).`,
        modelCount: models.length,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Network error connecting to Gemini API.',
        latencyMs: Date.now() - start,
      };
    }
  },

  async listModels(apiKey?: string): Promise<AIModelInfo[]> {
    if (!apiKey?.trim()) {
      // Unauthenticated baseline recommendation (never claims live connection)
      return [
        {
          id: GEMINI_DEFAULT_MODEL,
          name: 'Gemini 3.8 Flash',
          provider: 'gemini',
          providerLabel: 'Google Gemini',
          contextLength: 1_000_000,
          maxOutputTokens: 65_536,
          capabilities: {
            text: true,
            streaming: true,
            json: true,
            vision: true,
            reasoning: true,
            coding: true,
            fast: true,
          },
          tier: 'free',
          pricingLabel: 'Free tier eligible (connect key to verify live catalogue)',
          description: 'Recommended default Flash model with 1M context, structured JSON, and vision.',
        },
      ];
    }

    const resp = await fetch(`${GEMINI_BASE}/models?key=${encodeURIComponent(apiKey.trim())}`);
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(mapGeminiError(resp.status, errText));
    }

    const data = await resp.json();
    const rawModels = Array.isArray(data?.models) ? data.models : [];

    const parsed: AIModelInfo[] = rawModels
      .filter(
        (m: Record<string, unknown>) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m: Record<string, unknown>) => {
        const rawName = String(m.name || '');
        const id = rawName.replace(/^models\//, '');
        const { tier, pricingLabel } = classifyGeminiModel(id);
        const lower = id.toLowerCase();
        return {
          id,
          name: String(m.displayName || id),
          provider: 'gemini' as const,
          providerLabel: 'Google Gemini',
          contextLength: typeof m.inputTokenLimit === 'number' ? m.inputTokenLimit : undefined,
          maxOutputTokens: typeof m.outputTokenLimit === 'number' ? m.outputTokenLimit : undefined,
          capabilities: {
            text: true,
            streaming: true,
            json: true,
            vision: !lower.includes('embedding'),
            reasoning: lower.includes('pro') || lower.includes('3.8') || lower.includes('thinking'),
            coding: true,
            fast: lower.includes('flash'),
          },
          tier,
          pricingLabel,
          description: typeof m.description === 'string' ? m.description : undefined,
        };
      })
      .sort((a: AIModelInfo, b: AIModelInfo) => {
        if (a.id === GEMINI_DEFAULT_MODEL) return -1;
        if (b.id === GEMINI_DEFAULT_MODEL) return 1;
        if (a.tier === 'free' && b.tier !== 'free') return -1;
        if (b.tier === 'free' && a.tier !== 'free') return 1;
        return a.name.localeCompare(b.name);
      });

    return parsed;
  },

  async generateText(
    prompt: string,
    apiKey: string,
    options?: AIGenerateOptions
  ): Promise<AIGenerateResult> {
    const start = Date.now();
    const model = (options?.model || GEMINI_DEFAULT_MODEL).replace(/^models\//, '');
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];

    if (options?.imageBase64 && options?.imageMimeType) {
      parts.push({
        inlineData: {
          mimeType: options.imageMimeType,
          data: options.imageBase64,
        },
      });
    }

    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        ...(options?.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options?.maxTokens !== undefined ? { maxOutputTokens: options.maxTokens } : {}),
        ...(options?.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };

    if (options?.systemPrompt) {
      body.systemInstruction = { parts: [{ text: options.systemPrompt }] };
    }

    const resp = await fetch(
      `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(mapGeminiError(resp.status, errText));
    }

    const data = await resp.json();
    const candidateParts = data?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(candidateParts)
      ? candidateParts.map((p: { text?: string }) => p.text || '').join('')
      : '';

    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    const usageMeta = data?.usageMetadata;
    return {
      text,
      provider: 'gemini',
      model,
      responseTimeMs: Date.now() - start,
      usage: usageMeta
        ? {
            promptTokens: usageMeta.promptTokenCount,
            completionTokens: usageMeta.candidatesTokenCount,
            totalTokens: usageMeta.totalTokenCount,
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
    const model = (options?.model || GEMINI_DEFAULT_MODEL).replace(/^models\//, '');
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];

    if (options?.imageBase64 && options?.imageMimeType) {
      parts.push({
        inlineData: {
          mimeType: options.imageMimeType,
          data: options.imageBase64,
        },
      });
    }

    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        ...(options?.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options?.maxTokens !== undefined ? { maxOutputTokens: options.maxTokens } : {}),
      },
    };
    if (options?.systemPrompt) {
      body.systemInstruction = { parts: [{ text: options.systemPrompt }] };
    }

    const resp = await fetch(
      `${GEMINI_BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(mapGeminiError(resp.status, errText));
    }

    const reader = resp.body?.getReader();
    if (!reader) {
      return this.generateText(prompt, apiKey, options);
    }

    const decoder = new TextDecoder();
    let fullText = '';
    let buffer = '';
    let lastUsage: AIGenerateResult['usage'];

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
          const deltaParts = parsed?.candidates?.[0]?.content?.parts;
          const delta = Array.isArray(deltaParts)
            ? deltaParts.map((p: { text?: string }) => p.text || '').join('')
            : '';
          if (delta) {
            fullText += delta;
            onChunk(delta);
          }
          if (parsed?.usageMetadata) {
            lastUsage = {
              promptTokens: parsed.usageMetadata.promptTokenCount,
              completionTokens: parsed.usageMetadata.candidatesTokenCount,
              totalTokens: parsed.usageMetadata.totalTokenCount,
            };
          }
        } catch {
          // ignore partial SSE chunks
        }
      }
    }

    return {
      text: fullText,
      provider: 'gemini',
      model,
      responseTimeMs: Date.now() - start,
      usage: lastUsage,
    };
  },
};
