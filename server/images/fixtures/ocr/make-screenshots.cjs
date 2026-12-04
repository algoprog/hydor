// Draws the screenshots of the text-reading evaluation set (README.md here): web pages with text written for the set, in
// English, Greek, Russian (Cyrillic) and Japanese, drawn by Electron the way a browser draws a page, in several layouts,
// fonts, sizes and light and dark themes. The text of each is known exactly (its lines, in reading order, go to
// truth.json). Run with the desktop app's Electron:
//   xvfb-run -a desktop/node_modules/.bin/electron --no-sandbox server/images/fixtures/ocr/make-screenshots.cjs <out folder>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---- the text, by language and layout ------------------------------------------------------------------------------
const PACK = {
  en: {
    A: { title: 'Why the old harbour is being rebuilt', by: 'By Maria Jensen · 12 March 2026 · 6 min read', p1: 'The city council voted on Tuesday to spend 42 million euros on the old harbour, ending a decade of argument about who should pay for it.', p2: 'Work will start in September and is expected to take three years. Fishing boats will keep using the north quay while the rest is closed to traffic.' },
    A2: { title: 'Three things to check before you buy a used bike', by: 'Posted by Tom Alvarez on 3 June 2025', p1: 'Look at the chain first. If it looks dry or rusty, the previous owner probably did not look after the rest of the bike either.', p2: 'Then squeeze both brakes hard and spin each wheel. A wheel that wobbles or a brake that feels soft can cost more to fix than the bike is worth.' },
    B: { h: 'Account settings', l1: 'Display name', v1: 'Chris Anderson', l2: 'Email address', v2: 'chris.anderson@example.com', t1: 'Send me a weekly summary', t2: 'Show my profile to other members', cancel: 'Cancel', save: 'Save changes' },
    C: { n1: 'Priya', m1: 'Are we still meeting at the station at 7:45?', m2: 'The train leaves at 8:10, so we have a little time.', n2: 'Jonas', m3: 'Yes, I will bring the tickets. Platform 4, next to the coffee stand.', time: 'Today, 7:12 AM' },
    C2: { n1: 'Support', m1: 'Hello! Your order 48213 has shipped and should arrive on Friday.', m2: 'You can follow it with the tracking number we emailed you.', n2: 'Sam', m3: 'Great, thank you. Can I change the delivery address now?', time: 'Yesterday, 4:30 PM' },
    D: { rows: [['Elena Rossi', 'Quarterly report draft', 'Hi all, attached is the first draft of the report for review', '9:41 AM'], ['Billing', 'Your invoice for November', 'The invoice for your plan is now ready to download', '8:05 AM'], ['Mark Lee', 'Lunch on Thursday?', 'There is a new place on Mill Street that looks good', 'Yesterday'], ['Library', 'Book due in two days', 'The book you borrowed is due back on Friday', 'Mon']] },
    E: { title: 'Delete this folder?', body: 'The folder Holiday photos 2024 and the 312 files in it will be moved to the trash. You can restore them for 30 days.', b1: 'Keep folder', b2: 'Move to trash' },
    F: { name: 'Trailhead 40L Backpack', price: '$89.95', rating: '4.6 out of 5 · 1,284 reviews', desc: 'A light backpack with a rain cover, a padded laptop sleeve and two bottle pockets. Weighs 1.1 kg.', button: 'Add to cart' },
    G: { head: ['Name', 'Team', 'Score', 'Status'], rows: [['Aiden Clarke', 'North', '92', 'Active'], ['Bianca Lopez', 'East', '87', 'Away'], ['Chen Wei', 'South', '95', 'Active'], ['Dmitri Ivanov', 'West', '78', 'Offline']] },
    H: { h: 'Installing the command line tool', p: 'Run the following command in a terminal, then restart the terminal so the path is updated.', code: 'npm install --global example-cli', note: 'Requires Node.js 20 or newer. On Windows, use PowerShell as an administrator.' },
  },
  el: {
    A: { title: 'Γιατί ανακατασκευάζεται το παλιό λιμάνι', by: 'Της Μαρίας Παπαδοπούλου · 12 Μαρτίου 2026 · 6 λεπτά ανάγνωσης', p1: 'Το δημοτικό συμβούλιο ψήφισε την Τρίτη να διατεθούν 42 εκατομμύρια ευρώ για το παλιό λιμάνι, κλείνοντας μια δεκαετία διαφωνιών για το ποιος πρέπει να πληρώσει.', p2: 'Οι εργασίες θα ξεκινήσουν τον Σεπτέμβριο και θα διαρκέσουν τρία χρόνια. Τα αλιευτικά σκάφη θα συνεχίσουν να χρησιμοποιούν το βόρειο μόλο.' },
    B: { h: 'Ρυθμίσεις λογαριασμού', l1: 'Όνομα εμφάνισης', v1: 'Νίκος Αντωνίου', l2: 'Διεύθυνση email', v2: 'nikos.antoniou@example.gr', t1: 'Αποστολή εβδομαδιαίας σύνοψης', t2: 'Εμφάνιση του προφίλ μου σε άλλα μέλη', cancel: 'Ακύρωση', save: 'Αποθήκευση αλλαγών' },
    D: { rows: [['Ελένη Γεωργίου', 'Πρόχειρο τριμηνιαίας αναφοράς', 'Καλημέρα, επισυνάπτω το πρώτο προσχέδιο για έλεγχο', '9:41 π.μ.'], ['Λογιστήριο', 'Το τιμολόγιό σας για τον Νοέμβριο', 'Το τιμολόγιο του πακέτου σας είναι έτοιμο για λήψη', '8:05 π.μ.'], ['Μάρκος Λέκκας', 'Φαγητό την Πέμπτη;', 'Υπάρχει ένα νέο μαγαζί στην οδό Μύλων που φαίνεται καλό', 'Χθες'], ['Βιβλιοθήκη', 'Επιστροφή βιβλίου σε δύο μέρες', 'Το βιβλίο που δανειστήκατε πρέπει να επιστραφεί την Παρασκευή', 'Δευ']] },
    E: { title: 'Διαγραφή αυτού του φακέλου;', body: 'Ο φάκελος Διακοπές 2024 και τα 312 αρχεία του θα μετακινηθούν στον κάδο. Μπορείτε να τα επαναφέρετε μέσα σε 30 ημέρες.', b1: 'Διατήρηση φακέλου', b2: 'Μετακίνηση στον κάδο' },
    F: { name: 'Σακίδιο πλάτης Trailhead 40L', price: '89,95 €', rating: '4,6 στα 5 · 1.284 κριτικές', desc: 'Ένα ελαφρύ σακίδιο με αδιάβροχο κάλυμμα, θήκη για φορητό υπολογιστή και δύο θήκες για μπουκάλια. Ζυγίζει 1,1 κιλά.', button: 'Προσθήκη στο καλάθι' },
    G: { head: ['Όνομα', 'Ομάδα', 'Βαθμός', 'Κατάσταση'], rows: [['Αλέξανδρος Κάλας', 'Βόρεια', '92', 'Ενεργός'], ['Βασιλική Μαρίνου', 'Ανατολική', '87', 'Απών'], ['Γιώργος Ξένος', 'Νότια', '95', 'Ενεργός'], ['Δήμητρα Ράλλη', 'Δυτική', '78', 'Εκτός σύνδεσης']] },
  },
  cyr: {
    A: { title: 'Почему перестраивают старый порт', by: 'Автор: Мария Иванова · 12 марта 2026 · 6 минут чтения', p1: 'Городской совет во вторник проголосовал за выделение 42 миллионов евро на старый порт, завершив десятилетний спор о том, кто должен за это платить.', p2: 'Работы начнутся в сентябре и продлятся три года. Рыбацкие лодки по-прежнему смогут пользоваться северным причалом.' },
    C: { n1: 'Ирина', m1: 'Мы всё ещё встречаемся на вокзале в 7:45?', m2: 'Поезд отходит в 8:10, так что время есть.', n2: 'Андрей', m3: 'Да, я возьму билеты. Четвёртая платформа, рядом с кофейным киоском.', time: 'Сегодня, 7:12' },
    D: { rows: [['Елена Соколова', 'Черновик квартального отчёта', 'Всем привет, прикладываю первый вариант отчёта для проверки', '9:41'], ['Бухгалтерия', 'Ваш счёт за ноябрь', 'Счёт за ваш тарифный план готов к скачиванию', '8:05'], ['Максим Лебедев', 'Обед в четверг?', 'На улице Мельничной открылось новое место, выглядит хорошо', 'Вчера'], ['Библиотека', 'Книгу нужно вернуть через два дня', 'Книга, которую вы взяли, должна быть возвращена в пятницу', 'Пн']] },
    F: { name: 'Рюкзак Trailhead 40 л', price: '4 990 ₽', rating: '4,6 из 5 · 1 284 отзыва', desc: 'Лёгкий рюкзак с дождевиком, отделением для ноутбука и двумя карманами для бутылок. Вес 1,1 кг.', button: 'В корзину' },
    G: { head: ['Имя', 'Команда', 'Баллы', 'Статус'], rows: [['Алексей Орлов', 'Север', '92', 'В сети'], ['Борис Фёдоров', 'Восток', '87', 'Отошёл'], ['Вера Цветкова', 'Юг', '95', 'В сети'], ['Галина Щукина', 'Запад', '78', 'Не в сети']] },
    H: { h: 'Установка программы командной строки', p: 'Выполните следующую команду в терминале, затем перезапустите терминал, чтобы обновился путь.', code: 'npm install --global example-cli', note: 'Требуется Node.js версии 20 или новее. В Windows запускайте PowerShell от имени администратора.' },
  },
  ja: {
    A: { title: '古い港が再整備される理由', by: '文：田中美咲 · 2026年3月12日 · 読了時間6分', p1: '市議会は火曜日、旧港の整備に4,200万ユーロを投じることを決め、誰が費用を負担するのかをめぐる10年間の議論に区切りをつけた。', p2: '工事は9月に始まり、3年かかる見込みである。残りの区域が通行止めになる間も、漁船は北側の岸壁を使い続ける。' },
    B: { h: 'アカウント設定', l1: '表示名', v1: '佐藤 健太', l2: 'メールアドレス', v2: 'kenta.sato@example.jp', t1: '週間のまとめを受け取る', t2: 'プロフィールを他のメンバーに表示する', cancel: 'キャンセル', save: '変更を保存' },
    C: { n1: '由美', m1: '今日も7時45分に駅で待ち合わせでいいですか？', m2: '電車は8時10分発なので、少し余裕があります。', n2: '大輔', m3: 'はい、切符は私が持っていきます。4番ホームのコーヒースタンドの隣です。', time: '今日 7:12' },
    E: { title: 'このフォルダを削除しますか？', body: 'フォルダ「旅行の写真 2024」と中の312個のファイルがごみ箱に移動されます。30日以内であれば元に戻せます。', b1: 'フォルダを残す', b2: 'ごみ箱に移動' },
    F: { name: 'トレイルヘッド 40L リュックサック', price: '¥12,800', rating: '5点中4.6 · レビュー1,284件', desc: 'レインカバー、ノートパソコン用の仕切り、ボトル用ポケット2つが付いた軽量リュック。重さは1.1キロ。', button: 'カートに入れる' },
    G: { head: ['名前', 'チーム', '得点', '状態'], rows: [['青木 大地', '北', '92', 'オンライン'], ['石川 さくら', '東', '87', '離席中'], ['上田 翔', '南', '95', 'オンライン'], ['遠藤 結衣', '西', '78', 'オフライン']] },
  },
};

