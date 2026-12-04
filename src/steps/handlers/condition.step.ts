import { Injectable } from '@nestjs/common';
import { StepConfig } from '../../flow/flow.types';
import { getPath } from '../path';
import { StepContext, StepHandler, StepResult, goTo, requireString } from '../step-handler';

export interface ConditionStepConfig extends StepConfig {
  type: 'condition';
  variable: string;
  equals?: unknown;
  then: string;
  else: string;
}

/** Va vers `then` si la variable (chemin possible : "carte.status") vaut `equals`, sinon vers `else`. */
@Injectable()
export class ConditionStep implements StepHandler<ConditionStepConfig> {
  readonly type = 'condition';

  validate(step: StepConfig, stepId: string): void {
    requireString(step, 'variable', stepId);
    requireString(step, 'then', stepId);
    requireString(step, 'else', stepId);
  }

  async execute(step: ConditionStepConfig, ctx: StepContext): Promise<StepResult> {
    // Égalité non stricte conservée du moteur d'origine ("1" == 1).
    return goTo(getPath(ctx.variables, step.variable) == step.equals ? step.then : step.else);
  }
}
