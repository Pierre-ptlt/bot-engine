import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';

export interface Session {
  id: string;
  flowId: string;
  currentStep: string | null;
  waitingForAnswer: boolean;
  variables: any;
  history: any[];
}

const sessions: { [id: string]: Session } = {};

@Injectable()
export class SessionStore {
  create(flowId: string, start: string, vars: any = {}): Session {
    const id = randomUUID();
    sessions[id] = {
      id: id,
      flowId: flowId,
      currentStep: start,
      waitingForAnswer: false,
      variables: Object.assign({}, vars),
      history: [],
    };
    return sessions[id];
  }

  get(id: string): Session {
    const s = sessions[id];
    if (!s) throw new NotFoundException('session not found');
    return s;
  }
}
