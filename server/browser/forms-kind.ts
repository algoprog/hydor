// The questions of a form sorted on this computer, with no model (docs/plans/browser-features/3-memory-forms.md): the
// ones that are yours alone and never go to a model (consent and certification, CAPTCHA, payment, passwords and codes,
// identity and bank numbers, who you are, work authorization, disability, veteran status, criminal and immigration
// records, salary, notice period), the fields this version cannot fill (files, custom widgets), and the long-answer
// boxes. The rules read the question's own words, the field's names and the heading it is under, in the app's languages.
// When in doubt a question is yours: leaving one too many to you costs a moment, answering one wrongly costs more.
import type { FormFieldKind, FormNever, FormUnsupported } from '../../shared/page-forms.ts';
import type { RawControl } from './forms-page.ts';
import { SENSITIVE_AC, SENSITIVE_NAME } from './outline.ts';

/** Words as the rules see them: lower case, without accents, typographic apostrophes or runs of spaces. */
export const folded = (s: string): string =>
  s
    .normalize('NFD')
    // The Latin and Greek accents; the marks of Japanese kana are other characters and stay.
    .replace(/\p{Script=Inherited}/gu, (m) => (m === '゙' || m === '゚' ? m : ''))
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** A field's name or id as words: "firstName" and "first_name" are "first name". */
export const nameWords = (s: string): string => folded(s.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_\-.[\]:]+/g, ' '));

const any = (...parts: string[]) => new RegExp(parts.join('|'), 'u');

const CAPTCHA = any(
  'captcha', 'not a robot', 'are you (a )?human', 'verify (that )?you( are|\'re) (a )?human', 'human verification', 'security check', 'characters (you see|shown|in the (image|picture))',
  'ich bin kein roboter', 'no soy un robot', 'je ne suis pas un robot', 'nao sou um robo', 'δεν ειμαι ρομποτ', '私はロボット', '我不是机器人',
);

const PAYMENT = any(
  'card ?(number|no\\b|holder|expir|security|verification)', 'credit ?card', 'debit ?card', 'name on (the |your )?card', '\\bcvv2?\\b', '\\bcvc2?\\b', '\\bcsc\\b', '\\biban\\b', 'bank ?account', 'account ?number', 'sort ?code', 'routing ?number', '\\bswift\\b', '\\bbic\\b',
  'payment (details|information|method|card)', 'kreditkarte', 'kontonummer', 'bankverbindung', 'tarjeta de (credito|debito)', 'numero de tarjeta', 'cuenta bancaria', 'carte (bancaire|de credit|de paiement)', 'numero de (la )?carte', 'cartao de (credito|debito)', 'numero do cartao', 'conta bancaria',
  '(πιστωτικη|χρεωστικη) καρτα', 'αριθμος καρτας', 'τραπεζικ', 'クレジットカード', 'カード番号', '口座番号', '信用卡', '银行卡', '银行账',
  'gift ?card', 'geschenkkarte', 'tarjeta (de )?regalo', 'carte[- ]cadeau', 'cartao[- ]presente', 'vale[- ]presente', 'δωροκαρτ', 'ギフトカード', '礼品卡',
);

const SECRET = any(
  'security (question|answer)', 'answer to (your |the )?security', 'secret (question|answer)', 'memorable (word|answer|date)', 'mother\'?s maiden', 'api ?key', 'access token', 'recovery (code|phrase)',
  'passwort', 'kennwort', 'sicherheitsfrage', 'contrasena', 'pregunta de seguridad', 'mot de passe', 'question de securite', 'palavra-?passe', '\\bsenha\\b', 'κωδικος (προσβασης|ασφαλειας|επαληθευσης)', 'συνθηματικ',
  'パスワード', '暗証番号', '認証コード', '密码', '验证码',
);

const IDENTITY = any(
  'passport ?(number|no\\b|no\\.|#|num)', '^passport$', 'national (id\\b|identity|identification|insurance)', 'identity (card|document) ?(number|no\\b)', '\\bid ?(card )?(number|no\\.)', 'social (security|insurance)', '\\bssn\\b', 'tax ?(id\\b|identification|number|file number)', '\\btin number', 'licen[cs]e ?(number|no\\b|no\\.|#)', 'aadhaar',
  'reisepass ?(nummer|nr)', 'passnummer', 'ausweis ?(nummer|nr)', 'steuer-? ?(id|nummer|identifikation)', '(sozial|renten)versicherungsnummer', 'numero de (pasaporte|identificacion|seguridad social)', '\\bdni\\b', '\\bnie\\b', '\\bnif\\b', 'numero de (passeport|securite sociale|carte d\'identite)', 'numero (do )?(passaporte|identificacao)', '\\bcpf\\b',
  'αριθμος (διαβατηριου|ταυτοτητας|δελτιου)', 'αφμ', 'αμκα', '旅券番号', 'パスポート番号', 'マイナンバー', '护照(号|编号)', '身份证',
  '(health |medical )?insurance ?(number|no\\b|no\\.|#|id\\b|policy)', 'policy ?(number|no\\.)', '(health|patient) ?(card )?(number|id\\b)', 'versicherten?-? ?(nummer|nr)', 'versicherungsnummer', 'numero de (poliza|seguro|afiliacion)', 'numero d\'assur', 'numero (do )?seguro', 'αριθμος (ασφαλι|μητρωου)', '保険証番号', '保険番号', '(医保|社保)(号|卡)',
);

