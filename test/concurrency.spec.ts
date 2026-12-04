import { HttpClient } from '../src/clients/http.client';
import { LlmClient } from '../src/clients/llm.client';
import { SessionQueue } from '../src/engine/session.queue';
import { Flow } from '../src/flow/flow.types';
import { ConditionStep } from '../src/steps/handlers/condition.step';
import { EndStep } from '../src/steps/handlers/end.step';
import { MessageStep } from '../src/steps/handlers/message.step';
import { QuestionStep } from '../src/steps/handlers/question.step';
import { WebserviceStep } from '../src/steps/handlers/webservice.step';
import { buildEngineWith } from './helpers';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Faux LLM dont le temps de réponse dépend du texte : « lent » = 300 ms, sinon immédiat. */
class SlowLlm extends LlmClient {
  async detectIntent(text: string): Promise<string> {
    if (/lent/.test(text)) await sleep(300);
    return 'autre';
  }
}

/** Deux questions à la suite ; la première interroge le LLM. */
const deuxQuestions: Flow = {
  id: 'deux-questions',
  start: 'q1',
  steps: {
    q1: { type: 'question', saveAs: 'premier', detectIntent: true, next: 'q2' },
    q2: { type: 'question', prompt: 'Et ensuite ?', saveAs: 'second', next: 'fin' },
    fin: { type: 'end', text: '{{premier}} puis {{second}}' },
  },
};

function buildEngine() {
  const handlers = [new MessageStep(), new QuestionStep(new SlowLlm()), new ConditionStep(), new WebserviceStep(new HttpClient()), new EndStep()];
  return buildEngineWith(handlers, deuxQuestions);
}

describe('SessionQueue', () => {
  it('exécute les tâches d’une même clé une par une, dans l’ordre d’arrivée', async () => {
    const queue = new SessionQueue();
    const log: string[] = [];
    const task = (name: string, ms: number) => async () => {
      log.push(`début ${name}`);
      await sleep(ms);
      log.push(`fin ${name}`);
      return name;
    };

    const results = await Promise.all([
      queue.run('s1', task('A', 60)),
      queue.run('s1', task('B', 10)),
      queue.run('s1', task('C', 30)),
    ]);

    expect(results).toEqual(['A', 'B', 'C']);
    expect(log).toEqual(['début A', 'fin A', 'début B', 'fin B', 'début C', 'fin C']);
  });

  it('continue après une tâche en erreur, qui est renvoyée à son appelant', async () => {
    const queue = new SessionQueue();

    const failing = queue.run('s1', async () => {
      throw new Error('boum');
    });
    const next = queue.run('s1', async () => 'ok');

    await expect(failing).rejects.toThrow('boum');
    await expect(next).resolves.toBe('ok');
  });

  it('libère la clé quand la file est vide', async () => {
    const queue = new SessionQueue();

    await Promise.all([queue.run('s1', async () => 1), queue.run('s2', async () => 2)]);
    await sleep(0);

    expect(queue.size).toBe(0);
  });
});

describe('messages simultanés', () => {
  it('traite un par un, dans l’ordre, deux messages envoyés très vite sur la même conversation', async () => {
    const engine = buildEngine();
    const { session } = await engine.startSession('deux-questions');

    // Envoyés sans attendre : B arrive pendant que A attend le LLM.
    const [repliesA, repliesB] = await Promise.all([
      engine.handleMessage(session.id, 'A lent'),
      engine.handleMessage(session.id, 'B'),
    ]);

    expect(repliesA).toEqual(['Et ensuite ?']);
    expect(repliesB).toEqual(['A lent puis B']);
    expect(session.history.map((h) => `${h.from}: ${h.text}`)).toEqual([
      'user: A lent',
      'bot: Et ensuite ?',
      'user: B',
      'bot: A lent puis B',
    ]);
  });

  it('ne bloque pas les autres conversations', async () => {
    const engine = buildEngine();
    const lente = (await engine.startSession('deux-questions')).session;
    const rapide = (await engine.startSession('deux-questions')).session;
    const finished: string[] = [];

    await Promise.all([
      engine.handleMessage(lente.id, 'lent').then(() => finished.push('lente')),
      engine.handleMessage(rapide.id, 'vite').then(() => finished.push('rapide')),
    ]);

    expect(finished).toEqual(['rapide', 'lente']);
  });
});
