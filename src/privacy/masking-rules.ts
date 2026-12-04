/**
 * Règles de masquage des données sensibles. Pour masquer une nouvelle donnée,
 * ajouter une règle à MASKING_RULES. L'ordre compte : une règle s'applique sur
 * le texte déjà masqué par les précédentes (les « * » cassent les suites de
 * chiffres, ce qui évite qu'une règle morde sur une donnée déjà masquée).
 */
export interface MaskingRule {
  name: string;
  /** Doit avoir le drapeau g. */
  pattern: RegExp;
  /** Renvoie la version masquée, ou null pour laisser le texte tel quel (faux positif). */
  mask(match: string): string | null;
}

/** Remplace par « * » les caractères correspondant à `masked`, sauf les `keepStart` premiers et `keepEnd` derniers. */
function maskChars(value: string, masked: RegExp, keepStart: number, keepEnd: number): string {
  const total = [...value].filter((c) => masked.test(c)).length;
  let seen = 0;
  return [...value]
    .map((c) => {
      if (!masked.test(c)) return c; // séparateurs (espaces, tirets…) conservés
      seen++;
      return seen <= keepStart || seen > total - keepEnd ? c : '*';
    })
    .join('');
}

/** Code pays (2 lettres) + clé de contrôle (2 chiffres). */
const IBAN_PREFIX = String.raw`[A-Z]{2}\d{2}`;
/** Caractère d'un groupe d'IBAN ; le lookahead impose un chiffre parmi les 4 prochains caractères. */
const IBAN_GROUP = String.raw`(?=[A-Z]{0,3}\d)[A-Z0-9]`;

export const MASKING_RULES: MaskingRule[] = [
  {
    // IBAN, tous pays : 2 lettres, 2 chiffres de contrôle, puis des groupes de 4 (espaces facultatifs).
    // Chaque groupe doit contenir au moins un chiffre (lookahead), sinon « RN12 vers Paris »
    // serait pris pour un IBAN. On garde le code pays, la clé et les 4 derniers caractères : FR76 **** … ***0 189
    name: 'iban',
    pattern: new RegExp(String.raw`\b${IBAN_PREFIX}(?: ?${IBAN_GROUP}{4}){2,7}(?: ?${IBAN_GROUP}{1,4})?\b`, 'gi'),
    mask: (match) => maskChars(match, /[A-Z0-9]/i, 4, 4),
  },
  {
    // Téléphone français (avant les cartes : 0033 6 12 34 56 78 compte 13 chiffres) : 0X, +33 X ou 0033 X, puis 4 paires (séparateurs espace, point ou tiret).
    // On garde les 2 derniers chiffres : ** ** ** ** 78
    name: 'telephone',
    pattern: /(?:\+33|\b0033|\b0)[ .-]?[1-9](?:[ .-]?\d{2}){4}\b/g,
    mask: (match) => maskChars(match, /\d/, 0, 2),
  },
  {
    // Carte : 13 à 19 chiffres (espaces ou tirets facultatifs). Pas de contrôle de Luhn :
    // un numéro mal tapé doit être masqué aussi ; masquer à tort une longue référence
    // coûte moins cher que laisser fuiter une carte. On garde les 4 derniers : **** **** **** 1111
    name: 'carte',
    pattern: /\b\d(?:[ -]?\d){12,18}\b/g,
    mask: (match) => maskChars(match, /\d/, 0, 4),
  },
];