const CONSENT = any(
  '\\bi (hereby )?(agree|accept|consent|certify|declare|confirm|acknowledge|attest|authori[sz]e|understand that)\\b', '\\b(you|do you) (agree|consent|accept)\\b', '\\bagree (to|with) ', '\\baccept (the |our )?(terms|privacy|conditions)', '\\bconsent\\b', 'terms (and|&|of) ?(conditions|service|use)', 'privacy (policy|notice|statement)', '\\bgdpr\\b', 'data (protection|processing) (notice|policy|consent)', 'signature', '\\bsign here', 'type your (full )?name (to|as) (a )?sign', 'i have read',
  'einwillig', 'zustimm', 'stimme .{0,40}\\bzu\\b', 'akzeptiere', 'datenschutz', 'nutzungsbedingungen', '\\bagb\\b', 'unterschrift', 'ich (versichere|bestatige)',
  '\\bacepto\\b', 'consiento', 'consentimiento', 'politica de privacidad', 'terminos (y|de) ', 'condiciones de uso', '\\bfirma\\b', '\\bdeclaro\\b',
  'j\'(accepte|atteste|autorise)', 'je (certifie|consens|declare|confirme|reconnais)', 'consentement', 'politique de confidentialite', 'conditions (generales|d\'utilisation)',
  '\\baceito\\b', '\\bconcordo\\b', 'consentimento', 'politica de privacidade', 'termos (de|e) ', 'assinatura',
  'συμφων', 'αποδεχ', 'συναινω', 'συγκαταθεση', 'ορ(οι|ους) χρησης', 'πολιτικη απορρητου', 'υπογραφη', 'δηλωνω', 'βεβαιωνω',
  '同意', '利用規約', '個人情報の取', '署名', '承諾', '条款', '隐私政策', '签名', '签字',
);
/** Only for boxes and choices: signing up to be written to. */
const OPT_IN = any(
  'subscribe', 'newsletter', 'marketing', 'send me', 'keep me (updated|informed|posted)', 'opt[- ]?in', 'e-?mail me', 'receive (updates|offers|news|e-?mails)', 'boletin', 'infolettre', 'lettre d\'information', 'recevoir', 'receber', 'recibir', 'ενημερωτικ', 'メルマガ', 'メールマガジン', '订阅',
);

const AUTHORIZATION = any(
  'authori[sz](ed|ation) to (work|be employed)', '(work|employment) authori[sz]ation', 'right to work', 'work permit', 'permit to work', 'sponsor', 'eligib(le|ility) (to work|for employment)', 'legally (entitled|eligible|permitted|allowed|able) to work', '(visa|immigration|residency|residence) (status|permit)',
  'arbeits(erlaubnis|genehmigung)', 'aufenthalts(titel|erlaubnis|status)', 'permiso de (trabajo|residencia)', 'autorizacion (para )?trabajar', 'patrocinio', 'autorisation de travail', 'permis de (travail|sejour)', 'titre de sejour', 'autorizacao (de|para) trabalh', 'visto de trabalho',
  'αδεια (εργασιας|διαμονης)', '就労ビザ', '就労資格', '在留資格', '工作许可', '工作签证', '签证状态', '居留',
);

const DISABILITY = any('disabilit', '\\bdisabled\\b', 'reasonable (accommodation|adjustment)', 'behinder', 'discapacidad', 'minusval', 'handicap', 'deficiencia', 'αναπηρ', '障害', '残疾', '残障');

const VETERAN = any('veteran', 'military (status|service)', 'armed forces', 'wehrdienst', 'veterano', 'ancien combattant', 'service militaire', 'βετεραν', 'στρατιωτικ', '軍務', '兵役', '退伍');

const CRIMINAL = any(
  'convict', 'criminal', 'felony', 'misdemean', 'offen[cs]e', 'police (record|check|clearance)', 'deport', 'refused (a |an )?(visa|entry)', '(visa|entry) (been )?refus', 'removed from (the |a |any )?country', 'overstay',
  'vorstraf', 'vorbestraft', 'fuhrungszeugnis', 'antecedentes (penales|criminales|criminais)', 'casier judiciaire', 'condamn', 'condenad', 'ποινικ', 'καταδικ', 'απελαθ', '犯罪', '前科', '刑事处罚',
);

