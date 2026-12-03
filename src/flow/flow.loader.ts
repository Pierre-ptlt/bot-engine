import { Injectable, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { StepRegistry } from '../steps/step-registry';
import { Flow } from './flow.types';

@Injectable()
export class FlowLoader {
  flows: any = {};

  constructor(private readonly steps: StepRegistry) {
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
      this.steps.validate(flow.steps[id], id);
    }
    this.flows[flow.id] = flow;
  }

  get(id: string): Flow {
    if (!this.flows[id]) throw new NotFoundException('flow not found');
    return this.flows[id];
  }
}
