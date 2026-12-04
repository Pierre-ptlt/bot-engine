import { Module } from '@nestjs/common';
import { ConversationController } from './conversation/conversation.controller';
import { EngineService } from './engine/engine.service';
import { SessionQueue } from './engine/session.queue';
import { SessionStore } from './engine/session.store';
import { FlowLoader } from './flow/flow.loader';
import { SensitiveDataMasker } from './privacy/sensitive-data.masker';
import { StepsModule } from './steps/steps.module';

@Module({
  imports: [StepsModule],
  controllers: [ConversationController],
  providers: [FlowLoader, SessionStore, SessionQueue, SensitiveDataMasker, EngineService],
  exports: [EngineService, SessionStore],
})
export class AppModule {}
