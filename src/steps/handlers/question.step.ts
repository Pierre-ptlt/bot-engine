import { Injectable } from '@nestjs/common';
import { LlmClient } from '../../clients/llm.client';
import { StepConfig } from '../../flow/flow.types';
import { StepContext, StepHandler, StepResult, goTo, requireString, waitForAnswer } from '../step-handler';

export interface QuestionStepConfig extends StepConfig {
  type: 'question';
  prompt?: string;
  saveAs: string;
  detectIntent?: boolean;
  next: string;
}

/**
 * Attend la réponse de l'utilisateur et la range dans `saveAs`.
 * Avec `detectIntent`, demande aussi au LLM l'intention, rangée dans `intent`.
 */
@Injectable()
export class QuestionStep implements StepHandler<QuestionStepConfig> {
  readonly type = 'question';

  constructor(private readonly llm: LlmClient) {}

  validate(step: StepConfig, stepId: string): void {
    requireString(step, 'saveAs', stepId);
    requireString(step, 'next', stepId);
  }

  async execute(step: QuestionStepConfig, ctx: StepContext): Promise<StepResult> {
    if (step.prompt) {
      ctx.say(ctx.render(step.prompt));
    }
    return waitForAnswer();
  }

  async onAnswer(step: QuestionStepConfig, ctx: StepContext, answer: string): Promise<StepResult> {
    ctx.variables[step.saveAs] = answer;
    if (step.detectIntent) {
      ctx.variables['intent'] = await this.llm.detectIntent(answer);
    }
    return goTo(step.next);
  }
}
