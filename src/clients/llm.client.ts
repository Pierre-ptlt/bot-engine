import { Injectable } from '@nestjs/common';

@Injectable()
export class LlmClient {
  /**
   * Délai maximum d'un appel. Sans lui, un LLM qui ne répond jamais bloquerait
   * la conversation, et avec elle tous ses messages suivants (SessionQueue).
   */
  timeoutMs = Number(process.env.LLM_TIMEOUT_MS) || 5000;

  async detectIntent(text: string): Promise<string> {
    const res = await fetch((process.env.LLM_URL || 'http://localhost:4001') + '/intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`LLM : HTTP ${res.status}`);
    const json: any = await res.json();
    return json.intent;
  }
}
