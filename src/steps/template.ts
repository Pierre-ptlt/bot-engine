import { getPath } from './path';

/**
 * Remplace chaque {{chemin}} par la valeur correspondante dans les variables,
 * ex. {{prenom}} ou {{carte.last4}}. Chaîne vide si la valeur est absente.
 */
export function renderTemplate(template: string, variables: Record<string, any>): string {
  return template.replace(/\{\{([^}]*)\}\}/g, (_match, path: string) => formatValue(getPath(variables, path)));
}

function formatValue(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
