import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import * as readline from 'readline/promises';
import { parseArgs } from 'util';
import { AppModule } from '../app.module';
import { EngineService } from '../engine/engine.service';
import { FlowLoader } from '../flow/flow.loader';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const engine = app.get(EngineService);

  // Usage : npm run chat -- [fichier-parcours.json] [--client C111] [--historique]
  const { values, positionals } = parseArgs({
    options: {
      client: { type: 'string', default: 'C001' },
      // Affiche en fin de conversation ce que renvoie GET /sessions/:id (historique et variables).
      historique: { type: 'boolean', default: false },
    },
    allowPositionals: true,
  });

  let flowId = 'opposition-carte';
  if (positionals[0]) {
    const flow = FlowLoader.readFile(positionals[0]);
    app.get(FlowLoader).register(flow);
    flowId = flow.id;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const res = await engine.startSession(flowId, { customerId: values.client });
  res.replies.forEach((r) => console.log('Bot : ' + r));

  while (res.session.currentStep != null) {
    const text = await rl.question('Vous : ');
    const replies = await engine.handleMessage(res.session.id, text);
    replies.forEach((r) => console.log('Bot : ' + r));
  }

  if (values.historique) {
    const { history, variables } = engine.getSessionView(res.session.id);
    console.log('\n--- Session (telle que renvoyée par GET /sessions/:id) ---');
    console.log(JSON.stringify({ variables, history }, null, 2));
  }

  rl.close();
  await app.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
