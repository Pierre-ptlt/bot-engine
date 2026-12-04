import { AddressInfo } from 'net';
import { createServer, Server } from 'http';
import { HttpClient } from '../src/clients/http.client';
import { LlmClient } from '../src/clients/llm.client';
import { TECHNICAL_ERROR_MESSAGE } from '../src/engine/engine.service';
import { ConditionStep } from '../src/steps/handlers/condition.step';
import { EndStep } from '../src/steps/handlers/end.step';
import { MessageStep } from '../src/steps/handlers/message.step';
import { QuestionStep } from '../src/steps/handlers/question.step';
import { WebserviceStep } from '../src/steps/handlers/webservice.step';
import { StepContext, StepHandler, StepResult } from '../src/steps/step-handler';
import { buildEngineWith, defaultHandlers } from './helpers';

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('erreur pendant une étape', () => {
  /** Étape qui envoie un message puis plante. */
  class BoomStep implements StepHandler {
    readonly type = 'boom';
    validate() {}
    async execute(_step: unknown, ctx: StepContext): Promise<StepResult> {
      ctx.say('avant la panne');
      throw new Error('panne');
    }
  }

  it('termine la conversation proprement, sans perdre les messages déjà produits', async () => {
    const engine = buildEngineWith([...defaultHandlers(), new BoomStep()], {
      id: 'panne',
      start: 'b',
      steps: { b: { type: 'boom' } },
    });

    const { replies, session } = await engine.startSession('panne');

    expect(replies).toEqual(['avant la panne', TECHNICAL_ERROR_MESSAGE]);
    expect(session.currentStep).toBeNull();
    expect(session.waitingForAnswer).toBe(false);
  });

  it('gère une panne du LLM : message d’erreur, puis conversation terminée (et non bloquée)', async () => {
    class BrokenLlm extends LlmClient {
      async detectIntent(): Promise<string> {
        throw new Error('LLM injoignable');
      }
    }
    const handlers = [
      new MessageStep(),
      new QuestionStep(new BrokenLlm()),
      new ConditionStep(),
      new WebserviceStep(new HttpClient()),
      new EndStep(),
    ];
    const engine = buildEngineWith(handlers);
    const { session } = await engine.startSession('opposition-carte');

    await expect(engine.handleMessage(session.id, "j'ai perdu ma carte")).resolves.toEqual([
      TECHNICAL_ERROR_MESSAGE,
    ]);
    expect(session.currentStep).toBeNull();
    // Message suivant : refus explicite, la conversation est terminée.
    await expect(engine.handleMessage(session.id, 'allo ?')).rejects.toThrow('conversation terminee');
  });
});

describe('LlmClient', () => {
  let server: Server;
  let planned: { status?: number; delayMs?: number }[] = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      const { status = 200, delayMs = 0 } = planned.shift() ?? {};
      setTimeout(() => {
        if (res.destroyed) return;
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ intent: 'perte_carte' }));
      }, delayMs);
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    process.env.LLM_URL = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    delete process.env.LLM_URL;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it('renvoie l’intention détectée', async () => {
    planned = [{}];
    await expect(new LlmClient().detectIntent('perdu')).resolves.toBe('perte_carte');
  });

  it('abandonne au-delà du délai maximum', async () => {
    planned = [{ delayMs: 500 }];
    const llm = new LlmClient();
    llm.timeoutMs = 50;

    await expect(llm.detectIntent('perdu')).rejects.toThrow();
  });

  it('signale une réponse en erreur', async () => {
    planned = [{ status: 500 }];
    await expect(new LlmClient().detectIntent('perdu')).rejects.toThrow('HTTP 500');
  });
});
