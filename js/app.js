/* ═══════════════════════════════════════════════════════════════
   Passi — prototipo (Tappa 1: guscio)
   Vanilla JS, zero dipendenze. Contenuti da data/contenuti.json.
   Regole di riferimento: KB cap. 07 (le 21 regole), cap. 08.
   ═══════════════════════════════════════════════════════════════ */
'use strict';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];

/* ── storage sicuro (localStorage può mancare in navigazione privata) ── */
const store = {
  get(k, d) {
    try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); }
    catch (e) { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ok */ }
  }
};

/* ═══ Preferenze di lettura (regola 18: spaziatura regolabile) ═══ */
const PREFS_KEY = 'passi.prefs';
const prefs = Object.assign({ theme: 'auto', size: '1', spacing: 'normale' }, store.get(PREFS_KEY, {}));

function applyPrefs() {
  const root = document.documentElement;
  if (prefs.theme === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', prefs.theme);
  root.setAttribute('data-size', prefs.size);
  root.setAttribute('data-spacing', prefs.spacing);
  store.set(PREFS_KEY, prefs);
  $$('.seg').forEach(seg => {
    const k = seg.dataset.pref;
    $$('button', seg).forEach(b => {
      b.setAttribute('aria-pressed', String(prefs[k]) === b.dataset.v ? 'true' : 'false');
    });
  });
}

/* ═══ Router (hash, offline-safe, 2 tocchi: home → modalità → scheda) ═══ */
const ROUTES = {
  '/':                   { title: 'Passi',                     screen: 'home' },
  '/classe':             { title: 'In classe',                 screen: 'classe',            classe: true },
  '/classe/procedura':   { title: 'Procedura',                 screen: 'classe/procedura',  classe: true },
  '/classe/formulario':  { title: 'Formulario',                screen: 'classe/formulario', classe: true },
  '/classe/traduttore':  { title: 'Traduttore',                screen: 'classe/traduttore', classe: true },
  '/classe/tavole':      { title: 'Tavole',                    screen: 'classe/tavole',     classe: true },
  '/casa':               { title: 'A casa',                    screen: 'casa' },
  '/casa/esempio':       { title: 'Esempio guidato',           screen: 'casa/esempio' },
  '/casa/esercizi':      { title: 'Esercizi',                  screen: 'casa/esercizi' },
  '/casa/dubbi':         { title: 'I tuoi dubbi',              screen: 'casa/dubbi' }
};

function currentPath() {
  return location.hash.replace(/^#/, '') || '/';
}

function parentOf(path) {
  if (path === '/') return null;
  const i = path.lastIndexOf('/');
  return i <= 0 ? '/' : path.slice(0, i);
}

/* risolve anche le rotte parametriche (es. /casa/passo/3) */
function resolveRoute(path) {
  if (ROUTES[path]) return Object.assign({ back: parentOf(path), param: null }, ROUTES[path]);
  const m = path.match(/^\/casa\/passo\/(\d+)$/);
  if (m) return { screen: 'casa/passo', title: 'Ripasso del passo', classe: false, back: '/casa/dubbi', param: Number(m[1]) };
  return Object.assign({ back: null, param: null }, ROUTES['/']);
}

function route() {
  const path = currentPath();
  const r = resolveRoute(path);

  document.documentElement.dataset.screen = r.screen;   // per il wordmark in Home
  $$('.screen').forEach(s => { s.hidden = s.dataset.screen !== r.screen; });

  const title = $('#screen-title');
  title.textContent = r.title;

  const back = $('#btn-back');
  back.hidden = (r.back == null);
  back.dataset.target = r.back || '/';

  $('#classe-bar').hidden = !r.classe;

  store.set('passi.last', path);
  window.scrollTo(0, 0);
  title.focus({ preventScroll: true });

  refreshBadges();
  initScreen(r.screen, r.param);

  const active = $(`.screen[data-screen="${r.screen}"]`);
  if (active) renderMath(active);
}

/* ═══ Cattura del dubbio a due stadi (il ponte classe→casa, KB 07 §7.1)

   Principio: chiedere una POSIZIONE (dove), mai una diagnosi (cosa).
   Stadio 1 (classe): un tocco salva subito un dubbio generico; il pannello
     "Su cosa?" permette — senza obbligo — di indicare il passo. Se non si
     tocca nulla, resta generico. La precisione è un regalo, mai un pedaggio.
   Stadio 2 (casa): i dubbi generici si possono "ritrovare" con calma —
     ricostruzione metacognitiva scaffoldata sui 6 passi noti.               */

const DUBBI_KEY = 'passi.dubbi';

/* dove si trovava lo studente, dal route (asse automatico) */
function ctxFromRoute(path) {
  if (path === '/classe') return 'lezione';
  const seg = (path || '').split('/')[2];
  return seg || 'lezione';
}
const CTX_PHRASE = {
  lezione: 'mentre seguivi la spiegazione',
  procedura: 'sulla scheda Procedura',
  formulario: 'sulla scheda Formulario',
  traduttore: 'sul Traduttore',
  tavole: 'sulle Tavole'
};
function azionePasso(step) {
  const p = DB && DB.procedura.passi[step - 1];
  return p ? p.azione : 'passo ' + step;
}
function uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function prereqNome(id) {
  const p = DB && (DB.prerequisiti || []).find(x => x.id === id);
  return p ? p.nome : 'prerequisito';
}

/* ── costruzione righe del pannello ── */
function stepRow(p) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sheet-step' + (p.ce ? ' sheet-step--ce' : '');
  b.dataset.step = p.n;
  const n = document.createElement('span');
  n.className = 'sheet-step__n';
  n.textContent = p.n;
  const t = document.createElement('span');
  t.className = 'sheet-step__t';
  t.textContent = p.azione;
  b.append(n, t);
  return b;
}
function prereqBucketRow() {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sheet-step sheet-step--prereq';
  b.dataset.prereqBucket = '1';
  const ic = document.createElement('span');
  ic.className = 'sheet-step__ic';
  ic.setAttribute('aria-hidden', 'true');
  ic.textContent = '‹';
  const tw = document.createElement('span');
  tw.className = 'sheet-step__tw';
  const t = document.createElement('span');
  t.className = 'sheet-step__t';
  t.textContent = 'Prerequisiti';
  const s = document.createElement('small');
  s.className = 'sheet-step__s';
  s.textContent = 'qualcosa di prima che non ricordo';
  tw.append(t, s);
  b.append(ic, tw);
  return b;
}
function prereqRow(pr) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sheet-step';
  b.dataset.prereq = pr.id;
  const tw = document.createElement('span');
  tw.className = 'sheet-step__tw';
  const t = document.createElement('span');
  t.className = 'sheet-step__t';
  t.textContent = pr.nome;
  tw.appendChild(t);
  if (pr.sotto) {
    const s = document.createElement('small');
    s.className = 'sheet-step__s';
    s.textContent = pr.sotto;
    tw.appendChild(s);
  }
  b.appendChild(tw);
  return b;
}
function renderSheet(view) {
  const wrap = $('#sheet-steps');
  wrap.textContent = '';
  if (view === 'prereq') {
    (DB.prerequisiti || []).forEach(pr => wrap.appendChild(prereqRow(pr)));
    $('#sheet-nonso').textContent = 'Non so quale';
  } else {
    wrap.appendChild(prereqBucketRow());               // prerequisiti sopra i passi
    DB.procedura.passi.forEach(p => wrap.appendChild(stepRow(p)));
    $('#sheet-nonso').textContent = 'Non so dire dove';
  }
}

