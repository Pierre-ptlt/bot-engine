import { BadRequestException, Injectable } from '@nestjs/common';
import { LlmClient } from '../clients/llm.client';
import { FlowLoader } from '../flow/flow.loader';
import { Step } from '../flow/flow.types';
import { Session, SessionStore } from './session.store';

// Garde-fou : nombre maximum d'étapes enchaînées en un seul tour (entre deux
// réponses de l'utilisateur). Au-delà, on considère que le parcours boucle.
export const MAX_STEPS_PER_TURN = 100;
export const TECHNICAL_ERROR_MESSAGE =
  'Une erreur technique est survenue, merci de réessayer plus tard.';

@Injectable()
export class EngineService {
  constructor(
    private flowLoader: FlowLoader,
    private store: SessionStore,
    private llm: LlmClient,
  ) {}

  async startSession(flowId: string, vars: any = {}) {
    const flow = this.flowLoader.get(flowId);
    const s = this.store.create(flowId, flow.start, vars);
    const replies = await this.run(s);
    return { session: s, replies: replies };
  }

  async handleMessage(sessionId: string, text: string) {
    const s = this.store.get(sessionId);
    if (!s.waitingForAnswer) {
      throw new BadRequestException('conversation terminee');
    }
    s.history.push({ from: 'user', text: text });
    return this.run(s, text);
  }

  async run(s: Session, answer?: string): Promise<string[]> {
    const flow = this.flowLoader.get(s.flowId);
    let out: string[] = [];
    let stepsThisTurn = 0;

    while (s.currentStep != null) {
      if (++stepsThisTurn > MAX_STEPS_PER_TURN) {
        console.error(
          `[engine] boucle détectée : ${MAX_STEPS_PER_TURN} étapes sans attendre l'utilisateur ` +
            `(session ${s.id}, parcours ${s.flowId}, étape ${s.currentStep})`,
        );
        // Les messages produits pendant ce tour sont le symptôme de la boucle
        // (le même texte répété) : on ne les envoie pas à l'utilisateur.
        out = [TECHNICAL_ERROR_MESSAGE];
        s.currentStep = null;
        s.waitingForAnswer = false;
        break;
      }
      const step = flow.steps[s.currentStep];
      if (!step) throw new Error('step not found: ' + s.currentStep);
      if (process.env.DEBUG) console.log('[engine]', s.id, s.currentStep, this.label(step));

      switch (step.type) {
        case 'message': {
          let txt = step.text!;
          txt = txt.replace(/\{\{(.*?)\}\}/g, (m, k) => s.variables[k.trim()] || '');
          out.push(txt);
          s.currentStep = step.next!;
          break;
        }

        case 'question':
          if (s.waitingForAnswer == false) {
            if (step.prompt) {
              out.push(step.prompt.replace(/\{\{(.*?)\}\}/g, (m, k) => s.variables[k.trim()] || ''));
            }
            s.waitingForAnswer = true;
            out.forEach((o) => s.history.push({ from: 'bot', text: o }));
            return out;
          }
          s.variables[step.saveAs!] = answer || '';
          if (step.detectIntent) {
            const intent = await this.llm.detectIntent(answer || '');
            s.variables['intent'] = intent;
          }
          s.waitingForAnswer = false;
          s.currentStep = step.next!;
          break;

        case 'condition':
          if (s.variables[step.variable!] == step.equals) {
            s.currentStep = step.then!;
          } else {
            s.currentStep = step.else!;
          }
          break;

        case 'webservice': {
          const url = step.url!.replace(/\{\{(.*?)\}\}/g, (m, k) => s.variables[k.trim()] || '');
          const r = await fetch(url);
          const data = await r.json();
          s.variables['lastResponse'] = JSON.stringify(data);
          s.currentStep = step.next!;
          break;
        }

        case 'end':
          if (step.text) {
            out.push(step.text.replace(/\{\{(.*?)\}\}/g, (m, k) => s.variables[k.trim()] || ''));
          }
          s.currentStep = null;
          break;

        default:
          throw new Error('unknown step type ' + step.type);
      }
    }

    out.forEach((o) => s.history.push({ from: 'bot', text: o }));
    return out;
  }

  label(step: Step) {
    switch (step.type) {
      case 'message':
        return 'MSG';
      case 'question':
        return 'QUESTION';
      case 'condition':
        return 'COND';
      case 'webservice':
        return 'WS';
      case 'end':
        return 'END';
      default:
        return '?';
    }
  }
}