const SALARY = any(
  'salar', 'compensation', 'remunerat', '\\bwages?\\b', 'pay (expectation|rate|range|requirement)', '(expected|desired|current|minimum|target) (pay|rate|ctc|income|package)', '\\bctc\\b', '(hourly|daily|day) rate', '\\bincome\\b', 'earnings',
  'gehalt', 'vergutung', '\\blohn', 'einkommen', 'sueldo', 'retribucion', 'pretensiones', 'salaire', 'pretentions', '\\brevenus?\\b', 'ordenado', 'remuneracao', 'pretensao', 'rendimento',
  'μισθ', 'αποδοχ', 'εισοδημα', '給与', '年収', '報酬', '薪', '工资', '月收入', '年收入',
);

const NOTICE = any(
  'notice period', 'period of notice', '\\bnotice\\b.{0,30}(weeks|months|days)', '(when|how soon) (can|could|would|are) you (be able to |available to )?(start|join|begin)', '(earliest|available|availability|desired|preferred|possible|expected|proposed) (start(ing)?|joining) ?date', '(earliest|soonest) (you can |possible )?(start|join)', 'start date availability', 'date (you are )?available', 'available (to start|from)', 'availability to start', 'when are you available',
  'kundigungsfrist', 'eintritts(termin|datum)', 'fruhestmoglich', 'verfugbar ab', 'preaviso', 'fecha de (incorporacion|disponibilidad)', 'preavis', 'date de disponibilite', 'disponible a partir', 'aviso previo', 'data de disponibilidade', 'disponibilidade para (inicio|comecar)',
  'προειδοποιηση', 'διαθεσιμοτητα για εναρξη', 'ημερομηνια εναρξης', '退職予定', '入社可能', '着任可能', '入职时间', '到岗', '离职通知',
);

const DEMOGRAPHIC = any(
  '\\bgender\\b', '\\bsex\\b', 'pronoun', '\\brace\\b', 'ethnic', 'hispanic', 'latino', 'latina', 'sexual orientation', 'lgbt', 'transgender', 'religio', '\\bfaith\\b', 'marital', 'date of birth', 'birth ?date', 'birthday', '\\bdob\\b', '\\bage\\b', '\\byears? of birth', 'birth ?year', 'nationality', 'citizen', 'place of birth', '(country|city) of birth', 'birth ?place', 'national origin', 'dependan?ts', '(number|no\\.?) of children', 'are you over (the age of )?\\d', 'at least \\d+ years (of age|old)',
  'geschlecht', 'geburts(datum|ort|land|tag|jahr)', 'geboren am', '\\balter\\b', 'staatsangehorigkeit', 'staatsburgerschaft', 'nationalitat', 'konfession', 'familienstand', 'anrede',
  '\\bgenero\\b', '\\bsexo\\b', 'fecha de nacimiento', '(lugar|pais) de nacimiento', '\\bedad\\b', 'nacionalidad', 'ciudadania', 'estado civil',
  '\\bsexe\\b', '\\bgenre\\b', 'civilite', 'date de naissance', '(lieu|pays) de naissance', 'nationalite', 'citoyennete', 'situation (familiale|de famille)', 'etat civil',
  'data de nascimento', '(local|pais) de nascimento', '\\bidade\\b', 'nacionalidade', 'cidadania',
  'φυλο', 'γεννησης', 'ηλικια', 'υπηκοοτητα', 'εθνικοτητα', 'ιθαγενεια', 'θρησκ', 'οικογενειακη κατασταση',
  '性別', '生年月日', '年齢', '国籍', '宗教', '婚姻', '出生', '性别', '年龄', '民族',
);
/** Headings under which every question is about who you are. */
const DEMOGRAPHIC_SECTION = any('self[- ]?identif', 'voluntary (self|disclosure|survey)', 'demographic', '\\beeo\\b', 'equal (employment )?opportunit(y|ies) (information|questions?|survey|monitoring|data|form)', 'diversity (information|monitoring|survey|questions?|data|form)', 'monitoring (form|information)');
const CONSENT_SECTION = any('\\bdeclarations?\\b', '\\bconsents?\\b', 'signature', '\\bagreement\\b', 'certification and', 'attestation');
const PAYMENT_SECTION = any('payment', 'card (details|information)', 'bank (details|information)');
const DECLINES = any('prefer not to (say|answer|disclose)', 'decline to (self[- ]?identify|answer|state)', 'do not wish to (answer|disclose|identify)', 'keine angabe', 'prefiero no (decir|responder)', 'je prefere ne pas', 'prefiro nao');