let sheetMode = 'capture';   // 'capture' (classe) | 'reconstruct' (casa)
let sheetView = 'punti';     // 'punti' | 'prereq'
let sheetDoubtId = null;
let sheetRefined = false;

function openDubbioSheet(mode, id, view) {
  sheetMode = mode;
  sheetView = view || 'punti';
  sheetRefined = false;

  if (mode === 'capture') {
    // un tocco basta: salva subito, generico
    const d = { id: uid(), t: Date.now(), ctx: ctxFromRoute(currentPath()), step: null, prereq: null, kind: 'generic' };
    const list = store.get(DUBBI_KEY, []);
    list.unshift(d);
    store.set(DUBBI_KEY, list);
    sheetDoubtId = d.id;
    refreshBadges();
    $('#sheet-title').textContent = 'Su cosa?';
    $('#sheet-sub').textContent = 'Tocca dove ti sei perso. Se non lo sai, va bene: l’hai già segnato.';
  } else {
    sheetDoubtId = id;
    if (sheetView === 'prereq') {
      $('#sheet-title').textContent = 'Quale prerequisito?';
      $('#sheet-sub').textContent = 'Quale cosa «di prima» ti è mancata?';
    } else {
      $('#sheet-title').textContent = 'Ritrova il punto';
      $('#sheet-sub').textContent = 'Con calma: dov’eri quando ti sei perso?';
    }
  }
  renderSheet(sheetView);
  $('#dubbio-sheet').showModal();
}

/* applica una modifica al dubbio corrente */
function patchDubbio(patch, toastMsg, keepOpen) {
  const list = store.get(DUBBI_KEY, []);
  const d = list.find(x => x.id === sheetDoubtId);
  if (d) { Object.assign(d, patch); store.set(DUBBI_KEY, list); }
  sheetRefined = true;
  if (!keepOpen) $('#dubbio-sheet').close();
  refreshBadges();
  if (currentPath() === '/casa/dubbi') renderDubbi();
  if (toastMsg) toast(toastMsg);
}

function onPrereqBucket() {
  if (sheetMode === 'reconstruct') {
    // a casa: entra nel dettaglio «quale prerequisito?»
    patchDubbio({ kind: 'prereq', step: null, prereq: null }, null, true);
    sheetView = 'prereq';
    $('#sheet-title').textContent = 'Quale prerequisito?';
    $('#sheet-sub').textContent = 'Quale cosa «di prima» ti è mancata?';
    renderSheet('prereq');
  } else {
    // in classe: un tocco, chiuso. Il «quale» si precisa a casa.
    patchDubbio({ kind: 'prereq', step: null, prereq: null }, 'Segnato: prerequisiti ✓');
  }
}

