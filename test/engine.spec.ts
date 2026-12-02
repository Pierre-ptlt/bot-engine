import { LlmClient } from '../src/clients/llm.client';
import { EngineService } from '../src/engine/engine.service';
import { SessionStore } from '../src/engine/session.store';
import { FlowLoader } from '../src/flow/flow.loader';
import { Flow } from '../src/flow/flow.types';
import { join } from 'path';

process.env.FLOWS_DIR = join(__dirname, '..', 'flows');

class FakeLlm extends LlmClient {
  async detectIntent(text: string): Promise<string> {
    return /perdu/i.test(text) ? 'perte_carte' : 'autre';
  }
}

function buildEngine(...flows: Flow[]) {
  const loader = new FlowLoader();
  flows.forEach((f) => loader.register(f));
  return new EngineService(loader, new SessionStore(), new FakeLlm());
}

describe('EngineService', () => {
  it('affiche les messages jusqu’à la première question', async () => {
    const engine = buildEngine();
    const { replies, session } = await engine.startSession('opposition-carte');

    expect(replies).toEqual(['Bonjour, que puis-je faire pour vous ?']);
    expect(session.waitingForAnswer).toBe(true);
  });

  it('suit la branche "sinon" d’une condition', async () => {
    const engine = buildEngine();
    const { session } = await engine.startSession('opposition-carte');

    const replies = await engine.handleMessage(session.id, 'je voudrais mon solde');

    expect(replies).toEqual(['Je vous transfère à un conseiller.']);
    expect(session.currentStep).toBeNull();
  });

  it('remplace les variables dans les messages', async () => {
    const engine = buildEngine({
      id: 'bonjour',
      start: 'nom',
      steps: {
        nom: { type: 'question', prompt: 'Votre prénom ?', saveAs: 'prenom', next: 'salut' },
        salut: { type: 'end', text: 'Bonjour {{prenom}} !' },
      },
    });
    const { session } = await engine.startSession('bonjour');

    expect(await engine.handleMessage(session.id, 'Léa')).toEqual(['Bonjour Léa !']);
  });

  it('refuse un message quand la conversation est terminée', async () => {
    const engine = buildEngine();
    const { session } = await engine.startSession('opposition-carte');
    await engine.handleMessage(session.id, 'autre chose');

    await expect(engine.handleMessage(session.id, 'encore')).rejects.toThrow();
  });
});
