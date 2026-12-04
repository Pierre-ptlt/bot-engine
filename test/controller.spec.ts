import { BadRequestException } from '@nestjs/common';
import { ConversationController } from '../src/conversation/conversation.controller';
import { SessionStore } from '../src/engine/session.store';
import { buildEngine } from './helpers';

describe('ConversationController', () => {
  async function startConversation() {
    const engine = buildEngine();
    const controller = new ConversationController(engine, new SessionStore());
    const { sessionId } = await controller.create({ flowId: 'opposition-carte' });
    return { controller, sessionId };
  }

  it.each([[{}], [{ text: 42 }], [{ text: null }], [undefined]])(
    'refuse un message sans texte (%j) par une erreur 400',
    async (body) => {
      const { controller, sessionId } = await startConversation();

      await expect(controller.message(sessionId, body)).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('laisse la conversation utilisable après un message refusé', async () => {
    const { controller, sessionId } = await startConversation();
    await controller.message(sessionId, {}).catch(() => undefined);

    await expect(controller.message(sessionId, { text: 'mon solde' })).resolves.toEqual({
      replies: ['Je vous transfère à un conseiller.'],
      ended: true,
    });
  });
});