/* normalizza i dubbi vecchi al nuovo schema */
function normalizeDoubt(d) {
  if (!d.id) d.id = 'd' + (d.t || 0).toString(36);
  if (!d.kind) { d.kind = 'generic'; d.ctx = d.ctx || ctxFromRoute(d.route || '/classe'); }
  if (d.step === undefined) d.step = null;
  if (d.prereq === undefined) d.prereq = null;
  return d;
}
function primaryLabel(d) {
  if (d.kind === 'step') return `Passo ${d.step} — ${azionePasso(d.step)}`;
  if (d.kind === 'prereq') return d.prereq ? `Prerequisito: ${prereqNome(d.prereq)}` : 'Prerequisiti — da precisare';
  if (d.kind === 'nonso') return 'Non sapevi dire dove';
  return 'Punto da ritrovare';
}
function secondaryLabel(d) {
  const ctx = CTX_PHRASE[d.ctx] || '';
  const when = fmtDubbio.format(new Date(d.t));
  return ctx ? `${ctx} · ${when}` : when;
}

function refreshBadges() {
  const n = store.get(DUBBI_KEY, []).length;
  [$('#badge-dubbi'), $('#badge-dubbi-home')].forEach(b => {
    if (!b) return;
    // il badge in Home è un chip parlante («2 da rivedere»), quello interno resta numerico
    b.textContent = b.classList.contains('badge--chip') ? (n + ' da rivedere') : n;
    b.hidden = n === 0;
  });
  const sub = $('#dubbi-sub');
  if (sub) sub.textContent = n === 0 ? 'segnati in classe' : (n === 1 ? '1 da rivedere' : `${n} da rivedere`);
}

const fmtDubbio = new Intl.DateTimeFormat('it-IT', {
  weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
});

function renderDubbi() {
  const wrap = $('#dubbi-list');
  const list = store.get(DUBBI_KEY, []).map(normalizeDoubt);
  store.set(DUBBI_KEY, list);          // migra i vecchi una volta sola
  wrap.textContent = '';

  if (list.length === 0) {
    const p = document.createElement('p');
    p.className = 'dubbi-empty';
    p.textContent = 'Nessun dubbio segnato. In classe, quando qualcosa non torna, tocca «Non l’ho capito»: lo ritroverai qui.';
    wrap.appendChild(p);
    $('#btn-svuota-dubbi').hidden = true;
    return;
  }

  list.forEach(d => {
    const item = document.createElement('div');
    item.className = 'dubbio-item' + (d.kind === 'step' && DB && DB.procedura.passi[d.step - 1] && DB.procedura.passi[d.step - 1].ce ? ' dubbio-item__ce' : '');

    const b = document.createElement('b');
    b.textContent = primaryLabel(d);
    const small = document.createElement('small');
    small.textContent = secondaryLabel(d);
    item.append(b, small);

    if (d.kind === 'step') {
      // dubbio agganciato al passo → micro-lezione mirata
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dubbio-locate dubbio-locate--go';
      btn.textContent = 'Ripassa questo passo ›';
      btn.addEventListener('click', () => { location.hash = '#/casa/passo/' + d.step; });
      item.appendChild(btn);
    } else if (d.kind === 'prereq' && d.prereq) {
      const hint = document.createElement('p');
      hint.className = 'dubbio-hint';
      hint.textContent = 'Il ripasso di questo prerequisito arriva presto.';
      item.appendChild(hint);
    } else if (d.kind === 'prereq') {
      // prerequisito segnato ma non ancora precisato
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dubbio-locate';
      btn.textContent = 'Quale prerequisito? ›';
      btn.addEventListener('click', () => openDubbioSheet('reconstruct', d.id, 'prereq'));
      item.appendChild(btn);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dubbio-locate';
      btn.textContent = 'Ritrova il punto ›';
      btn.addEventListener('click', () => openDubbioSheet('reconstruct', d.id, 'punti'));
      item.appendChild(btn);
    }
    wrap.appendChild(item);
  });
  $('#btn-svuota-dubbi').hidden = false;
}

/* ═══ Toast (role=status, non interrompe) ═══ */
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => { t.hidden = true; }, 220);
  }, 1700);
}

/* ═══ MathJax: rendering + lettura vocale curata (KB 08 §8.4) ═══ */
let mjReady = null;
function mathReady() {
  if (mjReady) return mjReady;
  mjReady = new Promise(res => {
    const check = () => {
      if (window.MathJax && MathJax.startup && MathJax.startup.promise) MathJax.startup.promise.then(res);
      else setTimeout(check, 80);
    };
    check();
  });
  return mjReady;
}

/* Le chiamate a MathJax vanno serializzate: typeset concorrenti si interferiscono. */
let mjQueue = Promise.resolve();
function renderMath(root) {
  mjQueue = mjQueue.then(() => renderMathNow(root)).catch(() => {});
  return mjQueue;
}
async function renderMathNow(root) {
  const els = $$('.mate:not([data-mj])', root || document).filter(el => el.dataset.tex != null);
  if (!els.length) return;
  els.forEach(el => {
    const disp = el.classList.contains('mate--display');
    el.textContent = disp ? '\\[' + el.dataset.tex + '\\]' : '\\(' + el.dataset.tex + '\\)';
  });
  try {
    await mathReady();
    await MathJax.typesetPromise(els);
    els.forEach(el => {
      el.dataset.mj = '1';
      if (el.dataset.say) {                      // lettura italiana scritta a mano
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', el.dataset.say);
      }
      $$('mjx-container', el).forEach(c => c.setAttribute('aria-hidden', 'true'));
    });
  } catch (e) { /* fallback: resta il LaTeX testuale, comunque leggibile */ }
}

function mate(tex, say, display) {
  const s = document.createElement('span');
  s.className = 'mate' + (display ? ' mate--display' : '');
  s.dataset.tex = tex;
  if (say) s.dataset.say = say;
  return s;
}