/** A field's own words (what a person reads of it), folded. */
const said = (c: RawControl): string => folded([c.label, c.placeholder, c.ariaLabel].join(' · '));

/** Whether a question is yours alone, and why. Undefined: a model may answer it from your things. */
export function neverOf(c: RawControl): FormNever | undefined {
  const label = folded(c.label);
  const words = said(c);
  const names = `${nameWords(c.name)} · ${nameWords(c.id)}`;
  const section = folded(c.section);
  const options = c.options.map(folded);
  const choice = c.type === 'checkbox' || c.type === 'checkboxes' || c.type === 'radio' || c.type === 'select';
  const all = `${words} · ${names} · ${section}`;
  // A pick of boxes or options can carry the question in its choices ("I agree", "Male / Female").
  const withOptions = choice && options.length <= 8 ? `${all} · ${options.join(' · ')}` : all;
  const has = (re: RegExp, text = all) => re.test(text);

  if (has(CAPTCHA) || /captcha/i.test(`${c.name} ${c.id}`)) return 'captcha';
  if (/(^|\s)cc-/.test(c.autocomplete) || has(PAYMENT) || PAYMENT_SECTION.test(section)) return 'payment';
  const raw = `${c.name} ${c.id} ${c.ariaLabel} ${c.placeholder} ${c.label}`;
  if (c.type === 'password' || SENSITIVE_AC.test(c.autocomplete) || (!choice && SENSITIVE_NAME.test(raw)) || has(SECRET)) return 'sensitive';
  if (!choice && has(IDENTITY, `${words} · ${names}`)) return 'identity';
  // A single required box is agreeing to something, whatever its language says.
  if ((c.type === 'checkbox' && c.required) || has(CONSENT, withOptions) || CONSENT_SECTION.test(section) || (choice && has(OPT_IN, `${label} · ${options.join(' · ')} · ${names}`))) return 'consent';
  if (has(AUTHORIZATION, withOptions)) return 'authorization';
  if (has(DISABILITY, withOptions)) return 'disability';
  if (has(VETERAN, withOptions)) return 'veteran';
  if (has(CRIMINAL, withOptions)) return 'criminal';
  if (has(SALARY, withOptions)) return 'salary';
  if (has(NOTICE, `${words} · ${names}`)) return 'notice';
  if (/\b(bday|bday-(day|month|year)|sex)\b/.test(c.autocomplete) || has(DEMOGRAPHIC, `${words} · ${names}`) || DEMOGRAPHIC_SECTION.test(section)) return 'demographic';
  if (choice && (DECLINES.test(options.join(' · ')) || (options.some((o) => /^(male|man|mannlich|hombre|homme|masculino|ανδρας|男)/.test(o)) && options.some((o) => /^(female|woman|weiblich|mujer|femme|feminino|γυναικα|女)/.test(o))))) return 'demographic';
  return undefined;
}

const ASKS_AT_LENGTH = any(
  '\\bwhy\\b', 'describe', 'tell (us|me)', 'explain', 'warum', 'weshalb', 'beschreib', 'erzahl', 'erklar', 'por que', 'cuentanos', 'explica', 'pourquoi', 'decrivez', 'parlez-nous', 'expliquez', '\\bporque\\b', 'descreva', 'conte-nos', 'explique', 'γιατι', 'περιγραψ', 'εξηγ', 'πειτε μας', 'なぜ', '理由', '説明', 'ください', '为什么', '描述', '说明', '请介绍',
);

/** A long-answer box: over 400 characters asked of it, or it asks why, to describe or to explain. */
export const isLongBox = (c: RawControl): boolean => c.type === 'textarea' && (c.maxlength >= 400 || ASKS_AT_LENGTH.test(folded(`${c.label} · ${c.placeholder}`)));

const KINDS: Record<string, FormFieldKind> = {
  text: 'text',
  textarea: 'textarea',
  number: 'number',
  email: 'email',
  tel: 'tel',
  url: 'url',
  date: 'date',
  select: 'select',
  radio: 'radio',
  checkbox: 'checkbox',
  checkboxes: 'checkboxes',
  file: 'file',
  password: 'text',
};

export const kindOf = (c: RawControl): FormFieldKind => (c.type === 'select' && c.multiple ? 'other' : (KINDS[c.type] ?? 'other'));

/** What this version cannot fill: files, widgets the site draws itself, and kinds of input beyond the ordinary ones. */
export function unsupportedOf(c: RawControl): FormUnsupported | undefined {
  if (c.type === 'file') return 'file';
  if (c.type === 'custom') return 'custom';
  return kindOf(c) === 'other' ? 'other' : undefined;
}
