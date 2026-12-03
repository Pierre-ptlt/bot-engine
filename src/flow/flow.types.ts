/**
 * Une étape telle qu'écrite dans le JSON. Le moteur ne connaît que `type` ;
 * les autres champs sont propres à chaque type d'étape, qui les décrit et les
 * valide lui-même (voir src/steps/handlers).
 */
export interface StepConfig {
  type: string;
  [field: string]: unknown;
}

export interface Flow {
  id: string;
  start: string;
  steps: { [id: string]: StepConfig };
}
