import { BadRequestException, Body, Controller, Get, Param, Post } from '@nestjs/common';
import { EngineService } from '../engine/engine.service';
import { SessionStore } from '../engine/session.store';

@Controller('sessions')
export class ConversationController {
  constructor(
    private engine: EngineService,
    private store: SessionStore,
  ) {}

  @Post()
  async create(@Body() body: any) {
    const res = await this.engine.startSession(body.flowId, body.variables);
    return { sessionId: res.session.id, replies: res.replies, ended: res.session.currentStep == null };
  }

  @Post(':id/messages')
  async message(@Param('id') id: string, @Body() body: any) {
    if (typeof body?.text !== 'string') {
      throw new BadRequestException('le champ "text" (chaîne) est obligatoire');
    }
    const replies = await this.engine.handleMessage(id, body.text);
    return { replies: replies, ended: this.store.get(id).currentStep == null };
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.engine.getSessionView(id);
  }
}
