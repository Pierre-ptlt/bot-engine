import { getPath, setPath } from '../src/steps/path';
import { renderTemplate } from '../src/steps/template';

describe('chemins', () => {
  const data = { cards: [{ last4: '4417' }, { last4: '9021' }], client: { nom: 'Léa' } };

  it('lit une valeur par chemin, avec indices de tableau', () => {
    expect(getPath(data, 'cards[1].last4')).toBe('9021');
    expect(getPath(data, 'client.nom')).toBe('Léa');
    expect(getPath(data, 'cards[0]')).toEqual({ last4: '4417' });
  });

  it('renvoie undefined si un maillon manque', () => {
    expect(getPath(data, 'cards[5].last4')).toBeUndefined();
    expect(getPath(data, 'client.nom.initiale.x')).toBeUndefined();
    expect(getPath({ cards: [] }, 'cards[0]')).toBeUndefined();
  });

  it('écrit une valeur en créant les objets intermédiaires', () => {
    const target: Record<string, any> = { carte: 'texte' };
    setPath(target, 'carte.last4', '4417');
    setPath(target, 'client.adresse.ville', 'Lyon');
    expect(target).toEqual({ carte: { last4: '4417' }, client: { adresse: { ville: 'Lyon' } } });
  });
});

describe('renderTemplate', () => {
  it('remplace les variables simples et imbriquées', () => {
    const vars = { prenom: 'Léa', carte: { last4: '4417' }, solde: 0 };
    expect(renderTemplate('{{prenom}}, carte {{ carte.last4 }}, solde {{solde}}', vars)).toBe(
      'Léa, carte 4417, solde 0',
    );
  });

  it('remplace une variable absente par une chaîne vide', () => {
    expect(renderTemplate('[{{absent}}] [{{carte.absent}}]', { carte: {} })).toBe('[] []');
  });
});
