import { Module } from '@nestjs/common';
import { HttpClient } from '../clients/http.client';
import { LlmClient } from '../clients/llm.client';
import { ConditionStep } from './handlers/condition.step';
import { EndStep } from './handlers/end.step';
import { MessageStep } from './handlers/message.step';
import { QuestionStep } from './handlers/question.step';
import { WebserviceStep } from './handlers/webservice.step';
import { STEP_HANDLERS, StepHandler } from './step-handler';
import { StepRegistry } from './step-registry';

/** Les types d'étapes disponibles. Ajouter un type = ajouter sa classe ici. */
const STEP_HANDLER_CLASSES = [MessageStep, QuestionStep, ConditionStep, WebserviceStep, EndStep];

@Module({
  providers: [
    LlmClient,
    HttpClient,
    ...STEP_HANDLER_CLASSES,
    // Multi-provider : NestJS instancie chaque classe (avec ses dépendances)
    // puis les regroupe en une liste injectée sous le token STEP_HANDLERS.
    {
      provide: STEP_HANDLERS,
      useFactory: (...handlers: StepHandler[]) => handlers,
      inject: STEP_HANDLER_CLASSES,
    },
    StepRegistry,
  ],
  exports: [StepRegistry],
})
export class StepsModule {}
