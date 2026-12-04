import { Injectable } from '@nestjs/common';

/**
 * Condition de nouvelle tentative :
 * - "timeout" : délai maximum dépassé
 * - "network" : erreur réseau (connexion refusée, DNS…)
 * - un code HTTP précis, ex. 429
 * - une famille de codes, ex. "5xx"
 */
export type RetryCondition = 'timeout' | 'network' | number | string;

export interface RetryPolicy {
  /** Nombre total d'essais, premier appel compris (1 = pas de nouvelle tentative). */
  maxAttempts: number;
  /** Pause entre deux essais, en millisecondes. */
  delayMs: number;
  /** Erreurs qui justifient un nouvel essai ; les autres échouent tout de suite. */
  on: RetryCondition[];
}

export interface HttpRequestOptions {
  timeoutMs: number;
  retry: RetryPolicy;
}

export type HttpErrorKind = 'timeout' | 'network' | 'status' | 'invalid_response';

export class HttpError extends Error {
  attempts = 1;

  constructor(
    readonly kind: HttpErrorKind,
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Vérifie qu'une condition de nouvelle tentative est reconnue. */
export function isValidRetryCondition(condition: unknown): boolean {
  if (condition === 'timeout' || condition === 'network') return true;
  if (typeof condition === 'number') return Number.isInteger(condition) && condition >= 100 && condition <= 599;
  return typeof condition === 'string' && /^[1-5]xx$/.test(condition);
}

export function shouldRetry(error: HttpError, conditions: RetryCondition[]): boolean {
  switch (error.kind) {
    case 'timeout':
    case 'network':
      return conditions.includes(error.kind);
    case 'status':
      return conditions.includes(error.status!) || conditions.includes(`${Math.floor(error.status! / 100)}xx`);
    default:
      return false; // réponse illisible : réessayer ne changera rien
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Client HTTP avec délai maximum par essai et nouvelles tentatives sur erreur passagère. */
@Injectable()
export class HttpClient {
  async getJson(url: string, options: HttpRequestOptions): Promise<unknown> {
    const { timeoutMs, retry } = options;
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.attempt(url, timeoutMs);
      } catch (e) {
        const error = e as HttpError;
        error.attempts = attempt;
        if (attempt >= retry.maxAttempts || !shouldRetry(error, retry.on)) throw error;
        console.warn(
          `[http] ${url} : essai ${attempt}/${retry.maxAttempts} échoué (${error.message}), ` +
            `nouvel essai dans ${retry.delayMs} ms`,
        );
        await sleep(retry.delayMs);
      }
    }
  }

  private async attempt(url: string, timeoutMs: number): Promise<unknown> {
    // Le signal couvre tout l'essai : connexion, en-têtes et lecture du corps.
    const signal = AbortSignal.timeout(timeoutMs);
    let response: Response;
    try {
      response = await fetch(url, { signal });
    } catch (e) {
      throw this.transportError(e, timeoutMs);
    }

    if (!response.ok) {
      await response.body?.cancel();
      throw new HttpError('status', `HTTP ${response.status}`, response.status);
    }

    try {
      return await response.json();
    } catch (e) {
      if (signal.aborted) throw this.transportError(e, timeoutMs);
      throw new HttpError('invalid_response', 'réponse JSON invalide');
    }
  }

  private transportError(e: unknown, timeoutMs: number): HttpError {
    const name = (e as Error)?.name;
    if (name === 'TimeoutError' || name === 'AbortError') {
      return new HttpError('timeout', `délai de ${timeoutMs} ms dépassé`);
    }
    return new HttpError('network', `erreur réseau : ${(e as Error)?.message}`);
  }
}
