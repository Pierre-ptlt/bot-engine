import { LlmClient } from '../src/clients/llm.client';
import { EngineService, TECHNICAL_ERROR_MESSAGE } from '../src/engine/engine.service';
import { SessionStore } from '../src/engine/session.store';
import { FlowLoader } from '../src/flow/flow.loader';
import { Flow } from '../src/flow/flow.types';
import { ConditionStep } from '../src/steps/handlers/condition.step';
import { EndStep } from '../src/steps/handlers/end.step';
import { MessageStep } from '../src/steps/handlers/message.step';
import { QuestionStep } from '../src/steps/handlers/question.step';
import { WebserviceStep } from '../src/steps/handlers/webservice.step';
import { StepContext, StepHandler, StepResult, goTo, requireString } from '../src/steps/step-handler';
import { StepRegistry } from '../src/steps/step-registry';
import { join } from 'path';

process.env.FLOWS_DIR = join(__dirname, '..', 'flows');

class FakeLlm extends LlmClient {
  async detectIntent(text: string): Promise<string> {
    return /perdu/i.test(text) ? 'perte_carte' : 'autre';
  }
}

function defaultHandlers(): StepHandler[] {
  return [new MessageStep(), new QuestionStep(new FakeLlm()), new ConditionStep(), new WebserviceStep(), new EndStep()];
}

function buildEngine(...flows: Flow[]) {
  return buildEngineWith(defaultHandlers(), ...flows);
}

function buildEngineWith(handlers: StepHandler[], ...flows: Flow[]) {
  const registry = new StepRegistry(handlers);
  const loader = new FlowLoader(registry);
  flows.forEach((f) => loader.register(f));
  return new EngineService(loader, new SessionStore(), registry);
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

  describe('types d’étapes extensibles', () => {
    // Un nouveau type d'étape, défini uniquement dans le test : le moteur n'est pas modifié.
    class UppercaseStep implements StepHandler {
      readonly type = 'uppercase';
      validate(step: any, stepId: string) {
        requireString(step, 'variable', stepId);
        requireString(step, 'next', stepId);
      }
      async execute(step: any, ctx: StepContext): Promise<StepResult> {
        ctx.variables[step.variable] = String(ctx.variables[step.variable]).toUpperCase();
        return goTo(step.next);
      }
    }

    it('exécute un type d’étape ajouté sans modifier le moteur', async () => {
      const engine = buildEngineWith([...defaultHandlers(), new UppercaseStep()], {
        id: 'cri',
        start: 'crier',
        steps: {
          crier: { type: 'uppercase', variable: 'nom', next: 'fin' },
          fin: { type: 'end', text: 'BONJOUR {{nom}}' },
        },
      });

      const { replies } = await engine.startSession('cri', { nom: 'léa' });

      expect(replies).toEqual(['BONJOUR LÉA']);
    });

    it('refuse au chargement un parcours avec un type d’étape inconnu', () => {
      expect(() =>
        buildEngine({ id: 'x', start: 'a', steps: { a: { type: 'inconnu' } } }),
      ).toThrow('type d\'étape inconnu : "inconnu"');
    });

    it('refuse au chargement une étape à laquelle il manque un champ obligatoire', () => {
      expect(() =>
        buildEngine({ id: 'x', start: 'a', steps: { a: { type: 'message', next: 'b' } } }),
      ).toThrow('étape "a" (message) : le champ "text" est obligatoire');
    });

    it('refuse d’enregistrer deux fois le même type d’étape', () => {
      expect(() => new StepRegistry([new EndStep(), new EndStep()])).toThrow('enregistré deux fois');
    });
  });

  describe('boucle infinie', () => {
    // Version d'origine de examples/boucle.json : en cas de numéro inconnu, on
    // revient sur la condition sans reposer la question, donc la condition
    // donne toujours le même résultat.
    const boucleSansQuestion: Flow = {
      id: 'boucle-sans-question',
      start: 'numero',
      steps: {
        numero: { type: 'question', saveAs: 'numero', next: 'numero-connu' },
        'numero-connu': {
          type: 'condition',
          variable: 'numero',
          equals: 'C001',
          then: 'bienvenue',
          else: 'numero-inconnu',
        },
        'numero-inconnu': { type: 'message', text: 'Numéro inconnu.', next: 'numero-connu' },
        bienvenue: { type: 'end', text: 'Bienvenue.' },
      },
    };

    it('stoppe un parcours qui boucle sans attendre l’utilisateur et termine la conversation', async () => {
      const engine = buildEngine(boucleSansQuestion);
      const { session } = await engine.startSession('boucle-sans-question');
      jest.spyOn(console, 'error').mockImplementation(() => {});

      const replies = await engine.handleMessage(session.id, '123');

      expect(replies).toEqual([TECHNICAL_ERROR_MESSAGE]);
      expect(session.history.filter((h) => h.from === 'bot').pop()).toEqual({
        from: 'bot',
        text: TECHNICAL_ERROR_MESSAGE,
      });
      expect(session.currentStep).toBeNull();
      expect(session.waitingForAnswer).toBe(false);
      await expect(engine.handleMessage(session.id, 'encore')).rejects.toThrow();
    });

    it('examples/boucle.json redemande le numéro tant qu’il est inconnu', async () => {
      const engine = buildEngine(FlowLoader.readFile(join(__dirname, '..', 'examples', 'boucle.json')));
      const { session } = await engine.startSession('boucle');

      expect(await engine.handleMessage(session.id, '123')).toEqual(['Numéro inconnu, merci de réessayer.']);
      expect(session.waitingForAnswer).toBe(true);
      expect(await engine.handleMessage(session.id, 'C001')).toEqual(['Merci, vous êtes identifié.']);
      expect(session.currentStep).toBeNull();
    });
  });
});
