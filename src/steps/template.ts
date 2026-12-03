/** Remplace chaque {{nom}} par la variable correspondante (chaîne vide si absente). */
export function renderTemplate(template: string, variables: Record<string, any>): string {
  return template.replace(/\{\{(.*?)\}\}/g, (_match, key: string) => variables[key.trim()] || '');
}