/* ═══ Regola visiva: esempio grafico della regola, per passo (stile KB cap. 9) ═══ */
function rvFormula(o) {
  const f = document.createElement('div');
  f.className = 'rv-f';
  f.appendChild(mate(o.tex, o.say));
  return f;
}
function rvRow(o) {
  const row = document.createElement('div');
  row.className = 'rv-row' + (o.colore ? ' rv-row--' + o.colore : '');
  row.appendChild(rvFormula(o));
  if (o.nota) {
    const n = document.createElement('div');
    n.className = 'rv-nota';
    n.textContent = o.nota;
    row.appendChild(n);
  }
  return row;
}
function rvBox(o, kind, badge) {
  const box = document.createElement('div');
  box.className = 'rv-box rv-box--' + kind;
  const b = document.createElement('div');
  b.className = 'rv-badge';
  b.textContent = badge;
  box.appendChild(b);
  box.appendChild(rvFormula(o));
  if (o.nota) {
    const n = document.createElement('div');
    n.className = 'rv-nota';
    n.textContent = o.nota;
    box.appendChild(n);
  }
  return box;
}
function renderRegolaVisiva(rv) {
  const box = document.createElement('div');
  box.className = 'rv';

  if (rv.tipo === 'sino') {
    const grid = document.createElement('div');
    grid.className = 'rv-sino';
    grid.append(rvBox(rv.si, 'si', 'SÌ'), rvBox(rv.no, 'no', 'NO'));
    box.appendChild(grid);
  } else {
    box.appendChild(rvRow(rv.prima));
    const arr = document.createElement('div');
    arr.className = 'rv-arrow';
    const i = document.createElement('span');
    i.className = 'rv-arrow__i';
    i.setAttribute('aria-hidden', 'true');
    i.textContent = '↓';
    arr.appendChild(i);
    if (rv.conn) {
      const l = document.createElement('span');
      l.className = 'rv-arrow__l';
      l.textContent = rv.conn;
      arr.appendChild(l);
    }
    box.appendChild(arr);
    box.appendChild(rvRow(rv.dopo));
  }

  if (rv.numeri) {
    const num = document.createElement('div');
    num.className = 'rv-numeri';
    const l = document.createElement('span');
    l.className = 'rv-numeri__l';
    l.textContent = 'Con i numeri: ';
    num.appendChild(l);
    if (rv.numeri.tex) num.appendChild(mate(rv.numeri.tex, rv.numeri.say));
    if (rv.numeri.testo) {
      const t = document.createElement('span');
      t.className = 'rv-numeri__t';
      t.textContent = (rv.numeri.tex ? ' — ' : '') + rv.numeri.testo;
      num.appendChild(t);
    }
    box.appendChild(num);
  }
  return box;
}

/* ═══ Contenuti (una fonte, molte viste — dal JSON della KB) ═══ */
let DB = null;

