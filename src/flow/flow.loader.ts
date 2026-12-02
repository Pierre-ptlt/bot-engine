import { Injectable, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { Flow } from './flow.types';

export const KNOWN_TYPES = ['message', 'question', 'condition', 'webservice', 'end'];

@Injectable()
export class FlowLoader {
  flows: any = {};

  constructor() {
    const dir = process.env.FLOWS_DIR || path.join(process.cwd(), 'flows');
    fs.readdirSync(dir).forEach((f) => {
      if (f.endsWith('.json')) {
        this.register(FlowLoader.readFile(path.join(dir, f)));
      }
    });
  }

  static readFile(p: string): Flow {
    return JSON.parse(fs.readFileSync(p).toString());
  }

  register(flow: Flow) {
    for (const id in flow.steps) {
      if (KNOWN_TYPES.indexOf(flow.steps[id].type) == -1) {
        throw new Error('bad step type ' + flow.steps[id].type + ' in ' + id);
      }
    }
    this.flows[flow.id] = flow;
  }

  get(id: string): Flow {
    if (!this.flows[id]) throw new NotFoundException('flow not found');
    return this.flows[id];
  }
}
