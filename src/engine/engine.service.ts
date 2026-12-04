import { BadRequestException, Injectable } from '@nestjs/common';
import { FlowLoader } from '../flow/flow.loader';
import { StepConfig } from '../flow/flow.types';
import { StepContext, StepResult } from '../steps/step-handler';
import { StepRegistry } from '../steps/step-registry';
import { renderTemplate } from '../steps/template';
import { SensitiveDataMasker } from '../privacy/sensitive-data.masker';
import { TECHNICAL_ERROR_MESSAGE } from './messages';
import { SessionQueue } from './session.queue';
import { Session, SessionStore } from './session.store';

// Garde-fou : nombre maximum d'étapes enchaînées en un seul tour (entre deux
// réponses de l'utilisateur). Au-delà, on considère que le parcours boucle.
export const MAX_STEPS_PER_TURN = 100;
export { TECHNICAL_ERROR_MESSAGE };

/**
 * Exécute un parcours étape par étape. Le moteur ne connaît aucun type
 * d'étape : il délègue chaque étape au handler de son type (StepRegistry) et
 * suit le résultat (continuer, attendre l'utilisateur, terminer).
 */
@Injectable()
export class EngineService {
  constructor(
    private readonly flowLoader: FlowLoader,
    private readonly store: SessionStore,
    private readonly steps: StepRegistry,
    private readonly masker: SensitiveDataMasker,
    private readonly queue: SessionQueue,
  ) {}

  async startSession(flowId: string, vars: any = {}) {
    const flow = this.flowLoader.get(flowId);
    const s = this.store.create(flowId, flow.start, vars);
    const replies = await this.run(s);
    return { session: s, replies: replies };
  }

  /**
   * Traite un message utilisateur. Les messages d'une même conversation passent
   * un par un, dans l'ordre d'arrivée (SessionQueue) ; les autres conversations
   * ne sont pas bloquées.
   */
  handleMessage(sessionId: string, text: string): Promise<string[]> {
    return this.queue.run(sessionId, () => this.processMessage(sessionId, text));
  }

  private async processMessage(sessionId: string, text: string): Promise<string[]> {
    const s = this.store.get(sessionId);
    if (!s.waitingForAnswer) {
      throw new BadRequestException('conversation terminee');
    }
    // Historique masqué dès l'écriture : la donnée en clair n'y est jamais conservée.
    s.history.push({ from: 'user', text: this.masker.maskText(text) });
    return this.run(s, text);
  }

  async run(s: Session, answer?: string): Promise<string[]> {
    const flow = this.flowLoader.get(s.flowId);
    let out: string[] = [];
    const ctx: StepContext = {
      variables: s.variables,
      say: (text) => out.push(text),
      render: (template) => renderTemplate(template, s.variables),
    };
    let stepsThisTurn = 0;

    while (s.currentStep != null) {
      if (++stepsThisTurn > MAX_STEPS_PER_TURN) {
        this.abort(s, `boucle détectée : ${MAX_STEPS_PER_TURN} étapes sans attendre l'utilisateur`);
        // Les messages produits pendant ce tour sont le symptôme de la boucle
        // (le même texte répété) : on ne les envoie pas à l'utilisateur.
        out = [TECHNICAL_ERROR_MESSAGE];
        break;
      }

      let result: StepResult;
      try {
        const step = flow.steps[s.currentStep];
        if (!step) throw new Error('étape introuvable');
        if (process.env.DEBUG) console.log('[engine]', s.id, s.currentStep, step.type);
        result = await this.executeStep(s, step, ctx, answer);
      } catch (e) {
        // Panne d'une étape (LLM injoignable, étape introuvable…) : on termine
        // proprement plutôt que de laisser la session dans un état incohérent.
        this.abort(s, `erreur : ${(e as Error).message}`);
        out.push(TECHNICAL_ERROR_MESSAGE);
        break;
      }

      if (result.kind === 'wait') {
        s.waitingForAnswer = true;
        break;
      }
      s.currentStep = result.kind === 'goto' ? result.next : null;
    }

    out.forEach((o) => s.history.push({ from: 'bot', text: this.masker.maskText(o) }));
    return out;
  }

  /**
   * Vue de la session destinée à l'extérieur (API, outils) : les variables
   * gardent leur valeur en clair pour le parcours, mais sont masquées ici.
   */
  getSessionView(sessionId: string): Session {
    return this.masker.maskDeep(this.store.get(sessionId));
  }

  /** Journalise la raison et termine la conversation. */
  private abort(s: Session, reason: string): void {
    console.error(`[engine] ${reason} (session ${s.id}, parcours ${s.flowId}, étape ${s.currentStep})`);
    s.currentStep = null;
    s.waitingForAnswer = false;
  }

  /** Délègue l'étape à son handler : `onAnswer` si elle attendait une réponse, sinon `execute`. */
  private async executeStep(s: Session, step: StepConfig, ctx: StepContext, answer?: string): Promise<StepResult> {
    const handler = this.steps.get(step.type);
    if (!s.waitingForAnswer) {
      return handler.execute(step, ctx);
    }
    if (!handler.onAnswer) {
      throw new Error(`l'étape "${s.currentStep}" (${step.type}) ne sait pas recevoir de réponse`);
    }
    s.waitingForAnswer = false;
    return handler.onAnswer(step, ctx, answer || '');
  }
}
