import { Injectable } from '@nestjs/common';
import { MASKING_RULES, MaskingRule } from './masking-rules';

/** Masque les IBAN, numéros de carte et téléphones dans un texte ou une structure de données. */
@Injectable()
export class SensitiveDataMasker {
  private readonly rules: MaskingRule[] = MASKING_RULES;

  maskText(text: string): string {
    return this.rules.reduce(
      (current, rule) => current.replace(rule.pattern, (match) => rule.mask(match) ?? match),
      text,
    );
  }

  /** Renvoie une copie où toutes les chaînes (même imbriquées) sont masquées ; l'original n'est pas modifié. */
  maskDeep<T>(value: T): T {
    if (typeof value === 'string') return this.maskText(value) as T;
    if (Array.isArray(value)) return value.map((v) => this.maskDeep(v)) as T;
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, this.maskDeep(v)])) as T;
    }
    return value;
  }
}
