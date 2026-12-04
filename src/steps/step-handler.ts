import { StepConfig } from '../flow/flow.types';

/**
 * Ce qu'une étape renvoie au moteur une fois exécutée.
 * - goto : continuer vers l'étape `next`
 * - wait : mettre la conversation en pause jusqu'au prochain message utilisateur
 * - end  : terminer la conversation
 */
export type StepResult = { kind: 'goto'; next: string } | { kind: 'wait' } | { kind: 'end' };

export const goTo = (next: string): StepResult => ({ kind: 'goto', next });
export const waitForAnswer = (): StepResult => ({ kind: 'wait' });
export const endConversation = (): StepResult => ({ kind: 'end' });

/** Ce que le moteur met à disposition d'une étape pendant son exécution. */
export interface StepContext {
  /** Variables de la conversation, lisibles et modifiables. */
  variables: Record<string, any>;
  /** Envoie un message à l'utilisateur. */
  say(text: string): void;
  /** Remplace les {{variables}} d'un texte. */
  render(template: string): string;
}

/**
 * Un type d'étape. Pour en ajouter un : créer une classe qui implémente cette
 * interface et l'ajouter à STEP_HANDLER_CLASSES (steps.module.ts).
 */
export interface StepHandler<C extends StepConfig = StepConfig> {
  /** Valeur du champ "type" dans le JSON du parcours. */
  readonly type: string;

  /** Vérifie la configuration de l'étape au chargement du parcours ; lève une erreur si elle est invalide. */
  validate(step: StepConfig, stepId: string): void;

  /** Exécute l'étape. */
  execute(step: C, ctx: StepContext): Promise<StepResult>;

  /**
   * Reçoit la réponse de l'utilisateur, pour les étapes qui ont renvoyé `wait`.
   * Le moteur l'appelle au message suivant, sur la même étape.
   */
  onAnswer?(step: C, ctx: StepContext, answer: string): Promise<StepResult>;
}

/** Token d'injection NestJS : la liste de tous les types d'étapes enregistrés. */
export const STEP_HANDLERS = Symbol('STEP_HANDLERS');

/** Aide à la validation : vérifie qu'un champ est une chaîne non vide. */
export function requireString(step: StepConfig, field: string, stepId: string): void {
  const value = step[field];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`étape "${stepId}" (${step.type}) : le champ "${field}" est obligatoire`);
  }
}