// ---- the layouts: each gives a page's HTML and the text it shows, line by line, in reading order -----------------------
const T = {
  A: (c) => ({ html: `<article><h1>${esc(c.title)}</h1><div class="by">${esc(c.by)}</div><p>${esc(c.p1)}</p><p>${esc(c.p2)}</p></article>`, lines: [c.title, c.by, c.p1, c.p2] }),
  B: (c) => ({ html: `<form><h1>${esc(c.h)}</h1><label>${esc(c.l1)}</label><div class="in">${esc(c.v1)}</div><label>${esc(c.l2)}</label><div class="in">${esc(c.v2)}</div><div class="row"><span class="tg"></span>${esc(c.t1)}</div><div class="row"><span class="tg on"></span>${esc(c.t2)}</div><div class="btns"><span class="btn">${esc(c.cancel)}</span><span class="btn pri">${esc(c.save)}</span></div></form>`, lines: [c.h, c.l1, c.v1, c.l2, c.v2, c.t1, c.t2, c.cancel, c.save] }),
  C: (c) => ({ html: `<div class="chat"><div class="time">${esc(c.time)}</div><div class="who">${esc(c.n1)}</div><div class="bub">${esc(c.m1)}</div><div class="bub">${esc(c.m2)}</div><div class="who r">${esc(c.n2)}</div><div class="bub me">${esc(c.m3)}</div></div>`, lines: [c.time, c.n1, c.m1, c.m2, c.n2, c.m3] }),
  D: (c) => ({ html: `<div class="mail">${c.rows.map((r) => `<div class="mrow"><div class="from">${esc(r[0])}</div><div class="subj"><b>${esc(r[1])}</b><span>${esc(r[2])}</span></div><div class="when">${esc(r[3])}</div></div>`).join('')}</div>`, lines: c.rows.flatMap((r) => [`${r[0]} ${r[1]} ${r[3]}`, r[2]]) }),
  E: (c) => ({ html: `<div class="dlg"><h2>${esc(c.title)}</h2><p>${esc(c.body)}</p><div class="btns"><span class="btn">${esc(c.b1)}</span><span class="btn pri">${esc(c.b2)}</span></div></div>`, lines: [c.title, c.body, c.b1, c.b2] }),
  F: (c) => ({ html: `<div class="prod"><div class="img"></div><div><h1>${esc(c.name)}</h1><div class="rate">${esc(c.rating)}</div><div class="price">${esc(c.price)}</div><p>${esc(c.desc)}</p><span class="btn pri big">${esc(c.button)}</span></div></div>`, lines: [c.name, c.rating, c.price, c.desc, c.button] }),
  G: (c) => ({ html: `<table><tr>${c.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${c.rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table>`, lines: [c.head.join(' '), ...c.rows.map((r) => r.join(' '))] }),
  H: (c) => ({ html: `<article><h1>${esc(c.h)}</h1><p>${esc(c.p)}</p><pre>${esc(c.code)}</pre><p class="note">${esc(c.note)}</p></article>`, lines: [c.h, c.p, c.code, c.note] }),
};

