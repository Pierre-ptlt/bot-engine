/**
 * Accès à une valeur par chemin, ex. "cards[0].last4" ou "carte.last4".
 * Utilisé par le template ({{carte.last4}}), la condition et l'extraction du webservice.
 */

function toKeys(path: string): string[] {
  return path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
}

/** Lit la valeur au chemin donné ; undefined si un maillon manque. */
export function getPath(source: unknown, path: string): unknown {
  let current: any = source;
  for (const key of toKeys(path)) {
    if (current == null || typeof current !== 'object') return undefined;
    current = current[key];
  }
  return current;
}

/** Écrit la valeur au chemin donné, en créant les objets intermédiaires manquants. */
export function setPath(target: Record<string, any>, path: string, value: unknown): void {
  const keys = toKeys(path);
  const last = keys.pop();
  if (last === undefined) throw new Error(`chemin vide`);
  let current = target;
  for (const key of keys) {
    if (current[key] == null || typeof current[key] !== 'object') current[key] = {};
    current = current[key];
  }
  current[last] = value;
}
