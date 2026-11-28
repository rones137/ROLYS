/**
 * Unified LLM client for ANIVORA server features.
 * Preference order: XAI_API_KEY / GROK_API_KEY (OpenAI-compatible xAI) → GEMINI_API_KEY.
 */

export type LlmProviderName = 'xai' | 'gemini';

export interface LlmJsonResult {
  text: string;
  provider: LlmProviderName;
  model: string;
}

export function getConfiguredAiProviders(): {
  xai: boolean;
  gemini: boolean;
  any: boolean;
  primary: LlmProviderName | null;
} {
  const xai = Boolean(
    process.env.XAI_API_KEY?.trim() ||
      process.env.GROK_API_KEY?.trim() ||
      process.env.GROK_APIKEY?.trim()
  );
  const gemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  return {
    xai,
    gemini,
    any: xai || gemini,
    primary: xai ? 'xai' : gemini ? 'gemini' : null,
  };
}

function resolveXaiKey(): string | null {
  return (
    process.env.XAI_API_KEY?.trim() ||
    process.env.GROK_API_KEY?.trim() ||
    process.env.GROK_APIKEY?.trim() ||
    null
  );
}

async function generateJsonViaXai(params: {
  system: string;
  user: string;
  timeoutMs?: number;
}): Promise<LlmJsonResult> {
  const apiKey = resolveXaiKey();
  if (!apiKey) {
    throw new Error('XAI/GROK API key is not configured.');
  }

  const models = [
    process.env.XAI_MODEL?.trim(),
    'grok-3-mini',
    'grok-3',
    'grok-2-latest',
  ].filter((m): m is string => Boolean(m));

  let lastError: Error | null = null;
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 12000);
    try {
      const res = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.4,
          max_tokens: 1200,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: params.system },
            { role: 'user', content: params.user },
          ],
        }),
      });
      const raw = await res.text();
      if (!res.ok) {
        lastError = new Error(`xAI HTTP ${res.status}: ${raw.slice(0, 220)}`);
        // Invalid key / bad model — try next model only for 404-ish model errors
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          throw lastError;
        }
        continue;
      }
      const parsed = JSON.parse(raw) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = String(parsed.choices?.[0]?.message?.content || '').trim();
      if (!text) {
        lastError = new Error('xAI returned an empty completion.');
        continue;
      }
      return { text, provider: 'xai', model };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (/Incorrect API key|invalid.?api.?key|401|403/i.test(lastError.message)) {
        throw lastError;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error('xAI completion failed.');
}

async function generateJsonViaGemini(params: {
  system: string;
  user: string;
  timeoutMs?: number;
}): Promise<LlmJsonResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const { GoogleGenAI } = await import('@google/genai');
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const models = ['gemini-3.1-flash-lite', 'gemini-2.0-flash'];
  let lastError: Error | null = null;

  for (const model of models) {
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents: params.user,
          config: {
            systemInstruction: params.system,
            responseMimeType: 'application/json',
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error('TIMEOUT reaching Gemini')),
            params.timeoutMs ?? 8500
          )
        ),
      ]);
      const text = String(response.text || '').trim();
      if (!text) {
        lastError = new Error('Gemini returned an empty response.');
        continue;
      }
      return { text, provider: 'gemini', model };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError || new Error('Gemini completion failed.');
}

/** Generate a JSON object string from the first available configured provider. */
export async function generateJsonCompletion(params: {
  system: string;
  user: string;
  timeoutMs?: number;
}): Promise<LlmJsonResult> {
  const configured = getConfiguredAiProviders();
  const errors: string[] = [];

  if (configured.xai) {
    try {
      return await generateJsonViaXai(params);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (configured.gemini) {
    try {
      return await generateJsonViaGemini(params);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  if (!configured.any) {
    throw new Error('No AI API key configured (set XAI_API_KEY / GROK_API_KEY or GEMINI_API_KEY).');
  }

  throw new Error(errors[0] || 'All configured AI providers failed.');
}
