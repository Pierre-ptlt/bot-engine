import { Injectable } from '@nestjs/common';
import { StepConfig } from '../../flow/flow.types';
import { StepContext, StepHandler, StepResult, goTo, requireString } from '../step-handler';

export interface MessageStepConfig extends StepConfig {
  type: 'message';
  text: string;
  next: string;
}

/** Envoie un texte (avec {{variables}}) puis passe à l'étape suivante. */
@Injectable()
export class MessageStep implements StepHandler<MessageStepConfig> {
  readonly type = 'message';

  validate(step: StepConfig, stepId: string): void {
    requireString(step, 'text', stepId);
    requireString(step, 'next', stepId);
  }

  async execute(step: MessageStepConfig, ctx: StepContext): Promise<StepResult> {
    ctx.say(ctx.render(step.text));
    return goTo(step.next);
  }
}