const LIGHT = { bg: '#ffffff', fg: '#1d2129', mute: '#5b6472', line: '#d9dde3', card: '#f4f6f8', accent: '#2563eb', onAccent: '#ffffff' };
const DARK = { bg: '#14171c', fg: '#e6e9ee', mute: '#9aa3b2', line: '#2c323b', card: '#1d2229', accent: '#5b8cff', onAccent: '#0b1020' };

const css = (p, font, size, theme) => `
*{box-sizing:border-box}body{margin:0;background:${theme.bg};color:${theme.fg};font:${size}px/1.55 ${font};padding:48px 64px}
.wrap{max-width:${p.max || 900}px;margin:0 auto}
h1{font-size:${Math.round(size * 1.9)}px;line-height:1.25;margin:0 0 12px}h2{font-size:${Math.round(size * 1.45)}px;margin:0 0 10px}
.by,.rate,.when,.time,.note{color:${theme.mute};font-size:${Math.round(size * 0.88)}px}.by{margin-bottom:22px}p{margin:0 0 16px}
label{display:block;color:${theme.mute};font-size:${Math.round(size * 0.88)}px;margin:18px 0 6px}.in{border:1px solid ${theme.line};border-radius:8px;padding:10px 12px;background:${theme.card}}
.row{display:flex;align-items:center;gap:12px;margin:18px 0}.tg{width:38px;height:22px;border-radius:11px;background:${theme.line};display:inline-block}.tg.on{background:${theme.accent}}
.btns{display:flex;gap:12px;justify-content:flex-end;margin-top:28px}.btn{border:1px solid ${theme.line};border-radius:8px;padding:9px 18px;background:${theme.card}}.btn.pri{background:${theme.accent};border-color:${theme.accent};color:${theme.onAccent}}.btn.big{display:inline-block;padding:12px 28px}
.chat{max-width:560px;margin:0 auto;display:flex;flex-direction:column;gap:10px}.time{text-align:center}.who{font-weight:600;font-size:${Math.round(size * 0.9)}px;margin-top:8px}.who.r{align-self:flex-end}
.bub{background:${theme.card};border-radius:16px;padding:10px 16px;align-self:flex-start;max-width:85%}.bub.me{background:${theme.accent};color:${theme.onAccent};align-self:flex-end}
.mail{border:1px solid ${theme.line};border-radius:10px;overflow:hidden}.mrow{display:flex;gap:20px;padding:14px 18px;border-bottom:1px solid ${theme.line}}.mrow:last-child{border:0}.from{width:190px;flex:none;font-weight:600}.subj{flex:1;display:flex;flex-direction:column}.subj span{color:${theme.mute}}
.dlg{max-width:520px;margin:40px auto;background:${theme.card};border:1px solid ${theme.line};border-radius:14px;padding:28px}
.prod{display:flex;gap:36px;align-items:flex-start}.img{width:300px;height:300px;flex:none;border-radius:14px;background:linear-gradient(135deg,${theme.card},${theme.line})}.price{font-size:${Math.round(size * 1.7)}px;font-weight:700;margin:10px 0 14px}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:12px 16px;border-bottom:1px solid ${theme.line}}th{color:${theme.mute};font-weight:600}
pre{background:${theme.card};border:1px solid ${theme.line};border-radius:8px;padding:14px 16px;font:${Math.round(size * 0.95)}px/1.5 'DejaVu Sans Mono','Liberation Mono',monospace;margin:0 0 16px}`;

