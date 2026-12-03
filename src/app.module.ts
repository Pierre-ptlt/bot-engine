import { Module } from '@nestjs/common';
import { ConversationController } from './conversation/conversation.controller';
import { EngineService } from './engine/engine.service';
import { SessionStore } from './engine/session.store';
import { FlowLoader } from './flow/flow.loader';
import { StepsModule } from './steps/steps.module';

@Module({
  imports: [StepsModule],
  controllers: [ConversationController],
  providers: [FlowLoader, SessionStore, EngineService],
  exports: [EngineService, SessionStore],
})
export class AppModule {}
