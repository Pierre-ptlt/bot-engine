import { HttpClient, HttpError } from '../src/clients/http.client';
import { TECHNICAL_ERROR_MESSAGE } from '../src/engine/engine.service';
import { Flow } from '../src/flow/flow.types';
import { WEBSERVICE_DEFAULTS } from '../src/steps/handlers/webservice.step';
import { buildEngine, buildEngineWith, defaultHandlers } from './helpers';

/** Moteur dont le client HTTP est remplacé par un faux contrôlé par le test. */
function engineWithFakeHttp(...flows: Flow[]) {
  const http = new HttpClient();
  const getJson = jest.spyOn(http, 'getJson');
  return { engine: buildEngineWith(defaultHandlers(http), ...flows), getJson };
}

async function declareLostCard(engine: ReturnType<typeof buildEngine>, customerId = 'C001') {
  const { session } = await engine.startSession('opposition-carte', { customerId });
  const replies = await engine.handleMessage(session.id, "j'ai perdu ma carte");
  return { session, replies };
}

const CARDS = { cards: [{ last4: '4417', type: 'Visa', status: 'active' }] };

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('étape webservice (parcours opposition-carte)', () => {
  it('appelle l’API avec la configuration du JSON et utilise les valeurs extraites', async () => {
    const { engine, getJson } = engineWithFakeHttp();
    getJson.mockResolvedValue(CARDS);

    const { session, replies } = await declareLostCard(engine);

    expect(getJson).toHaveBeenCalledWith('http://localhost:4002/customers/C001/cards', {
      timeoutMs: 2000,
      retry: { maxAttempts: 3, delayMs: 300, on: ['timeout', 'network', '5xx', 429] },
    });
    expect(replies).toEqual(['Votre carte Visa se terminant par 4417 est bloquée.', 'Merci, bonne journée.']);
    expect(session.variables.carte).toEqual(CARDS.cards[0]);
  });

  it('va vers l’étape onError quand l’appel échoue', async () => {
    const { engine, getJson } = engineWithFakeHttp();
    getJson.mockRejectedValue(new HttpError('status', 'HTTP 503', 503));

    const { session, replies } = await declareLostCard(engine);

    expect(replies).toEqual([
      'Je ne parviens pas à accéder à vos cartes pour le moment. Je vous transfère à un conseiller.',
    ]);
    expect(session.currentStep).toBeNull();
  });

  it('va vers l’étape onError quand une valeur à extraire est absente de la réponse', async () => {
    const { engine, getJson } = engineWithFakeHttp();
    getJson.mockResolvedValue({ cards: [] });

    const { session, replies } = await declareLostCard(engine);

    expect(replies).toEqual([
      'Je ne parviens pas à accéder à vos cartes pour le moment. Je vous transfère à un conseiller.',
    ]);
    expect(session.variables.carte).toBeUndefined();
  });
});

describe('étape webservice (configuration minimale)', () => {
  const minimal: Flow = {
    id: 'minimal',
    start: 'appel',
    steps: {
      appel: { type: 'webservice', url: 'http://api/{{id}}', extract: { 'client.nom': 'nom' }, next: 'fin' },
      fin: { type: 'end', text: 'Bonjour {{client.nom}}' },
    },
  };

  it('applique les valeurs par défaut et écrit dans une variable imbriquée', async () => {
    const { engine, getJson } = engineWithFakeHttp(minimal);
    getJson.mockResolvedValue({ nom: 'Léa' });

    const { replies, session } = await engine.startSession('minimal', { id: '42' });

    expect(getJson).toHaveBeenCalledWith('http://api/42', {
      timeoutMs: WEBSERVICE_DEFAULTS.timeoutMs,
      retry: {
        maxAttempts: WEBSERVICE_DEFAULTS.maxAttempts,
        delayMs: WEBSERVICE_DEFAULTS.delayMs,
        on: WEBSERVICE_DEFAULTS.retryOn,
      },
    });
    expect(replies).toEqual(['Bonjour Léa']);
    expect(session.variables.client).toEqual({ nom: 'Léa' });
  });

  it('sans onError, termine la conversation sur le message d’erreur technique', async () => {
    const { engine, getJson } = engineWithFakeHttp(minimal);
    getJson.mockRejectedValue(new HttpError('timeout', 'délai de 5000 ms dépassé'));

    const { replies, session } = await engine.startSession('minimal', { id: '42' });

    expect(replies).toEqual([TECHNICAL_ERROR_MESSAGE]);
    expect(session.currentStep).toBeNull();
  });
});

describe('étape webservice (validation au chargement)', () => {
  const flowWith = (config: Record<string, unknown>): Flow => ({
    id: 'invalide',
    start: 'appel',
    steps: { appel: { type: 'webservice', url: 'http://api', next: 'fin', ...config }, fin: { type: 'end' } },
  });

  it.each([
    [{ timeoutMs: -1 }, '"timeoutMs" doit être un entier positif'],
    [{ retry: 3 }, '"retry" doit être un objet'],
    [{ retry: { maxAttempts: 0 } }, '"retry.maxAttempts" doit être un entier positif'],
    [{ retry: { on: '5xx' } }, '"retry.on" doit être une liste'],
    [{ retry: { on: ['5xx', 'lent'] } }, '"retry.on" contient des conditions inconnues : ["lent"]'],
    [{ extract: { carte: '' } }, '"extract.carte" doit être un chemin non vide'],
    [{ onError: 42 }, 'le champ "onError" est obligatoire'],
  ])('refuse %j', (config, message) => {
    expect(() => buildEngine(flowWith(config))).toThrow(message);
  });
});