async function loadContenuti() {
  let db;
  try {
    const res = await fetch('data/contenuti.json?v=16');
    db = await res.json();
  } catch (e) {
    toast('Contenuti non caricati');
    return;
  }
  DB = db;

  /* — Procedura: i 6 passi, con domanda-guida e «perché» apribile (regola 12) — */
  const pl = $('#procedura-list');
  $('#procedura-titolo').textContent = db.procedura.titolo;
  db.procedura.passi.forEach(p => {
    const art = document.createElement('article');
    art.className = 'passo' + (p.ce ? ' passo--ce' : '');

    const n = document.createElement('div');
    n.className = 'passo__n';
    n.textContent = p.n;

    const body = document.createElement('div');
    body.className = 'passo__body';

    const az = document.createElement('h2');
    az.className = 'passo__az';
    // stile Simonini: il verbo d'azione (prima parola) in colore
    const words = String(p.azione).split(' ');
    const verb = document.createElement('b');
    verb.className = 'passo__verb';
    verb.textContent = words[0];
    az.append(verb, words.length > 1 ? ' ' + words.slice(1).join(' ') : '');

    const dg = document.createElement('p');
    dg.className = 'passo__dg';
    dg.textContent = '«' + p.domanda_guida + '»';

    body.append(az, dg);

    if (p.ce) {
      const targa = document.createElement('span');
      targa.className = 'targa-ce';
      targa.textContent = 'C.E. — resta a schermo fino alla fine';
      body.appendChild(targa);
    }

    const why = document.createElement('details');
    why.className = 'passo__why';
    const sum = document.createElement('summary');
    sum.textContent = 'perché';
    const wp = document.createElement('p');
    wp.textContent = p.perche;
    why.append(sum, wp);
    if (p.regola_visiva) {
      why.appendChild(renderRegolaVisiva(p.regola_visiva));
      // typeset pigro: le formule dentro <details> chiuso si renderizzano alla prima apertura
      why.addEventListener('toggle', () => { if (why.open) renderMath(why); });
    }
    body.appendChild(why);

    art.append(n, body);
    pl.appendChild(art);
  });

  /* — Formulario: albero di scomposizione (regola-zero → quanti termini → rami) — */
  const fl = $('#formulario-list');

  function voceCard(v) {
    const art = document.createElement('article');
    art.className = 'voce' + (v.attenzione ? ' voce--attenzione' : '');
    const h = document.createElement('h3');
    h.textContent = v.nome;
    const forma = document.createElement('p');
    forma.className = 'voce__forma';
    forma.appendChild(mate(v.tex, v.say));
    art.append(h, forma);
    if (v.riconosci) {
      const ric = document.createElement('p');
      ric.className = 'voce__ric';
      const strong = document.createElement('strong');
      strong.textContent = 'Riconoscila: ';
      ric.append(strong, v.riconosci);
      art.appendChild(ric);
    }
    if (v.avviso) {
      const av = document.createElement('p');
      av.className = 'voce__avviso';
      av.textContent = v.avviso;
      art.appendChild(av);
    }
    if (v.esempio_tex) {
      const es = document.createElement('p');
      es.className = 'voce__es';
      es.append('Es.: ', mate(v.esempio_tex, v.esempio_say));
      art.appendChild(es);
    }
    if (v.verifica_num) {
      const num = document.createElement('p');
      num.className = 'voce__num';
      num.append('Con i numeri: ' + v.verifica_num);
      art.appendChild(num);
    }
    return art;
  }

  const fz = db.formulario.regola_zero;
  const zero = document.createElement('article');
  zero.className = 'voce voce--zero';
  const zk = document.createElement('p'); zk.className = 'voce__zerok'; zk.textContent = fz.titolo;
  const zq = document.createElement('p'); zq.className = 'voce__zeroq';
  const zqs = document.createElement('strong'); zqs.textContent = fz.riconosci;
  zq.append(zqs, ' ', fz.azione);
  const zforma = document.createElement('p'); zforma.className = 'voce__forma'; zforma.appendChild(mate(fz.tex, fz.say));
  const zes = document.createElement('p'); zes.className = 'voce__es'; zes.append('Es.: ', mate(fz.esempio_tex, fz.esempio_say));
  zero.append(zk, zq, zforma, zes);
  fl.appendChild(zero);

  const split = document.createElement('p');
  split.className = 'form-splitter';
  split.textContent = db.formulario.splitter;
  fl.appendChild(split);

  db.formulario.rami.forEach(r => {
    const head = document.createElement('p');
    head.className = 'form-ramo';
    head.textContent = r.termini;
    fl.appendChild(head);
    r.voci.forEach(v => fl.appendChild(voceCard(v)));
  });

  /* — Traduttore — */
  const tl = $('#traduttore-list');
  db.traduttore.forEach(t => {
    const art = document.createElement('article');
    art.className = 'trad' + (t.futuro ? ' trad--futuro' : '');
    const h = document.createElement('h2');
    h.textContent = t.espressione;
    const p = document.createElement('p');
    p.textContent = '= ' + t.significato;
    art.append(h, p);
    tl.appendChild(art);
  });

  /* — Tavole compensative (fatti forniti, mai richiesti — regola 2) — */
  const tq = $('#tavola-quadrati');
  db.tavole.quadrati.forEach((v, i) => {
    const c = document.createElement('div');
    c.className = 'tv-cell';
    const b = document.createElement('b');
    b.textContent = v;
    const s = document.createElement('small');
    s.textContent = (i + 1) + '²';
    c.append(b, s);
    tq.appendChild(c);
  });

  const tc = $('#tavola-cubi');
  db.tavole.cubi.forEach((v, i) => {
    const c = document.createElement('div');
    c.className = 'tv-cell';
    const b = document.createElement('b');
    b.textContent = v;
    const s = document.createElement('small');
    s.textContent = (i + 1) + '³';
    c.append(b, s);
    tc.appendChild(c);
  });

  const ts = $('#tavola-scomposizioni');
  Object.entries(db.tavole.scomposizioni).forEach(([n, coppie]) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'tv-fact';
    const b = document.createElement('b');
    b.textContent = n;
    const span = document.createElement('span');
    span.textContent = coppie.map(c => c[0] + '·' + c[1]).join('   ');
    rowEl.append(b, span);
    ts.appendChild(rowEl);
  });

  renderMath(document);
  const rc = resolveRoute(currentPath());
  initScreen(rc.screen, rc.param);
}

/* ═══ Casa · utilità comuni ═══ */
const NUM_IT = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci'];
function ceSpoken(tex) {
  // "x \neq -3" → "x diverso da meno tre"; gestisce anche più vincoli
  const parts = [];
  const re = /x\s*\\neq\s*(-?\d+)/g;
  let m;
  while ((m = re.exec(tex)) !== null) {
    const v = parseInt(m[1], 10);
    const w = NUM_IT[Math.abs(v)] || String(Math.abs(v));
    parts.push('x diverso da ' + (v < 0 ? 'meno ' : '') + w);
  }
  return parts.length ? 'condizione di esistenza: ' + parts.join(' e ') : 'condizione di esistenza';
}
function ceChip(ce) {
  const c = document.createElement('div');
  c.className = 'ge-ce';
  const l = document.createElement('span');
  l.className = 'ge-ce__l';
  l.textContent = 'C.E.';
  c.append(l, mate(ce, ceSpoken(ce)));
  return c;
}

/* ri-inizializza la schermata corrente (usato da route() e dopo il load dei dati) */
function initScreen(screen, param) {
  if (screen === 'casa') renderCasaHook();
  else if (screen === 'casa/dubbi') renderDubbi();
  else if (screen === 'casa/esempio') initEsempio();
  else if (screen === 'casa/esercizi') initEsercizi();
  else if (screen === 'casa/passo') initMicroPasso(param);
}

/* ═══ Casa · Esempio guidato (worked example a rivelazione progressiva) ═══ */
let geStadi = [], geIndex = 0, pendingGeStep = null;

