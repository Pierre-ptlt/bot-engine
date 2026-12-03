import { Injectable } from '@nestjs/common';
import { HttpClient, HttpError, RetryCondition, isValidRetryCondition } from '../../clients/http.client';
import { TECHNICAL_ERROR_MESSAGE } from '../../engine/messages';
import { StepConfig } from '../../flow/flow.types';
import { getPath, setPath } from '../path';
import { StepContext, StepHandler, StepResult, endConversation, goTo, requireString } from '../step-handler';

export interface WebserviceStepConfig extends StepConfig {
  type: 'webservice';
  url: string;
  /** Délai maximum par essai, en ms. */
  timeoutMs?: number;
  retry?: {
    /** Nombre total d'essais, premier appel compris. */
    maxAttempts?: number;
    /** Pause entre deux essais, en ms. */
    delayMs?: number;
    /** Erreurs qui justifient un nouvel essai : "timeout", "network", 429, "5xx"… */
    on?: RetryCondition[];
  };
  /** Variable à remplir → chemin dans la réponse, ex. { "carte": "cards[0]" }. */
  extract?: Record<string, string>;
  next: string;
  /** Étape suivante en cas d'échec ; à défaut, la conversation se termine sur un message d'erreur. */
  onError?: string;
}

export const WEBSERVICE_DEFAULTS = {
  timeoutMs: 5000,
  maxAttempts: 3,
  delayMs: 300,
  retryOn: ['timeout', 'network', '5xx', 429] as RetryCondition[],
};

/**
 * Appelle une API (GET), avec délai maximum et nouvelles tentatives sur erreur
 * passagère, puis range les valeurs demandées de la réponse dans des variables.
 * En cas d'échec (erreur définitive, essais épuisés ou valeur introuvable dans
 * la réponse), va vers `onError`.
 */
@Injectable()
export class WebserviceStep implements StepHandler<WebserviceStepConfig> {
  readonly type = 'webservice';

  constructor(private readonly http: HttpClient) {}

  validate(step: StepConfig, stepId: string): void {
    requireString(step, 'url', stepId);
    requireString(step, 'next', stepId);
    if (step.onError !== undefined) requireString(step, 'onError', stepId);

    const errors = [
      ...(step.timeoutMs !== undefined && !isPositiveInteger(step.timeoutMs)
        ? ['"timeoutMs" doit être un entier positif']
        : []),
      ...(step.retry !== undefined ? retryErrors(step.retry) : []),
      ...(step.extract !== undefined ? extractErrors(step.extract) : []),
    ];
    if (errors.length > 0) {
      throw new Error(`étape "${stepId}" (webservice) : ${errors.join(' ; ')}`);
    }
  }

  async execute(step: WebserviceStepConfig, ctx: StepContext): Promise<StepResult> {
    const url = ctx.render(step.url);
    let data: unknown;
    try {
      data = await this.http.getJson(url, {
        timeoutMs: step.timeoutMs ?? WEBSERVICE_DEFAULTS.timeoutMs,
        retry: {
          maxAttempts: step.retry?.maxAttempts ?? WEBSERVICE_DEFAULTS.maxAttempts,
          delayMs: step.retry?.delayMs ?? WEBSERVICE_DEFAULTS.delayMs,
          on: step.retry?.on ?? WEBSERVICE_DEFAULTS.retryOn,
        },
      });
    } catch (e) {
      const error = e as HttpError;
      return this.fail(step, ctx, `${url} : ${error.message} (après ${error.attempts ?? 1} essai(s))`);
    }

    // On lit toutes les valeurs avant d'écrire : en cas de valeur manquante,
    // aucune variable n'est modifiée.
    const extracted: [string, unknown][] = [];
    for (const [variable, path] of Object.entries(step.extract ?? {})) {
      const value = getPath(data, path);
      if (value === undefined) {
        return this.fail(step, ctx, `${url} : "${path}" introuvable dans la réponse`);
      }
      extracted.push([variable, value]);
    }
    extracted.forEach(([variable, value]) => setPath(ctx.variables, variable, value));
    return goTo(step.next);
  }

  private fail(step: WebserviceStepConfig, ctx: StepContext, reason: string): StepResult {
    console.error(`[webservice] échec : ${reason}`);
    if (step.onError) return goTo(step.onError);
    ctx.say(TECHNICAL_ERROR_MESSAGE);
    return endConversation();
  }
}

function isPositiveInteger(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) > 0;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function retryErrors(retry: unknown): string[] {
  if (!isObject(retry)) return ['"retry" doit être un objet'];
  const errors: string[] = [];
  if (retry.maxAttempts !== undefined && !isPositiveInteger(retry.maxAttempts)) {
    errors.push('"retry.maxAttempts" doit être un entier positif');
  }
  if (retry.delayMs !== undefined && !(Number.isInteger(retry.delayMs) && (retry.delayMs as number) >= 0)) {
    errors.push('"retry.delayMs" doit être un entier positif ou nul');
  }
  if (retry.on !== undefined) {
    if (Array.isArray(retry.on)) {
      const invalid = retry.on.filter((c) => !isValidRetryCondition(c));
      if (invalid.length > 0) {
        errors.push(
          `"retry.on" contient des conditions inconnues : ${JSON.stringify(invalid)} ` +
            `(attendu : "timeout", "network", un code HTTP ou une famille comme "5xx")`,
        );
      }
    } else {
      errors.push('"retry.on" doit être une liste');
    }
  }
  return errors;
}

function extractErrors(extract: unknown): string[] {
  if (!isObject(extract)) return ['"extract" doit être un objet { variable: chemin }'];
  return Object.entries(extract)
    .filter(([, path]) => typeof path !== 'string' || path.length === 0)
    .map(([variable]) => `"extract.${variable}" doit être un chemin non vide`);
}