// ---- the set ----------------------------------------------------------------------------------------------------------
const FONTS = {
  en: ["'Open Sans'", "'Roboto'", "'Liberation Sans'", "'Noto Serif'", "'DejaVu Sans'", "'Noto Sans'", "'Liberation Serif'", "'Open Sans'", "'Roboto'", "'Noto Sans'"],
  el: ["'Noto Sans'", "'Open Sans'", "'Roboto'", "'Liberation Sans'", "'Noto Serif'", "'Open Sans'"],
  cyr: ["'Noto Sans'", "'Roboto'", "'Open Sans'", "'Liberation Sans'", "'Noto Serif'", "'Roboto'"],
  ja: ["'IPAGothic'", "'IPAPGothic'", "'IPAGothic'", "'IPAPGothic'", "'IPAGothic'", "'IPAGothic'"],
};
const PLAN = [
  ['en', 'A', 'light', 17, 1280, 760], ['en', 'B', 'dark', 16, 1280, 800], ['en', 'C', 'light', 17, 1000, 560], ['en', 'D', 'light', 15, 1280, 520],
  ['en', 'E', 'dark', 18, 900, 440], ['en', 'F', 'light', 16, 1280, 560], ['en', 'G', 'dark', 16, 1000, 440], ['en', 'H', 'light', 16, 1100, 520],
  ['en', 'A2', 'dark', 18, 1600, 1000], ['en', 'C2', 'dark', 15, 900, 520],
  ['el', 'A', 'light', 17, 1280, 760], ['el', 'B', 'dark', 16, 1280, 800], ['el', 'D', 'light', 15, 1280, 520], ['el', 'E', 'dark', 18, 900, 440], ['el', 'F', 'light', 16, 1280, 560], ['el', 'G', 'light', 16, 1000, 440],
  ['cyr', 'A', 'light', 17, 1280, 760], ['cyr', 'C', 'dark', 17, 1000, 560], ['cyr', 'D', 'light', 15, 1280, 520], ['cyr', 'F', 'dark', 16, 1280, 560], ['cyr', 'G', 'light', 16, 1000, 440], ['cyr', 'H', 'dark', 16, 1100, 520],
  ['ja', 'A', 'light', 17, 1280, 760], ['ja', 'B', 'dark', 16, 1280, 800], ['ja', 'C', 'light', 17, 1000, 560], ['ja', 'E', 'dark', 18, 900, 440], ['ja', 'F', 'light', 16, 1280, 560], ['ja', 'G', 'light', 16, 1000, 440],
];

