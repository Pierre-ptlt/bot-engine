import { Inject, Injectable } from '@nestjs/common';
import { StepConfig } from '../flow/flow.types';
import { STEP_HANDLERS, StepHandler } from './step-handler';

/** Retrouve le type d'étape (handler) correspondant au champ "type" d'une étape. */
@Injectable()
export class StepRegistry {
  private readonly handlers = new Map<string, StepHandler>();

  constructor(@Inject(STEP_HANDLERS) handlers: StepHandler[]) {
    for (const handler of handlers) {
      if (this.handlers.has(handler.type)) {
        throw new Error(`type d'étape "${handler.type}" enregistré deux fois`);
      }
      this.handlers.set(handler.type, handler);
    }
  }

  get(type: string): StepHandler {
    const handler = this.handlers.get(type);
    if (!handler) throw new Error(`type d'étape inconnu : "${type}"`);
    return handler;
  }

  /** Vérifie une étape au chargement du parcours : type connu et configuration valide. */
  validate(step: StepConfig, stepId: string): void {
    this.get(step.type).validate(step, stepId);
  }
}
