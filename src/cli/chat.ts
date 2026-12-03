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

  // Usage : npm run chat -- [fichier-parcours.json] [--client C111]
  const { values, positionals } = parseArgs({
    options: { client: { type: 'string', default: 'C001' } },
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

  rl.close();
  await app.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
