import { AddressInfo } from 'net';
import { createServer, Server } from 'http';
import { HttpClient, HttpError, RetryPolicy, isValidRetryCondition } from '../src/clients/http.client';

/**
 * Tests contre un vrai serveur HTTP local : chaque requête consomme la
 * prochaine réponse programmée (code, corps, délai avant de répondre).
 */
type Planned = { status?: number; body?: string; delayMs?: number };

let server: Server;
let baseUrl: string;
let planned: Planned[] = [];
let requests = 0;

beforeAll(async () => {
  server = createServer((req, res) => {
    requests++;
    const { status = 200, body = '{"ok":true}', delayMs = 0 } = planned.shift() ?? {};
    setTimeout(() => {
      if (res.destroyed) return;
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(body);
    }, delayMs);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  planned = [];
  requests = 0;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

const retry = (overrides: Partial<RetryPolicy> = {}): RetryPolicy => ({
  maxAttempts: 3,
  delayMs: 0,
  on: ['timeout', 'network', '5xx', 429],
  ...overrides,
});

const call = (options: { timeoutMs?: number; retry?: RetryPolicy } = {}) =>
  new HttpClient().getJson(baseUrl + '/x', { timeoutMs: options.timeoutMs ?? 1000, retry: options.retry ?? retry() });

const failure = async (promise: Promise<unknown>): Promise<HttpError> => {
  try {
    await promise;
  } catch (e) {
    return e as HttpError;
  }
  throw new Error('aurait dû échouer');
};

describe('HttpClient', () => {
  it('renvoie le JSON de la réponse', async () => {
    planned = [{ body: '{"cards":[{"last4":"4417"}]}' }];

    await expect(call()).resolves.toEqual({ cards: [{ last4: '4417' }] });
    expect(requests).toBe(1);
  });

  it('réessaie sur une erreur passagère (503) puis réussit', async () => {
    planned = [{ status: 503 }, { body: '{"ok":1}' }];

    await expect(call()).resolves.toEqual({ ok: 1 });
    expect(requests).toBe(2);
  });

  it('abandonne après le nombre maximum d’essais', async () => {
    planned = [{ status: 503 }, { status: 503 }, { status: 503 }, { body: '{}' }];

    const error = await failure(call({ retry: retry({ maxAttempts: 3 }) }));

    expect(error).toMatchObject({ kind: 'status', status: 503, attempts: 3 });
    expect(requests).toBe(3);
  });

  it('ne réessaie pas une erreur définitive (404)', async () => {
    planned = [{ status: 404 }, { body: '{}' }];

    const error = await failure(call());

    expect(error).toMatchObject({ kind: 'status', status: 404, attempts: 1 });
    expect(requests).toBe(1);
  });

  it('abandonne un essai trop lent puis réussit au suivant', async () => {
    planned = [{ delayMs: 500 }, { body: '{"ok":2}' }];

    await expect(call({ timeoutMs: 100 })).resolves.toEqual({ ok: 2 });
    expect(requests).toBe(2);
  });

  it('signale un délai dépassé quand tous les essais sont trop lents', async () => {
    planned = [{ delayMs: 500 }, { delayMs: 500 }];

    const error = await failure(call({ timeoutMs: 100, retry: retry({ maxAttempts: 2 }) }));

    expect(error).toMatchObject({ kind: 'timeout', attempts: 2 });
  });

  it('ne réessaie que sur les conditions configurées', async () => {
    planned = [{ status: 503 }, { body: '{}' }];

    const error = await failure(call({ retry: retry({ on: ['timeout', 429] }) }));

    expect(error).toMatchObject({ kind: 'status', status: 503, attempts: 1 });
  });

  it('accepte un code précis dans les conditions', async () => {
    planned = [{ status: 429 }, { body: '{"ok":3}' }];

    await expect(call({ retry: retry({ on: [429] }) })).resolves.toEqual({ ok: 3 });
  });

  it('signale une erreur réseau quand le serveur est injoignable', async () => {
    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, resolve));
    const port = (closed.address() as AddressInfo).port;
    await new Promise((resolve) => closed.close(resolve));

    const error = await failure(
      new HttpClient().getJson(`http://localhost:${port}/x`, { timeoutMs: 1000, retry: retry({ maxAttempts: 2 }) }),
    );

    expect(error).toMatchObject({ kind: 'network', attempts: 2 });
  });

  it('ne réessaie pas une réponse qui n’est pas du JSON', async () => {
    planned = [{ body: 'pas du json' }, { body: '{}' }];

    const error = await failure(call());

    expect(error).toMatchObject({ kind: 'invalid_response', attempts: 1 });
  });

  it('reconnaît les conditions valides', () => {
    expect(['timeout', 'network', '5xx', '4xx', 429, 503].every(isValidRetryCondition)).toBe(true);
    expect(['5XX', '6xx', 'slow', 42, 429.5, null].some(isValidRetryCondition)).toBe(false);
  });
});
