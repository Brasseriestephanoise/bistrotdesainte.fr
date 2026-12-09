/* Menu du jour sur la page « Le midi » du site – Le Bistrot de Sainté (bloc 6).
 * Inséré par le site dans <div id="menu-du-jour"> ; garde les damiers du site et remplace seulement le texte du milieu.
 * Si le moteur ne répond pas (8 s) ou n'est pas branché, le texte de repli du site reste tel quel.
 * Tout texte est inséré par textContent (jamais de HTML). Aucune adresse e-mail dans ce fichier. */
(function () {
  'use strict';
  var API = 'https://script.google.com/macros/s/AKfycbxA6XvZkjIAhzzRnZy_1BQKNdgM8cCl94oXxFL6Y5MKwIdLyQc9OQQSXJORJXX0A8Ml/exec', ENV = 'test';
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
  function euros(v) {
    var s = String(v == null ? '' : v).trim(), n = Number(s.replace(',', '.'));
    if (!s || !isFinite(n)) return s;
    return (Math.round(n) === n ? String(n) : n.toFixed(2).replace(/0$/, '').replace('.', ',')) + ' €';
  }
  function jourLong(d) {
    var p = String(d).split('-');
    var t = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    return t.charAt(0).toUpperCase() + t.slice(1);   // « Mercredi 9 décembre » : mois en minuscules
  }

  // Styles propres au bloc (préfixe bds-mj), couleurs reprises des variables du site.
  if (!document.getElementById('bds-mj-css')) {
    document.head.appendChild(el('style', { id: 'bds-mj-css', text:
      '.bds-mj{text-align:center}' +
      '.bds-mj .date{margin:.2em 0 0;color:#A2762A}' +
      '.bds-mj .maj{margin:0 0 1em;color:#6b6b6b;font-size:.8em}' +
      '.bds-mj .prix{display:flex;flex-wrap:wrap;justify-content:center;gap:.4em 1.6em;margin:0 0 1.2em;font-size:.95em}' +
      '.bds-mj .prix b{color:var(--vert,#105E35)}' +
      '.bds-mj h4{margin:1.2em 0 .4em;letter-spacing:.06em;color:var(--vert,#105E35);font-weight:700}' +
      '.bds-mj .plat{margin:.15em 0}.bds-mj .plat b{font-weight:600}' +
      '.bds-mj .desc{display:block;font-size:.9em;opacity:.8}' +
      '.bds-mj .veg{display:inline-block;margin-left:.45em;padding:0 .55em;border:1.5px solid var(--vert,#105E35);border-radius:10px;font-size:.62em;font-weight:700;letter-spacing:.08em;vertical-align:.25em;color:var(--vert,#105E35)}' +
      '.bds-mj .inc{color:#A2762A;font-weight:700;font-size:.9em;margin:.3em 0 0}' +
      '.bds-mj .ou{font-style:italic;opacity:.6;font-size:.85em;margin:.1em 0}' +
      '.bds-mj .carte{list-style:none;padding:0;margin:0}.bds-mj .carte li{margin:.3em 0}' +
      '.bds-mj .carte .p{color:var(--or,#9a7a2e);font-weight:600;margin-right:.5em}'
    }));
  }

  function rubrique(titre, liste) {
    if (!liste || !liste.length) return null;
    var b = el('div', null, el('h4', { text: titre }));
    liste.forEach(function (x, i) {
      if (i > 0) b.appendChild(el('div', { class: 'ou', text: 'ou' }));
      b.appendChild(el('div', { class: 'plat' }, el('b', { text: x.n }), x.v ? el('span', { class: 'veg', text: 'VÉGÉ' }) : null,
        x.d ? el('span', { class: 'desc', text: x.d }) : null));
    });
    return b;
  }

  function afficher(r) {
    var bas = hote.querySelector('.damier.b');
    var milieu = el('div', { class: 'bds-mj' });
    var m = r.m, p = r.prix || {};
    if (m) {
      milieu.appendChild(el('h3', { text: 'Formule du jour' }));
      milieu.appendChild(el('p', { class: 'date', text: jourLong(r.d) }));
      // Heure de la dernière publication ou republication (heure de Paris, donnée par le serveur), seulement sur le site
      milieu.appendChild(el('p', { class: 'maj', text: r.maj ? 'Mis à jour à ' + r.maj : '' }));
      milieu.appendChild(el('div', { class: 'prix' },
        p.complete ? el('span', null, 'Entrée + plat + dessert : ', el('b', { text: euros(p.complete) })) : null,
        p.deux ? el('span', null, 'Entrée + plat ou plat + dessert : ', el('b', { text: euros(p.deux) })) : null,
        p.plat ? el('span', null, 'Plat du jour : ', el('b', { text: euros(p.plat) })) : null));
      // Desserts : desserts du jour, puis fromages du jour et faisselle (lignes fixes), puis la ligne d'incitation
      var fro = r.fro || {}, desserts = (m.s || []).slice();
      if (fro.nb > 0) desserts.push({ n: fro.nb > 1 ? 'Sélection de ' + fro.nb + ' fromages du jour' : 'Fromage du jour', d: (m.fr || []).filter(Boolean).join(', ') });
      if (fro.fa && fro.fa.n) desserts.push({ n: fro.fa.n, d: fro.fa.d });
      [['Entrées', m.e], ['Plats', m.p], ['Desserts', desserts]].forEach(function (x) { var b = rubrique(x[0], x[1]); if (b) milieu.appendChild(b); });
      if (fro.inc && desserts.length) milieu.appendChild(el('p', { class: 'inc', text: fro.inc }));
    } else {
      milieu.appendChild(el('h3', { text: 'Le menu du jour' }));
      milieu.appendChild(el('p', { text: r.repli || '' }));
    }
    if (r.carte && r.carte.length) {
      var ul = el('ul', { class: 'carte' });
      r.carte.forEach(function (c) {
        ul.appendChild(el('li', null, c.p ? el('span', { class: 'p', text: /€/.test(c.p) ? c.p : euros(c.p) }) : null, el('b', { text: c.n }),
          c.d ? el('span', { class: 'desc', text: c.d }) : null));
      });
      milieu.appendChild(el('div', null, el('h4', { text: 'La carte' }), ul));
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