function renderGeStage() {
  const st = geStadi[geIndex];
  if (!st) return;
  const wrap = $('#ge-stage');
  wrap.textContent = '';

  const az = document.createElement('div');
  az.className = 'ge-azione';
  const n = document.createElement('span');
  n.className = 'ge-n' + (st.ce ? ' ge-n--ce' : '');
  n.textContent = st.passo;
  const t = document.createElement('span');
  t.className = 'ge-azione__t';
  t.textContent = st.azione;
  az.append(n, t);
  wrap.appendChild(az);

  const f = document.createElement('div');
  f.className = 'ge-f';
  f.appendChild(mate(st.tex, st.say, true));
  wrap.appendChild(f);

  if (st.ce) wrap.appendChild(ceChip(st.ce));
  if (st.nota) {
    const nt = document.createElement('p');
    nt.className = 'ge-nota';
    nt.textContent = st.nota;
    wrap.appendChild(nt);
  }

  const dots = $('#ge-dots');
  dots.textContent = '';
  geStadi.forEach((_, i) => {
    const d = document.createElement('span');
    d.className = 'ge-dot' + (i === geIndex ? ' on' : (i < geIndex ? ' done' : ''));
    dots.appendChild(d);
  });

  $('#ge-prev').disabled = geIndex === 0;
  $('#ge-next').textContent = (geIndex === geStadi.length - 1) ? 'Da capo ↺' : 'Avanti ›';

  renderMath(wrap);
}

function initEsempio() {
  if (!DB) return;                                   // i dati non ci sono ancora: ci ripensa loadContenuti
  geStadi = DB.esempio_guidato.stadi || [];
  // prima la cornice: video introduttivo in testa
  $('#ge-video-desc').textContent = DB.esempio_guidato.video_intro || '';
  // la frazione di partenza, sempre a vista
  const gs = $('#ge-start');
  gs.dataset.tex = DB.esempio_guidato.frazione_tex;
  gs.dataset.say = DB.esempio_guidato.say;
  delete gs.dataset.mj;
  gs.removeAttribute('role');
  gs.removeAttribute('aria-label');
  geIndex = 0;
  if (pendingGeStep != null) {
    const i = geStadi.findIndex(s => s.passo === pendingGeStep);
    if (i >= 0) geIndex = i;
    pendingGeStep = null;
  }
  renderGeStage();
  renderMath($('.screen[data-screen="casa/esempio"]'));
}

/* ═══ Casa · Esercizi con diagnosi dell'errore (mai «sbagliato» secco) ═══ */
let exList = [], exIndex = 0, exQ = 0, exHint = 0;

function renderExDiagnosi(errId) {
  const e = DB.errori[errId];
  const box = $('#ex-diagnosi');
  box.textContent = '';
  if (!e) { box.hidden = true; return; }
  box.hidden = false;
  const h = document.createElement('div');
  h.className = 'ex-diagnosi__h';
  h.textContent = 'Aspetta —';
  box.appendChild(h);
  if (e.controesempio_tex) {
    const f = document.createElement('div');
    f.className = 'ex-diagnosi__f';
    f.appendChild(mate(e.controesempio_tex, e.controesempio_say, true));
    box.appendChild(f);
  }
  if (e.testo) {
    const t = document.createElement('p');
    t.className = 'ex-diagnosi__t';
    t.textContent = e.testo;
    box.appendChild(t);
  }
  if (e.regola) {
    const r = document.createElement('p');
    r.className = 'ex-diagnosi__r';
    r.textContent = e.regola;
    box.appendChild(r);
  }
  renderMath(box);
}

function renderExQuestion() {
  const ex = exList[exIndex];
  const q = ex.domande[exQ];
  exHint = 0;

  $('#ex-count').textContent = `Esercizio ${exIndex + 1} di ${exList.length}`;
  $('#ex-consegna').textContent = ex.consegna;

  const mo = $('#ex-mostra');
  mo.dataset.tex = q.mostra_tex;
  if (q.mostra_say) mo.dataset.say = q.mostra_say; else delete mo.dataset.say;
  delete mo.dataset.mj;
  mo.removeAttribute('role');
  mo.removeAttribute('aria-label');
  mo.parentElement.hidden = false;

  $('#ex-domanda').textContent = q.testo;

  const opz = $('#ex-opzioni');
  opz.textContent = '';
  q.opzioni.forEach(o => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ex-opt';
    b.appendChild(mate(o.tex, o.say));
    b.addEventListener('click', () => handleExOption(o, b));
    opz.appendChild(b);
  });

  $('#ex-aiuto').hidden = false;
  $('#ex-aiuto-btn').hidden = false;
  $('#ex-aiuto-btn').disabled = false;
  $('#ex-aiuto-list').textContent = '';
  $('#ex-diagnosi').hidden = true;
  $('#ex-soluzione').hidden = true;
  $('#ex-nav').hidden = true;

  renderMath($('.screen[data-screen="casa/esercizi"]'));
}

function handleExOption(opt, btn) {
  const ex = exList[exIndex];
  if (opt.corretta) {
    btn.classList.add('ex-opt--ok');
    [...$('#ex-opzioni').children].forEach(b => { b.disabled = true; });
    $('#ex-aiuto').hidden = true;
    $('#ex-diagnosi').hidden = true;
    const advance = () => {
      if (exQ < ex.domande.length - 1) { exQ++; renderExQuestion(); }
      else showExSolution();
    };
    setTimeout(advance, 500);
  } else {
    btn.classList.add('ex-opt--no');
    if (opt.errore) renderExDiagnosi(opt.errore);
  }
}

