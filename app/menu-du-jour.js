/* Menu du jour sur la page « Le midi » du site – Le Bistrot de Sainté (bloc 6).
 * Inséré par le site dans <div id="menu-du-jour"> ; garde les damiers du site et remplace seulement le texte du milieu.
 * Si le moteur ne répond pas (8 s) ou n'est pas branché, le texte de repli du site reste tel quel.
 * Tout texte est inséré par textContent (jamais de HTML). Aucune adresse e-mail dans ce fichier. */
(function () {
  'use strict';
  var API = 'https://script.google.com/macros/s/AKfycbwoVaxOsNFFrhh6U2ZJGcPjqqkzIDl_jzUOTLmaUqfmz-tJVFRlc016ACKTjBjfSoSs/exec', ENV = 'prod';
  var hote = document.getElementById('menu-du-jour');
  if (!hote || hote.getAttribute('data-bds') === '1') return;
  hote.setAttribute('data-bds', '1');
  if (!API || API.indexOf('__') === 0 || !window.fetch) return;

  function el(tag, props) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return e;
  }
  function jourLong(d) {
    var p = String(d).split('-');
    var t = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    return t.charAt(0).toUpperCase() + t.slice(1);   // « Mercredi 9 décembre » : mois en minuscules
  }

  // Styles propres au bloc (préfixe bds-mj), repris de la maquette « Site 5 · Liste » et du bloc « Les formules » du site
  // (variables de /assets/site.css : --vert, --encre, --gris, --ligne ; le fichier n'est pas modifié).
  if (!document.getElementById('bds-mj-css')) {
    document.head.appendChild(el('style', { id: 'bds-mj-css', text:
      '.bds-mj{text-align:left;color:var(--encre,#1E2A22)}' +
      '.bds-mj h2{margin:0;font-size:clamp(1.9rem,4vw,2.5rem);line-height:1.1;font-weight:800;color:var(--vert,#105E35);letter-spacing:-.01em}' +
      '.bds-mj .date{margin:8px 0 6px;font-size:15px;color:var(--encre,#1E2A22)}' +
      '.bds-mj .date b{font-weight:700}' +
      '.bds-mj .date span{color:var(--gris,#56655B);font-size:13.5px}' +
      '.bds-mj h3{margin:22px 0 2px;font-size:20px;line-height:1.2;font-weight:800;color:var(--vert,#105E35)}' +
      '.bds-mj .row{padding:12px 0;border-bottom:1px dashed var(--ligne,#E2DBBE)}' +
      '.bds-mj .n{font-size:15.5px;font-weight:700;line-height:1.35;color:var(--encre,#1E2A22)}' +
      '.bds-mj .ds{font-size:13.5px;line-height:1.5;color:var(--gris,#56655B);margin-top:3px}' +
      '.bds-mj .veg{display:inline-block;margin-left:8px;padding:0 7px;border:1.5px solid var(--vert,#105E35);border-radius:6px;font-size:10px;font-weight:700;letter-spacing:.06em;color:var(--vert,#105E35);vertical-align:2px;line-height:16px}' +
      '.bds-mj .repli{margin:12px 0 0;font-size:15px}'
    }));
  }

  /** Une rubrique : intertitre puis une ligne par choix (nom en gras, VÉGÉ, description en dessous), sans « ou ». */
  function rubrique(titre, liste) {
    if (!liste || !liste.length) return null;
    var b = el('div', null, el('h3', { text: titre }));
    liste.forEach(function (x) {
      b.appendChild(el('div', { class: 'row' },
        el('div', { class: 'n' }, x.n, x.v ? el('span', { class: 'veg', text: 'VÉGÉ' }) : null),
        x.d ? el('div', { class: 'ds', text: x.d }) : null));
    });
    return b;
  }

  /** Titre « Le menu du jour », sauf si la page en a déjà un juste au-dessus de l'emplacement. */
  function titreUtile() {
    var avant = hote.previousElementSibling;
    return !(avant && /^H[1-6]$/.test(avant.tagName) && /menu du jour/i.test(avant.textContent));
  }

  // Les prix, la ligne « Fromage ET dessert », La carte et le téléphone sont dans le bloc fixe « Les formules » du site :
  // rien de tout cela n'est répété ici.
  function afficher(r) {
    var bas = hote.querySelector('.damier.b');
    var milieu = el('div', { class: 'bds-mj' });
    var m = r.m;
    if (titreUtile()) milieu.appendChild(el('h2', { text: 'Le menu du jour' }));
    if (m) {
      // Date en gras, puis l'heure de la dernière publication ou republication (heure de Paris, donnée par le serveur)
      milieu.appendChild(el('div', { class: 'date' }, el('b', { text: jourLong(r.d) }), r.maj ? ' ' : null, r.maj ? el('span', { text: '· mis à jour à ' + r.maj }) : null));
      // Desserts : desserts du jour, puis fromages du jour et faisselle (lignes fixes)
      var fro = r.fro || {}, desserts = (m.s || []).slice();
      if (fro.nb > 0) desserts.push({ n: fro.nb > 1 ? 'Sélection de ' + fro.nb + ' fromages du jour' : 'Fromage du jour', d: (m.fr || []).filter(Boolean).join(', ') });
      if (fro.fa && fro.fa.n) desserts.push({ n: fro.fa.n, d: fro.fa.d });
      [['Entrées', m.e], ['Plats', m.p], ['Desserts', desserts]].forEach(function (x) { var b = rubrique(x[0], x[1]); if (b) milieu.appendChild(b); });
    } else {
      milieu.appendChild(el('p', { class: 'repli', text: r.repli || 'Menu du jour à découvrir sur place, du lundi au samedi midi' }));
    }
    // On remplace seulement ce qu'il y a entre les deux damiers du site.
    Array.prototype.slice.call(hote.children).forEach(function (c) { if (!/\bdamier\b/.test(c.className)) hote.removeChild(c); });
    hote.insertBefore(milieu, bas || null);
  }

  var ctrl = window.AbortController ? new AbortController() : null;
  var coupe = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
  fetch(API, { method: 'POST', body: JSON.stringify({ a: 'menuPublic', p: {}, e: ENV }), redirect: 'follow', credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
    .then(function (x) { return x.json(); })
    .then(function (res) { clearTimeout(coupe); if (res && res.ok && res.r) afficher(res.r); }, function () { clearTimeout(coupe); /* repli du site gardé */ });
})();
