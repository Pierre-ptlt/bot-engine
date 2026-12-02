import { Module } from '@nestjs/common';
import { LlmClient } from './clients/llm.client';
import { ConversationController } from './conversation/conversation.controller';
import { EngineService } from './engine/engine.service';
import { SessionStore } from './engine/session.store';
import { FlowLoader } from './flow/flow.loader';

@Module({
  controllers: [ConversationController],
  providers: [FlowLoader, SessionStore, LlmClient, EngineService],
  exports: [EngineService, SessionStore],
})
export class AppModule {}
