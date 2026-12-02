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

createServer(async (req, res) => {
  const match = req.method === 'GET' ? req.url?.match(/^\/customers\/([^/]+)\/cards$/) : null;
  if (!match) return json(res, 404, { error: 'not_found' });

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
}).listen(4002, () => console.log('API banque      http://localhost:4002'));