app.on('window-all-closed', () => {});
async function main() {
  const out = process.argv[process.argv.length - 1];
  if (!out) throw new Error('give the folder to write to');
  fs.mkdirSync(out, { recursive: true });
  await app.whenReady();
  const truth = [];
  const count = {};
  for (const [lang, key, theme, size, w, h] of PLAN) {
    count[lang] = (count[lang] || 0) + 1;
    const c = PACK[lang][key];
    if (!c) throw new Error(`no text for ${lang} ${key}`);
    const page = T[key[0]](c);
    const font = `${FONTS[lang][count[lang] - 1]}, sans-serif`;
    const html = `<!doctype html><meta charset="utf-8"><style>${css({}, font, size, theme === 'dark' ? DARK : LIGHT)}</style><div class="wrap">${page.html}</div>`;
    const win = new BrowserWindow({ show: false, width: w, height: h, useContentSize: true, webPreferences: { offscreen: false } });
    const file = path.join(out, `.page-${count[lang]}-${lang}.html`);
    fs.writeFileSync(file, html);
    await win.loadFile(file);
    fs.rmSync(file, { force: true });
    await new Promise((r) => setTimeout(r, 250));
    const img = await win.webContents.capturePage();
    const name = `shot-${lang === 'cyr' ? 'ru' : lang}-${String(count[lang]).padStart(2, '0')}-${key.toLowerCase()}-${theme}.png`;
    fs.writeFileSync(path.join(out, name), img.toPNG());
    truth.push({ file: name, group: `screenshots ${lang === 'cyr' ? 'cyrillic' : lang === 'ja' ? 'japanese' : lang === 'el' ? 'greek' : 'english'}`, lang: lang === 'cyr' ? 'ru' : lang, lines: page.lines });
    win.destroy();
  }
  fs.writeFileSync(path.join(out, 'screenshots-truth.json'), JSON.stringify(truth, null, 1));
  console.log(`${truth.length} screenshots in ${out}`);
  app.quit();
}
main().catch((e) => (console.error(e), app.exit(1)));