function exHintNext() {
  const q = exList[exIndex].domande[exQ];
  const aiuti = q.aiuti || [];
  if (exHint < aiuti.length) {
    const p = document.createElement('p');
    p.className = 'ex-hint';
    p.textContent = aiuti[exHint];
    $('#ex-aiuto-list').appendChild(p);
    exHint++;
  }
  if (exHint >= aiuti.length) {
    const opz = [...$('#ex-opzioni').children];
    q.opzioni.forEach((o, i) => { if (o.corretta && opz[i]) opz[i].classList.add('ex-opt--hint'); });
    $('#ex-aiuto-btn').disabled = true;
  }
}

function showExSolution() {
  const ex = exList[exIndex];
  $('#ex-domanda').textContent = '';
  $('#ex-opzioni').textContent = '';
  $('#ex-aiuto').hidden = true;
  $('#ex-diagnosi').hidden = true;

  const sol = $('#ex-soluzione');
  sol.textContent = '';
  sol.hidden = false;
  const ok = document.createElement('div');
  ok.className = 'ex-sol__ok';
  ok.textContent = 'Fatto ✓';
  const f = document.createElement('div');
  f.className = 'ex-sol__f';
  f.appendChild(mate(ex.soluzione_tex, ex.soluzione_say, true));
  sol.append(ok, f);
  if (ex.soluzione_ce) sol.appendChild(ceChip(ex.soluzione_ce));

  $('#ex-nav').hidden = false;
  $('#ex-next').textContent = (exIndex === exList.length - 1) ? 'Torna a casa' : 'Prossimo esercizio ›';
  renderMath(sol);
}

function startEx() { exQ = 0; renderExQuestion(); }
function initEsercizi() {
  if (!DB) return;                                   // i dati non ci sono ancora: ci ripensa loadContenuti
  exList = DB.esercizi || [];
  exIndex = 0;
  startEx();
}

/* ═══ Casa · Aggancio ai dubbi (il ponte classe→casa si chiude qui) ═══ */
function renderCasaHook() {
  const hook = $('#casa-hook');
  const list = store.get(DUBBI_KEY, []).map(normalizeDoubt);
  hook.textContent = '';
  if (!list.length) { hook.hidden = true; return; }
  hook.hidden = false;

  const card = document.createElement('div');
  card.className = 'hook';
  const h = document.createElement('p');
  h.className = 'hook__h';
  h.textContent = 'Riprendi dai tuoi dubbi';
  card.appendChild(h);

  list.slice(0, 4).forEach(d => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hook__item';
    const t = document.createElement('span');
    t.textContent = primaryLabel(d);
    b.appendChild(t);
    b.addEventListener('click', () => {
      if (d.kind === 'step') { location.hash = '#/casa/passo/' + d.step; }
      else if (d.kind === 'prereq') { toast('Il ripasso dei prerequisiti arriva presto'); }
      else { pendingGeStep = 1; location.hash = '#/casa/esempio'; }
    });
    card.appendChild(b);
  });
  hook.appendChild(card);
}

/* ═══ Casa · Micro-lezione del passo (dubbio agganciato → ripasso mirato) ═══ */
let microStep = null, microExList = [], microExIdx = 0;

function showMicroFeedback(opt, box) {
  box.hidden = false;
  box.textContent = '';
  const h = document.createElement('div');
  h.className = 'ex-diagnosi__h';
  h.textContent = 'Aspetta —';
  box.appendChild(h);
  const e = opt.errore && DB.errori[opt.errore];
  if (e) {
    if (e.controesempio_tex) {
      const f = document.createElement('div');
      f.className = 'ex-diagnosi__f';
      f.appendChild(mate(e.controesempio_tex, e.controesempio_say, true));
      box.appendChild(f);
    }
    if (e.testo) { const t = document.createElement('p'); t.className = 'ex-diagnosi__t'; t.textContent = e.testo; box.appendChild(t); }
    if (e.regola) { const r = document.createElement('p'); r.className = 'ex-diagnosi__r'; r.textContent = e.regola; box.appendChild(r); }
  } else if (opt.spiega) {
    const t = document.createElement('p'); t.className = 'ex-diagnosi__t'; t.textContent = opt.spiega; box.appendChild(t);
  }
  renderMath(box);
}

