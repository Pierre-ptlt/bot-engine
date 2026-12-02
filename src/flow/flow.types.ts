export interface Step {
  type: string;
  text?: string;
  next?: string;
  prompt?: string;
  saveAs?: string;
  detectIntent?: boolean;
  variable?: string;
  equals?: string;
  then?: string;
  else?: string;
  url?: string;
}

export interface Flow {
  id: string;
  start: string;
  steps: { [id: string]: Step };
}
