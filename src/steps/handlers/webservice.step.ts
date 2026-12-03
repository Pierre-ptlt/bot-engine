import { Injectable } from '@nestjs/common';
import { StepConfig } from '../../flow/flow.types';
import { StepContext, StepHandler, StepResult, goTo, requireString } from '../step-handler';

export interface WebserviceStepConfig extends StepConfig {
  type: 'webservice';
  url: string;
  next: string;
}

/** Appelle une API (GET) et range la réponse brute dans `lastResponse`. Réécrite en tâche 3. */
@Injectable()
export class WebserviceStep implements StepHandler<WebserviceStepConfig> {
  readonly type = 'webservice';

  validate(step: StepConfig, stepId: string): void {
    requireString(step, 'url', stepId);
    requireString(step, 'next', stepId);
  }

  async execute(step: WebserviceStepConfig, ctx: StepContext): Promise<StepResult> {
    const response = await fetch(ctx.render(step.url));
    const data = await response.json();
    ctx.variables['lastResponse'] = JSON.stringify(data);
    return goTo(step.next);
  }
}