function renderMicroEx() {
  const host = $('#mp-ex-host');
  host.textContent = '';
  const wrap = $('#mp-ex');
  if (!microExList.length) { wrap.hidden = true; return; }
  wrap.hidden = false;
  const ex = microExList[microExIdx];

  if (microExList.length > 1) {
    const prog = document.createElement('p');
    prog.className = 'mp-ex-prog';
    prog.textContent = `Micro-esercizio ${microExIdx + 1} di ${microExList.length}`;
    host.appendChild(prog);
  }
  if (ex.mostra_tex) {
    const p = document.createElement('p');
    p.className = 'ex-mostra';
    p.appendChild(mate(ex.mostra_tex, ex.mostra_say, true));
    host.appendChild(p);
  }
  const dom = document.createElement('p');
  dom.className = 'ex-domanda';
  dom.textContent = ex.domanda;
  host.appendChild(dom);

  const opz = document.createElement('div');
  opz.className = 'ex-opzioni';
  const diag = document.createElement('div');
  diag.className = 'ex-diagnosi';
  diag.hidden = true;
  const nav = document.createElement('div');
  nav.className = 'ex-nav';
  nav.hidden = true;

  ex.opzioni.forEach(o => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ex-opt';
    b.appendChild(mate(o.tex, o.say));
    b.addEventListener('click', () => {
      if (o.corretta) {
        b.classList.add('ex-opt--ok');
        [...opz.children].forEach(x => { x.disabled = true; });
        diag.hidden = true;
        nav.hidden = false;
      } else {
        b.classList.add('ex-opt--no');
        showMicroFeedback(o, diag);
      }
    });
    opz.appendChild(b);
  });

  const last = microExIdx === microExList.length - 1;
  const btn = document.createElement('button');
  btn.className = 'btn-primary';
  btn.textContent = last ? 'Torna ai dubbi' : 'Prossimo ›';
  btn.addEventListener('click', () => {
    if (last) location.hash = '#/casa/dubbi';
    else { microExIdx++; renderMicroEx(); }
  });
  nav.appendChild(btn);

  host.append(opz, diag, nav);
  renderMath(host);
}

function initMicroPasso(n) {
  if (!DB) return;
  const passo = DB.procedura.passi[n - 1];
  if (!passo) return;
  microStep = n;
  const m = (DB.micro_passi && DB.micro_passi[String(n)]) || {};

  $('#mp-kicker').textContent = 'Ripasso · passo ' + n;
  const nEl = $('#mp-n');
  nEl.textContent = n;
  nEl.className = 'mp-n' + (passo.ce ? ' mp-n--ce' : '');
  $('#mp-azione').textContent = passo.azione;
  $('#mp-video-desc').textContent = m.video || 'Micro-video in arrivo.';
  $('#mp-spieg').textContent = m.spiegazione || passo.perche || '';

  const reg = $('#mp-regola');
  reg.textContent = '';
  if (passo.regola_visiva) reg.appendChild(renderRegolaVisiva(passo.regola_visiva));

  microExList = m.esercizi || [];
  microExIdx = 0;
  renderMicroEx();

  renderMath($('.screen[data-screen="casa/passo"]'));
}

/* ═══ Init ═══ */
function init() {
  applyPrefs();

  /* prefs dialog */
  const dlg = $('#prefs');
  $('#btn-prefs').addEventListener('click', () => dlg.showModal());
  $('#prefs-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  $$('.seg').forEach(seg => {
    seg.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      prefs[seg.dataset.pref] = b.dataset.v;
      applyPrefs();
    });
  });

  /* navigazione */
  $('#btn-back').addEventListener('click', e => { location.hash = '#' + e.currentTarget.dataset.target; });
  window.addEventListener('hashchange', route);

  /* dubbio — cattura a due stadi, pannello a due viste (punti / prerequisiti) */
  $('#btn-dubbio').addEventListener('click', () => openDubbioSheet('capture'));
  const sheet = $('#dubbio-sheet');
  $('#sheet-steps').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.step) patchDubbio({ kind: 'step', step: Number(b.dataset.step), prereq: null }, `Segnato: passo ${b.dataset.step} ✓`);
    else if (b.dataset.prereqBucket) onPrereqBucket();
    else if (b.dataset.prereq) patchDubbio({ kind: 'prereq', prereq: b.dataset.prereq, step: null }, `Segnato: ${prereqNome(b.dataset.prereq)} ✓`);
  });
  $('#sheet-nonso').addEventListener('click', () => {
    if (sheetView === 'prereq') patchDubbio({}, 'Segnato ✓');   // «non so quale»: resta prereq generico
    else patchDubbio({ kind: 'nonso', step: null, prereq: null }, 'Segnato ✓');
  });
  sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  sheet.addEventListener('close', () => {
    if (sheetMode === 'capture' && !sheetRefined) toast('Segnato ✓ — lo ritrovi in «A casa»');
  });

  $('#btn-svuota-dubbi').addEventListener('click', () => {
    store.set(DUBBI_KEY, []);
    renderDubbi();
    refreshBadges();
    toast('Elenco svuotato');
  });

  /* esempio guidato: navigazione tra gli stadi */
  $('#ge-prev').addEventListener('click', () => { if (geIndex > 0) { geIndex--; renderGeStage(); } });
  $('#ge-next').addEventListener('click', () => {
    geIndex = (geIndex < geStadi.length - 1) ? geIndex + 1 : 0;
    renderGeStage();
  });

  /* micro-lezione: link all'esempio completo dallo stesso passo */
  $('#mp-full').addEventListener('click', () => { pendingGeStep = microStep; location.hash = '#/casa/esempio'; });

  /* esercizi: aiuto a scalare + navigazione */
  $('#ex-aiuto-btn').addEventListener('click', exHintNext);
  $('#ex-next').addEventListener('click', () => {
    if (exIndex < exList.length - 1) { exIndex++; startEx(); }
    else location.hash = '#/casa';
  });

  /* riprendi da dove eri (il vincolo dei 5 secondi in classe) */
  const last = store.get('passi.last', '/');
  if (!location.hash && last !== '/') location.replace('#' + last);

  route();
  loadContenuti();

  /* offline: service worker */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* http locale senza SW: ok */ });
  }
}

document.addEventListener('DOMContentLoaded', init);
