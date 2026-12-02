import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import * as readline from 'readline/promises';
import { AppModule } from '../app.module';
import { EngineService } from '../engine/engine.service';
import { FlowLoader } from '../flow/flow.loader';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const engine = app.get(EngineService);

  let flowId = 'opposition-carte';
  if (process.argv[2]) {
    const flow = FlowLoader.readFile(process.argv[2]);
    app.get(FlowLoader).register(flow);
    flowId = flow.id;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const res = await engine.startSession(flowId, { customerId: 'C001' });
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
