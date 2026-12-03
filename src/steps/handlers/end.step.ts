import { Injectable } from '@nestjs/common';
import { StepConfig } from '../../flow/flow.types';
import { StepContext, StepHandler, StepResult, endConversation } from '../step-handler';

export interface EndStepConfig extends StepConfig {
  type: 'end';
  text?: string;
}

/** Envoie un éventuel dernier message et termine la conversation. */
@Injectable()
export class EndStep implements StepHandler<EndStepConfig> {
  readonly type = 'end';

  validate(): void {
    // Aucun champ obligatoire.
  }

  async execute(step: EndStepConfig, ctx: StepContext): Promise<StepResult> {
    if (step.text) {
      ctx.say(ctx.render(step.text));
    }
    return endConversation();
  }
}
