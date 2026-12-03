import { createServer, IncomingMessage, ServerResponse } from 'http';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const between = (min: number, max: number) => Math.round(min + Math.random() * (max - min));

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<string> {
  let data = '';
  for await (const chunk of req) data += chunk;
  return data;
}
const INTENTS: { intent: string; keywords: RegExp }[] = [
  { intent: 'perte_carte', keywords: /perd|perte|vol|bloqu|opposition/i },
  { intent: 'solde', keywords: /solde|combien|compte/i },
];

createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/intent') {
    const { text = '' } = JSON.parse((await readBody(req)) || '{}') as { text?: string };
    await sleep(between(200, 1200));
    const intent = INTENTS.find((i) => i.keywords.test(text))?.intent ?? 'autre';
    console.log(`[llm]  "${text}" → ${intent}`);
    return json(res, 200, { intent });
  }
  json(res, 404, { error: 'not_found' });
}).listen(4001, () => console.log('LLM simulé      http://localhost:4001'));
const CUSTOMERS: Record<string, { cards: { last4: string; type: string; status: string }[] }> = {
  C001: { cards: [{ last4: '4417', type: 'Visa', status: 'active' }] },
  C002: {
    cards: [
      { last4: '9021', type: 'Mastercard', status: 'active' },
      { last4: '1180', type: 'Visa', status: 'blocked' },
    ],
  },
};

const stable = process.env.BANK_MODE === 'stable';

/**
 * Clients de test au comportement forcé (indépendant de BANK_MODE), pour
 * reproduire chaque cas à la main. Ils répondent avec une carte Visa 4417.
 */
const SLOW_MS = 8000;
const FORCED: Record<string, { label: string; failNext?: boolean }> = {
  C111: { label: 'toujours lent (8 s) puis 200 → délai maximum dépassé' },
  C222: { label: 'toujours 503 → erreur passagère qui ne passe jamais' },
  C333: { label: '503 puis 200 (en alternance) → réussit à la 2e tentative' },
  C444: { label: 'lent (8 s) puis 200 rapide (en alternance) → réussit après un délai dépassé' },
  C555: { label: '200 sans aucune carte → extraction impossible' },
};
const FORCED_CARDS = { cards: [{ last4: '4417', type: 'Visa', status: 'active' }] };

/** Renvoie true si la réponse a été gérée par un client de test forcé. */
async function handleForced(id: string, url: string, res: ServerResponse): Promise<boolean> {
  const forced = FORCED[id];
  if (!forced) return false;

  // C333 et C444 alternent : un appel sur deux échoue (en commençant par un échec).
  const failThisTime = forced.failNext !== false;
  forced.failNext = !failThisTime;

  if (id === 'C222' || (id === 'C333' && failThisTime)) {
    console.log(`[bank] ${url} → 503 (forcé)`);
    json(res, 503, { error: 'service_unavailable' });
  } else if (id === 'C111' || (id === 'C444' && failThisTime)) {
    console.log(`[bank] ${url} → lent ${SLOW_MS} ms… (forcé)`);
    await sleep(SLOW_MS);
    console.log(`[bank] ${url} → 200 après ${SLOW_MS} ms (forcé)`);
    json(res, 200, FORCED_CARDS);
  } else if (id === 'C555') {
    console.log(`[bank] ${url} → 200 sans carte (forcé)`);
    json(res, 200, { cards: [] });
  } else {
    console.log(`[bank] ${url} → 200 (forcé)`);
    json(res, 200, FORCED_CARDS);
  }
  return true;
}

createServer(async (req, res) => {
  const match = req.method === 'GET' ? req.url?.match(/^\/customers\/([^/]+)\/cards$/) : null;
  if (!match) return json(res, 404, { error: 'not_found' });
  if (await handleForced(match[1], req.url!, res)) return;

  const roll = Math.random();
  if (!stable && roll < 0.2) {
    await sleep(between(50, 300));
    console.log(`[bank] ${req.url} → 503`);
    return json(res, 503, { error: 'service_unavailable' });
  }
  await sleep(!stable && roll < 0.3 ? 8000 : between(100, 600));

  const customer = CUSTOMERS[match[1]];
  if (!customer) {
    console.log(`[bank] ${req.url} → 404`);
    return json(res, 404, { error: 'customer_not_found' });
  }
  console.log(`[bank] ${req.url} → 200`);
  json(res, 200, customer);
}).listen(4002, () => {
  console.log(`API banque      http://localhost:4002 (${stable ? 'stable' : 'instable'})`);
  console.log('  clients normaux : C001 (1 carte), C002 (2 cartes) ; tout autre identifiant → 404');
  for (const [id, { label }] of Object.entries(FORCED)) console.log(`  ${id} : ${label}`);
});
