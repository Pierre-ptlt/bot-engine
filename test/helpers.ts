import { join } from 'path';
import { HttpClient } from '../src/clients/http.client';
import { LlmClient } from '../src/clients/llm.client';
import { EngineService } from '../src/engine/engine.service';
import { SessionQueue } from '../src/engine/session.queue';
import { SessionStore } from '../src/engine/session.store';
import { FlowLoader } from '../src/flow/flow.loader';
import { Flow } from '../src/flow/flow.types';
import { SensitiveDataMasker } from '../src/privacy/sensitive-data.masker';
import { ConditionStep } from '../src/steps/handlers/condition.step';
import { EndStep } from '../src/steps/handlers/end.step';
import { MessageStep } from '../src/steps/handlers/message.step';
import { QuestionStep } from '../src/steps/handlers/question.step';
import { WebserviceStep } from '../src/steps/handlers/webservice.step';
import { StepHandler } from '../src/steps/step-handler';
import { StepRegistry } from '../src/steps/step-registry';

process.env.FLOWS_DIR = join(__dirname, '..', 'flows');

export class FakeLlm extends LlmClient {
  async detectIntent(text: string): Promise<string> {
    return /perdu/i.test(text) ? 'perte_carte' : 'autre';
  }
}

/** Les types d'étapes standard ; `http` permet de remplacer le client HTTP par un faux. */
export function defaultHandlers(http: HttpClient = new HttpClient()): StepHandler[] {
  return [new MessageStep(), new QuestionStep(new FakeLlm()), new ConditionStep(), new WebserviceStep(http), new EndStep()];
}

/** Construit le moteur à la main (sans NestJS), avec les parcours de flows/ et ceux passés en argument. */
export function buildEngineWith(handlers: StepHandler[], ...flows: Flow[]) {
  const registry = new StepRegistry(handlers);
  const loader = new FlowLoader(registry);
  flows.forEach((f) => loader.register(f));
  return new EngineService(loader, new SessionStore(), registry, new SensitiveDataMasker(), new SessionQueue());
}

export function buildEngine(...flows: Flow[]) {
  return buildEngineWith(defaultHandlers(), ...flows);
}
