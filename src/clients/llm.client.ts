import { Injectable } from '@nestjs/common';

@Injectable()
export class LlmClient {
  async detectIntent(text: string): Promise<string> {
    const res = await fetch((process.env.LLM_URL || 'http://localhost:4001') + '/intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text }),
    });
    const json: any = await res.json();
    return json.intent;
  }
}
