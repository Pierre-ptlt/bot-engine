import { SensitiveDataMasker } from '../src/privacy/sensitive-data.masker';
import { buildEngine } from './helpers';

const masker = new SensitiveDataMasker();
const mask = (text: string) => masker.maskText(text);

describe('SensitiveDataMasker', () => {
  describe('IBAN', () => {
    it.each([
      ['FR76 3000 6000 0112 3456 7890 189', 'FR76 **** **** **** **** ***0 189'],
      ['FR7630006000011234567890189', 'FR76*******************0189'],
      ['fr76 3000 6000 0112 3456 7890 189', 'fr76 **** **** **** **** ***0 189'],
      ['DE89 3704 0044 0532 0130 00', 'DE89 **** **** **** **30 00'],
    ])('masque %s', (iban, expected) => {
      expect(mask(`mon IBAN est ${iban}, merci`)).toBe(`mon IBAN est ${expected}, merci`);
    });
  });

  describe('carte', () => {
    it.each([
      ['4111 1111 1111 1111', '**** **** **** 1111'],
      ['4111111111111111', '************1111'],
      ['5555-5555-5555-4444', '****-****-****-4444'],
    ])('masque %s', (card, expected) => {
      expect(mask(`ma carte ${card} est perdue`)).toBe(`ma carte ${expected} est perdue`);
    });

    it('masque aussi un numéro invalide (faute de frappe), par prudence', () => {
      // 4970 1012 3456 7890 ne passe pas le contrôle de Luhn.
      expect(mask('ma carte 4970 1012 3456 7890')).toBe('ma carte **** **** **** 7890');
    });
  });

  describe('téléphone', () => {
    it.each([
      ['06 12 34 56 78', '** ** ** ** 78'],
      ['0612345678', '********78'],
      ['06.12.34.56.78', '**.**.**.**.78'],
      ['01-23-45-67-89', '**-**-**-**-89'],
      ['+33 6 12 34 56 78', '+** * ** ** ** 78'],
      ['0033612345678', '***********78'],
    ])('masque %s', (phone, expected) => {
      expect(mask(`appelez le ${phone} svp`)).toBe(`appelez le ${expected} svp`);
    });
  });

  it('masque plusieurs données dans un même message', () => {
    expect(mask('carte 4111 1111 1111 1111, IBAN FR76 3000 6000 0112 3456 7890 189, tél 06 12 34 56 78')).toBe(
      'carte **** **** **** 1111, IBAN FR76 **** **** **** **** ***0 189, tél ** ** ** ** 78',
    );
  });

  it.each([
    'client C001',
    'virement de 1500 euros le 12/03/2026',
    'Votre carte Visa se terminant par 4417 est bloquée.',
    'code postal 75008',
    'prenez la RN12 vers Paris demain',
    'ref AB12 CDEF GHIJ',
  ])('laisse intact un texte sans donnée sensible : %s', (text) => {
    expect(mask(text)).toBe(text);
  });

  it('masque une structure imbriquée sans modifier l’original', () => {
    const original = { demande: 'tél 0612345678', carte: { numero: '4111111111111111', last4: '1111' }, n: 3 };

    const masked = masker.maskDeep(original);

    expect(masked).toEqual({ demande: 'tél ********78', carte: { numero: '************1111', last4: '1111' }, n: 3 });
    expect(original.demande).toBe('tél 0612345678');
  });
});

describe('masquage dans les conversations', () => {
  const SENSITIVE = "j'ai perdu ma carte 4111 1111 1111 1111, rappelez-moi au 06 12 34 56 78";

  it('n’écrit dans l’historique que des messages masqués', async () => {
    const engine = buildEngine({
      id: 'echo',
      start: 'q',
      steps: {
        q: { type: 'question', saveAs: 'demande', next: 'fin' },
        fin: { type: 'end', text: 'Vous avez dit : {{demande}}' },
      },
    });
    const { session } = await engine.startSession('echo');

    const replies = await engine.handleMessage(session.id, SENSITIVE);

    // L'utilisateur reçoit la réponse complète ; seul l'historique est masqué.
    expect(replies).toEqual([`Vous avez dit : ${SENSITIVE}`]);
    expect(session.history).toEqual([
      { from: 'user', text: "j'ai perdu ma carte **** **** **** 1111, rappelez-moi au ** ** ** ** 78" },
      { from: 'bot', text: "Vous avez dit : j'ai perdu ma carte **** **** **** 1111, rappelez-moi au ** ** ** ** 78" },
    ]);
  });

  it('garde les variables en clair pour le parcours mais les masque dans la vue exposée', async () => {
    // Sans « perdu » : le parcours va vers le transfert, sans appeler l'API banque.
    const demande = 'ma carte 4111 1111 1111 1111, rappelez-moi au 06 12 34 56 78';
    const engine = buildEngine();
    const { session } = await engine.startSession('opposition-carte');
    await engine.handleMessage(session.id, demande);

    expect(session.variables.demande).toBe(demande);
    expect(engine.getSessionView(session.id).variables.demande).toBe(
      'ma carte **** **** **** 1111, rappelez-moi au ** ** ** ** 78',
    );
  });
});
