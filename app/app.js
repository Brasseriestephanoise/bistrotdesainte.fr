/* Module de réservation – Le Bistrot de Sainté · pages (servies par GitHub Pages)
 * Règles (bloc 4) : affichage immédiat depuis la copie locale, un seul appel serveur à la fois,
 * actions visibles tout de suite puis envoyées en arrière-plan (file d'envoi gardée et renvoyée), jamais « enregistré » avant le serveur.
 * Sécurité : tout texte est inséré par textContent (jamais innerHTML). */
(function () {
  'use strict';

  var C = window.CONFIG || {};
  var PFX = 'bdr:' + (C.env || 'x') + ':';
  var S = {
    jeton: null, session: null, date: null, jour: null, connus: null, nouveaux: {}, modale: 0, ecran: 'jour',
    derniere: 0, essais: 0, envoiEnCours: false, minuteurFile: null
  };
  window.__mesures = {};

  /* ---------------- Outils ---------------- */
  function lsGet(k) { try { return window.localStorage.getItem(PFX + k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(PFX + k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { window.localStorage.removeItem(PFX + k); } catch (e) { /* rien */ } }
  function lsJson(k) { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } }
  function lsCles() { var out = []; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(PFX) === 0) out.push(k.slice(PFX.length)); } } catch (e) { /* rien */ } return out; }

  function el(tag, props) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) ajouter(e, arguments[i]);
    return e;
  }
  function ajouter(p, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { ajouter(p, x); }); return; }
    p.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  function vider(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function $(id) { return document.getElementById(id); }

  function toast(t, ms) {
    var b = $('toast'); b.textContent = t; b.classList.remove('cache');
    clearTimeout(toast._t); toast._t = setTimeout(function () { b.classList.add('cache'); }, ms || 3200);
  }

  function minutes(h) { var p = String(h).split(':'); return Number(p[0]) * 60 + Number(p[1]); }
  function hhmm(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
  function creneaux(d, f) { var o = []; for (var m = minutes(d); m <= minutes(f); m += 15) o.push(hhmm(m)); return o; }
  function ymd(dt) { return dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2); }
  function versDate(s) { var p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
  function decaler(s, n) { var d = versDate(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function libDate(s) { return versDate(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  /** Première lettre en majuscule seulement (« Mercredi 9 décembre ») : le mois reste en minuscules. */
  function maj1(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }
  function libCourt(s) { return versDate(s).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function jourSemaine(s) { var j = versDate(s).getUTCDay(); return j === 0 ? 7 : j; }
  /** v2.6.8 : date du jour calculée sur l'appareil, à l'heure de Paris, à chaque appel. (Avant : la date donnée par le serveur au dernier
   *  rafraîchissement de l'écran du jour, restée figée des jours sur une tablette laissée sur l'écran Menu : incident du 28/12.) */
  function aujourdhui() {
    try {
      var o = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
        .forEach(function (x) { o[x.type] = x.value; });
      if (o.year && o.month && o.day) return o.year + '-' + o.month + '-' + o.day;
    } catch (e) { /* navigateur sans fuseaux horaires : date de l'appareil */ }
    return ymd(new Date());
  }
  function attendre(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function normaliser(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }
  function nouvelId() {
    var a = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', r = '';
    var b = new Uint8Array(8); (window.crypto || window.msCrypto).getRandomValues(b);
    for (var i = 0; i < b.length; i++) r += a[b[i] % 36];
    return 'R' + Date.now().toString(36).toUpperCase() + r;
  }

  var LIB = {
    s: { c: 'Confirmée', a: 'Arrivée', p: 'Partie', x: 'Absent', n: 'Annulée' },
    z: { i: 'Intérieur', t: 'Terrasse', x: 'Indifférent' },
    v: { b: '🍷 Boire', m: '🍽 Manger', d: '🍷🍽 Les deux', r: '' },
    o: { t: '☎ Tél.', c: 'Comptoir', s: 'Site', g: 'Google' }
  };

  /* ---------------- Échanges avec le moteur : un seul appel à la fois ---------------- */
  var chaine = Promise.resolve();
  function appel(a, p, o) {
    var pr = chaine.then(function () { return envoyer(a, p || {}, o); });
    chaine = pr.catch(function () { /* la chaîne continue */ });
    return pr;
  }

  /** o.delai : attente maximale en ms (30 s par défaut ; plus long pour les publications, qui ont leur fenêtre d'attente). */
  function envoyer(a, p, o) {
    if (!C.api) return Promise.reject(erreur('Le moteur n\'est pas encore branché sur cette page.', false));
    S.derniere = Date.now();
    var ctrl = window.AbortController ? new AbortController() : null;
    var lent = setTimeout(function () { bandeauLent(true); }, 8000);
    var coupe = setTimeout(function () { if (ctrl) ctrl.abort(); }, (o && o.delai) || 30000);
    var corps = JSON.stringify({ a: a, p: p, j: S.jeton, s: S.session ? S.session.s : null, e: C.env });
    return fetch(C.api, { method: 'POST', body: corps, redirect: 'follow', signal: ctrl ? ctrl.signal : undefined, credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        clearTimeout(lent); clearTimeout(coupe); bandeauLent(false);
        if (!res || !res.ok) {
          if (res && res.c === 'APPAREIL') oublierAppareil();
          if (res && res.c === 'SESSION') oublierSession();
          throw erreur((res && res.m) || 'Erreur.', false, res && res.c);
        }
        return res.r;
      }, function (e) {
        clearTimeout(lent); clearTimeout(coupe);
        if (e && e.serveur === false) throw e;
        bandeauLent(true);
        diagnostiquer();
        throw erreur('Pas de réponse du serveur.', true);
      });
  }
  function erreur(m, reseau, code) { var e = new Error(m); e.reseau = !!reseau; e.serveur = false; e.code = code || ''; return e; }

  function bandeauLent(oui) {
    S.lent = oui; if (!oui) S.diag = null; majBandeau();
  }

  /* v2.6.8 (4b) : « Internet du bistrot coupé » ou « serveur Google injoignable » ? On interroge le site lui-même (GitHub) :
     s'il répond, Internet fonctionne et c'est le serveur Google qui ne répond pas. */
  var DIAG = {
    internet: 'Internet du bistrot semble coupé (ou très lent) : vérifiez la box et le Wi-Fi de la tablette.',
    google: 'Internet fonctionne, mais le serveur Google ne répond pas (panne chez Google, en général quelques minutes).'
  };
  function diagnostic() {
    if (navigator.onLine === false) return Promise.resolve('internet');
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 6000);
    return fetch('config.js?verif=' + Date.now(), { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function () { clearTimeout(t); return 'google'; }, function () { clearTimeout(t); return 'internet'; });
  }
  function diagnostiquer() {
    if (S.diagEnCours) return;
    S.diagEnCours = true;
    diagnostic().then(function (k) { S.diagEnCours = false; if (S.lent) { S.diag = k; majBandeau(); } });
  }
  function majBandeau() {
    var b = vider($('bandeau'));
    var n = fileLire().length;
    if (S.lent) {
      b.appendChild(el('span', { text: navigator.onLine === false || S.diag === 'internet' ? 'Internet du bistrot coupé : les actions sont gardées et partiront au retour du réseau.'
        : S.diag === 'google' ? 'Serveur Google injoignable (Internet fonctionne) : les actions sont gardées et repartiront toutes seules.' : 'Connexion lente, on réessaie…' }));
      b.appendChild(el('button', { text: 'Réessayer', onclick: function () { S.lent = false; majBandeau(); traiterFile(true); if (S.ecran === 'jour') rafraichir(); } }));
    }
    if (n) b.appendChild(el('span', { text: n + ' modification' + (n > 1 ? 's' : '') + ' en attente d\'envoi (renvoi automatique)' }));
    b.classList.toggle('cache', !S.lent && !n);
  }

  /* ---------------- Copies locales ---------------- */
  function copie(date) { return lsJson('j:' + date); }
  function garderCopie(j) { lsSet('j:' + j.d, JSON.stringify(j)); if (j.g) lsSet('g', JSON.stringify({ g: j.g, rv: j.rv })); }
  function purgerCopies() {
    var auj = aujourdhui(), min = decaler(auj, -1), max = decaler(auj, 14);
    lsCles().forEach(function (k) { if (k.indexOf('j:') === 0) { var d = k.slice(2); if ((d < min || d > max) && d !== S.date) lsDel(k); } });
  }
  function reglages() { return (S.jour && S.jour.g) || (lsJson('g') || {}).g || { ci: 80, ct: 80, to: false, jo: '1,2,3,4,5,6', fe: '', md: '12:00', mf: '13:45', sd: '17:00', sm: '21:30', sb: '23:00', da: 20 }; }

  /* ---------------- File d'envoi (actions faites hors ligne ou en attente) ---------------- */
  function fileLire() { return lsJson('file') || []; }
  function fileEcrire(f) { lsSet('file', JSON.stringify(f)); majBandeau(); }

  function mettreEnFile(op) {
    op.k = op.k || nouvelId();
    var f = fileLire(); f.push(op); fileEcrire(f);
    if (S.ecran === 'jour') rendreJour();
    traiterFile();
  }

  function traiterFile(maintenant) {
    if (S.envoiEnCours) return;
    var f = fileLire();
    if (!f.length) return;
    if (S.minuteurFile && !maintenant) return;
    clearTimeout(S.minuteurFile); S.minuteurFile = null;
    S.envoiEnCours = true;
    var op = f[0];
    appel(op.a, op.p).then(function (r) {
      S.envoiEnCours = false; S.essais = 0;
      retirerOp(op.k);
      appliquerJours(r.jours);
      if (op.a === 'menuEnregistrer') menuEnregistre(op, r);
      if (op.ok) toast(op.ok);
      traiterFile();
    }, function (e) {
      S.envoiEnCours = false;
      if (e.reseau) {
        S.essais++;
        var attente = Math.min(60000, 5000 * Math.pow(2, S.essais - 1));
        S.minuteurFile = setTimeout(function () { S.minuteurFile = null; traiterFile(); }, attente);
      } else {
        retirerOp(op.k);
        toast((op.lib ? op.lib + ' : ' : '') + e.message + ' (annulé)', 6000);
        if (S.ecran === 'jour') rafraichir();
        traiterFile();
      }
      majBandeau();
    });
  }
  function retirerOp(k) { fileEcrire(fileLire().filter(function (o) { return o.k !== k; })); }

  function appliquerJours(jours) {
    if (!jours) return;
    Object.keys(jours).forEach(function (d) {
      var c = copie(d) || { d: d };
      c.v = jours[d].v; c.j = jours[d].j;
      if (S.jour && S.jour.d === d) { S.jour.v = c.v; S.jour.j = c.j; c = S.jour; }
      garderCopie(c);
      (S.connus = S.connus || {});
      if (S.jour && S.jour.d === d) c.j.r.forEach(function (x) { S.connus[x.i] = 1; });
    });
    if (S.ecran === 'jour') rendreJour();
  }

  /** Le jour tel qu'affiché : données du serveur + actions encore dans la file d'envoi. */
  function jourAffiche() {
    var base = S.jour && S.jour.j ? S.jour.j : { r: [] };
    var items = base.r.map(function (x) { return Object.assign({}, x); });
    var f = fileLire();
    f.forEach(function (op) {
      if (op.a === 'statut') items.forEach(function (x) { if (x.i === op.p.i) { x.s = op.p.s; x.att = 1; } });
      if (op.a === 'enregistrer') {
        items = items.filter(function (x) { return x.i !== op.p.i; });
        if (op.p.d === S.date) items.push(Object.assign({}, op.item, { att: 1 }));
      }
    });
    items.sort(function (a, b) { return a.h.localeCompare(b.h); });
    return { r: items, st: f.length ? stats(items) : (base.st || stats(items)) };
  }

  function stats(items) {
    var st = { m: { nb: 0, att: 0, arr: 0, int: 0, ter: 0 }, s: { nb: 0, att: 0, arr: 0, int: 0, ter: 0 } };
    items.forEach(function (it) {
      var s = st[it.sv];
      if (it.s === 'n' || it.s === 'x') return;
      s.nb++; s.att += it.c;
      if (it.s === 'a' || it.s === 'p') s.arr += it.c;
      if (it.s === 'c' || it.s === 'a') { if (it.z === 't') s.ter += it.c; else s.int += it.c; }
    });
    return st;
  }

  /* ---------------- Démarrage ---------------- */
  function demarrer() {
    S.jeton = lsGet('appareil');
    var ses = lsJson('session');
    if (ses && ses.expire > Date.now()) S.session = ses; else lsDel('session');
    try { if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js'); } catch (e) { /* rien */ }
    if ($('version')) $('version').textContent = (C.version || '') + (C.env === 'test' ? ' · TEST' : '');
    window.addEventListener('hashchange', route);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (S.ecran === 'jour' && !S.modale && !S.attente) rafraichir(true);
      majBandeauDate();
      if (Date.now() - (S.verifVersion || 0) > 60000) verifierVersion();
    });
    setInterval(verifierVersion, 15 * 60000);
    setTimeout(verifierVersion, 5000);
    setInterval(majBandeauDate, 60000);
    window.addEventListener('online', function () { traiterFile(true); });
    setInterval(function () {
      if (document.hidden || S.modale || S.attente || S.ecran !== 'jour' || fileLire().length || !(S.jeton || S.session)) return;
      rafraichir(true);
    }, 30000);
    setInterval(reveil, 60000);
    route();
    traiterFile();
    majBandeau();
  }

  /** Réveil du serveur toutes les 5 minutes pendant les heures d'ouverture (évite le démarrage « à froid »). */
  function reveil() {
    var h = new Date().getHours();
    if (h < 10 || h > 23 || Date.now() - S.derniere < 300000 || S.envoiEnCours || S.attente) return;
    appel('ping', {}).catch(function () { /* silencieux */ });
  }

  /* ---------------- v2.6.8 : mise à jour de l'appli (bandeau « Nouvelle version ») ---------------- */
  /** Toutes les 15 min et au retour sur l'appli : config.js du site (jamais gardé) donne la version en ligne. */
  function verifierVersion() {
    if (!C.version || !window.fetch) return;
    S.verifVersion = Date.now();
    fetch('config.js?verif=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
      var m = String(t).match(/version:\s*'([^']+)'/);
      if (!m || m[1] === C.version) return;
      S.nouvelleVersion = m[1];
      try { navigator.serviceWorker.getRegistration().then(function (g) { if (g) g.update(); }).catch(function () { /* rien */ }); } catch (e) { /* rien */ }
      majBandeauVersion();
    }, function () { /* hors ligne : on réessaiera */ });
  }
  function majBandeauVersion() {
    var b = $('maj-appli');
    if (!b) return;
    vider(b);
    if (!S.nouvelleVersion) { b.classList.add('cache'); return; }
    b.appendChild(el('span', { text: 'Nouvelle version de l\'appli (' + S.nouvelleVersion + ') : rechargez pour l\'avoir.' }));
    b.appendChild(el('button', { text: 'Recharger', onclick: recharger }));
    b.classList.remove('cache');
  }
  function recharger() {
    if (S.attente) { toast('Attendez la fin de la publication.'); return; }
    var fait = false;
    function go() { if (!fait) { fait = true; location.reload(); } }
    setTimeout(go, 4000);
    try { navigator.serviceWorker.getRegistration().then(function (g) { return g && g.update(); }).then(go, go); } catch (e) { go(); }
  }

  function route() {
    var h = location.hash || '#/';
    if (S.modale) fermerToutes();
    if (h.indexOf('#/patron') === 0) return ecranPatron(h.split('/')[2] || '');
    if (!S.jeton && !S.session) return ecranBienvenue();
    var mm = h.match(/^#\/menu(?:\/(\d{4}-\d{2}-\d{2}))?$/);
    if (mm) return ecranMenu(mm[1]);
    var m = h.match(/^#\/jour\/(\d{4}-\d{2}-\d{2})$/);
    ecranJour(m ? m[1] : (S.date || ymd(new Date())));
  }
  function aller(h) { if (location.hash === h) route(); else location.hash = h; }

  function entete(titre, actions) {
    $('titre-ecran').textContent = titre || '';
    var n = vider($('h-actions'));
    ajouter(n, actions || []);
  }

  /* ---------------- Écran d'accueil d'un appareil non autorisé ---------------- */
  function ecranBienvenue() {
    S.ecran = 'bienvenue';
    entete('', []);
    var app = vider($('app'));
    app.appendChild(el('div', { class: 'page' }, el('div', { class: 'panneau' },
      el('h2', { text: 'Appareil non autorisé' }),
      el('p', { text: 'Demandez à un patron : il se connecte une fois sur cet appareil et l\'autorise ; l\'équipe l\'utilise ensuite sans identifiant.' }),
      C.env === 'test' ? el('p', { class: 'avert', text: 'Copie de TEST : données fictives uniquement.' }) : null,
      el('button', { class: 'btn principal', text: 'Connexion patron', onclick: function () { aller('#/patron'); } }))));
  }

  /* ---------------- Écran du jour ---------------- */
  function ecranJour(date) {
    S.ecran = 'jour';
    if (S.date !== date) { S.connus = null; }
    S.date = date;
    var c = copie(date);
    if (c && c.j) { S.jour = c; rendreJour(); window.__mesures.local = performance.now(); }
    else { S.jour = { d: date, j: null }; rendreJour(); }
    rafraichir();
    purgerCopies();
  }

  function rafraichir(silencieux) {
    var date = S.date;
    var c = S.jour && S.jour.d === date && S.jour.j ? S.jour : null;
    var g = lsJson('g');
    return appel('jour', { d: date, v: c ? c.v : 0, rv: g ? g.rv : '' }).then(function (r) {
      if (S.date !== date) return;
      if (r.m === 0 && c) { c.auj = r.auj; c.h = r.h; c.mj = r.mj; garderCopie(c); }
      else {
        var nouv = {};
        if (S.connus && silencieux) r.j.r.forEach(function (x) { if (!S.connus[x.i]) nouv[x.i] = x; });
        S.nouveaux = nouv;
        var ids = Object.keys(nouv);
        if (ids.length === 1) toast('Nouvelle réservation : ' + nouv[ids[0]].n + ' (' + nouv[ids[0]].c + ' p., ' + nouv[ids[0]].h + ')');
        else if (ids.length > 1) toast(ids.length + ' nouvelles réservations');
        S.jour = r; garderCopie(r);
      }
      S.connus = {}; S.jour.j.r.forEach(function (x) { S.connus[x.i] = 1; });
      if (S.ecran === 'jour') rendreJour();
      window.__mesures.frais = performance.now();
    }, function (e) { if (!silencieux && !e.reseau) toast(e.message, 5000); });
  }

  function rendreJour() {
    var date = S.date, auj = aujourdhui();
    entete('', [
      el('div', { class: 'nav' },
        el('button', { class: 'hb', 'aria-label': 'Jour précédent', text: '◀', onclick: function () { aller('#/jour/' + decaler(date, -1)); } }),
        el('div', { class: 'date', text: date === auj ? 'Aujourd\'hui · ' + maj1(libDate(date)) : maj1(libDate(date)) }),
        el('button', { class: 'hb', 'aria-label': 'Jour suivant', text: '▶', onclick: function () { aller('#/jour/' + decaler(date, 1)); } }),
        date !== auj ? el('button', { class: 'hb', text: 'Aujourd\'hui', onclick: function () { aller('#/jour/' + auj); } }) : null),
      el('button', { class: 'hb', text: '🔍', 'aria-label': 'Rechercher', onclick: ouvrirRecherche }),
      el('button', { class: 'hb', text: 'Menu du jour', onclick: function () { aller('#/menu'); } }),
      el('button', { class: 'hb', text: 'Patron', onclick: function () { aller('#/patron'); } }),
      el('button', { class: 'hb principal', text: '+ Réservation', onclick: function () { ouvrirFormulaire(null); } })
    ]);
    var app = vider($('app'));
    if (C.env === 'test') app.appendChild(el('div', { class: 'info', text: 'Copie de TEST — données fictives uniquement.' }));
    if (!S.jour || !S.jour.j) { app.appendChild(el('div', { class: 'squelette', text: 'Chargement du ' + libDate(date) + '…' })); return; }
    var g = reglages();
    if (g.jo.split(',').indexOf(String(jourSemaine(date))) < 0 || (g.fe || '').split(',').indexOf(date) >= 0) app.appendChild(el('div', { class: 'info', text: 'Jour normalement fermé.' }));
    var ja = jourAffiche();
    var mj = S.jour.mj;
    if (mj && mj.pub && mj.rap && mj.sto === 0 && date === auj) {
      var n = new Date(), hm = ('0' + n.getHours()).slice(-2) + ':' + ('0' + n.getMinutes()).slice(-2);
      if (hm >= mj.rap) app.appendChild(el('div', { class: 'avert', style: 'display:flex;justify-content:space-between;align-items:center;gap:10px' },
        el('span', { text: 'Le menu du midi est publié, mais pas encore la story Instagram / Facebook.' }),
        el('button', { class: 'act', text: 'Publier la story', onclick: function () { aller('#/menu'); } })));
    }
    var mjb = blocMenuMidi(S.jour.mj, date);
    if (mjb) app.appendChild(mjb);
    app.appendChild(el('main', { class: 'jour' }, blocService(ja, 'm', 'Midi'), blocService(ja, 's', 'Soir')));
    app.appendChild(el('footer', { text: (S.session ? S.session.email : (lsGet('nom-appareil') || 'Appareil')) + ' · ' + (C.version || '') + (S.jour.h ? ' · à jour à ' + S.jour.h : ' · copie locale') }));
  }

  /** Menu du midi en bref sur l'écran du jour (v2.1) : plats avec VÉGÉ, et les fromages du jour bien visibles pour la salle. */
  function blocMenuMidi(mj, date) {
    if (!mj) return null;
    function ligne(t, liste) {
      if (!liste || !liste.length) return null;
      return el('div', { class: 'mm-l' }, el('b', { text: t }), liste.map(function (x, i) {
        return el('span', null, i ? ' · ' : '', x.n, x.v ? el('span', { class: 'vege', text: 'VÉGÉ' }) : null);
      }));
    }
    return el('section', { class: 'menu-midi' },
      el('div', { class: 'mm-tete' }, el('span', { class: 's-titre', text: 'Menu du midi' }),
        el('span', { class: 'aide', text: mj.pub ? 'publié' : 'brouillon, pas encore publié' }),
        el('button', { class: 'act', text: 'Ouvrir', onclick: function () { aller('#/menu/' + date); } })),
      mj.fr && mj.fr.length ? el('div', { class: 'mm-fro' }, el('b', { text: 'Fromages du jour : ' }), mj.fr.join(' · ')) : null,
      ligne('Entrées', mj.e), ligne('Plats', mj.p), ligne('Desserts', mj.s),
      mj.cj && mj.cj.length ? el('div', { class: 'mm-l' }, el('b', { text: 'À la carte' }), mj.cj.map(function (x, i) { return el('span', null, i ? ' · ' : '', x.n + ' : ' + x.d); })) : null);
  }

  function blocService(ja, k, titre) {
    var st = ja.st[k], g = reglages();
    var items = ja.r.filter(function (x) { return x.sv === k; });
    var libres = g.ci - st.int;
    var tete = el('div', { class: 's-tete' },
      el('span', { class: 's-titre', text: titre }),
      el('span', { class: 's-stat' }, el('b', { text: String(st.att) }), ' couverts attendus'),
      el('span', { class: 's-stat' }, el('b', { text: String(st.arr) }), ' arrivés'),
      el('span', { class: 's-stat' + (libres < 0 ? ' alerte' : '') }, el('b', { text: String(libres) }), ' places libres intérieur / ' + g.ci),
      (st.ter || g.to) ? el('span', { class: 's-stat' }, 'Terrasse ', el('b', { text: String(st.ter) }), ' couv.') : null);
    return el('section', { class: 'service' }, tete, items.length ? items.map(carte) : el('div', { class: 'vide', text: 'Aucune réservation' }));
  }

  function enRetard(x) {
    if (x.s !== 'c' || S.date !== aujourdhui() || !S.jour.h) return false;
    var maintenant = new Date(); var m = maintenant.getHours() * 60 + maintenant.getMinutes();
    return m > minutes(x.h) + (reglages().da || 20);
  }

  function carte(x) {
    var retard = enRetard(x);
    var b = [];
    if (x.att) b.push(el('span', { class: 'badge att', text: 'envoi…' }));
    if (x.s !== 'c') b.push(el('span', { class: 'badge st', text: LIB.s[x.s] }));
    if (retard) b.push(el('span', { class: 'badge retard', text: 'En retard' }));
    if (x.al) b.push(el('span', { class: 'badge al', text: 'Allergie : ' + x.al }));
    if (LIB.v[x.v]) b.push(el('span', { class: 'badge', text: LIB.v[x.v] }));
    b.push(el('span', { class: 'badge', text: LIB.z[x.z] }));
    b.push(el('span', { class: 'badge', text: LIB.o[x.o] || '' }));
    if (x.t) b.push(el('span', { class: 'badge', text: x.t }));
    if (x.ef) b.push(el('span', { class: 'badge', text: 'effacement prévu' }));
    var act = [];
    function bt(t, cl, s) { return el('button', { class: 'act ' + cl, text: t, onclick: function () { changerStatut(x, s); } }); }
    if (x.s === 'c') { act.push(bt('Arrivé', 'vert', 'a')); act.push(bt('Absent', 'rouge', 'x')); }
    else if (x.s === 'a') act.push(bt('Parti', 'gris', 'p'));
    else act.push(bt('Rétablir', '', x.s === 'p' ? 'a' : 'c'));
    return el('div', { class: 'carte s-' + x.s + (retard ? ' retard' : '') + (x.att ? ' attente' : '') + (S.nouveaux[x.i] ? ' nouveau' : '') },
      el('div', { class: 'c-heure', text: x.h }),
      el('div', { class: 'c-corps', onclick: function () { ouvrirFormulaire(x); } },
        el('div', { class: 'c-l1' }, el('span', { class: 'c-nom', text: x.n }), el('span', { class: 'c-couv', text: x.c + ' p.' })),
        el('div', { class: 'c-badges' }, b),
        x.no ? el('div', { class: 'c-note', text: x.no }) : null),
      el('div', { class: 'c-actions' }, act));
  }

  /** Changement de statut : visible tout de suite, envoyé en arrière-plan. Pas de confirmation : « Rétablir » corrige d'un geste. */
  function changerStatut(x, s) {
    var t0 = performance.now();
    mettreEnFile({ a: 'statut', p: { i: x.i, s: s }, d: x.d, lib: x.n });
    window.__mesures.action = performance.now() - t0;
  }

  /* ---------------- Fenêtres ---------------- */
  function modale(contenu) {
    S.modale++;
    var voile = el('div', { class: 'voile modale' });
    var boite = el('div', { class: 'boite' }, contenu);
    voile.appendChild(boite);
    voile.addEventListener('click', function (ev) { if (ev.target === voile) fermer(); });
    document.body.appendChild(voile);
    function fermer() { if (voile.parentNode) { voile.parentNode.removeChild(voile); S.modale = Math.max(0, S.modale - 1); } }
    return { fermer: fermer, boite: boite };
  }
  function fermerToutes() { Array.prototype.slice.call(document.querySelectorAll('.voile.modale')).forEach(function (v) { v.parentNode.removeChild(v); }); S.modale = 0; }

  /** Confirmation qui dit exactement ce qui va se passer. motCle : texte à retaper pour les actions lourdes. */
  function confirmer(titre, lignes, libOk, motCle) {
    return new Promise(function (resolve) {
      var saisie = motCle ? el('input', { placeholder: 'Tapez ' + motCle, autocomplete: 'off' }) : null;
      var ok = el('button', { class: 'btn principal', text: libOk || 'Confirmer', disabled: !!motCle, onclick: function () { m.fermer(); resolve(true); } });
      if (saisie) saisie.addEventListener('input', function () { ok.disabled = saisie.value.trim().toUpperCase() !== motCle; });
      var m = modale([el('h2', { text: titre }), lignes.map(function (l) { return el('div', { class: 'avert', text: l }); }),
        saisie ? el('div', { class: 'champ' }, el('label', { text: 'Pour confirmer, tapez ' + motCle }), saisie) : null,
        el('div', { class: 'pied' }, el('div', { class: 'droite' }, el('button', { class: 'btn', text: 'Retour', onclick: function () { m.fermer(); resolve(false); } }), ok))]);
    });
  }

  /**
   * v2.6.8 : fenêtre d'attente d'une publication (maquette validée par Benjamin le 28/12). Elle couvre tout l'écran, en-tête compris,
   * et ne se ferme pas (ni clic à côté, ni bouton) avant le résultat : les boutons Publier / Republier sont inaccessibles.
   * La jauge est estimée par étapes : l'avancement réel de l'envoi ne peut pas être lu (pour le lire, le navigateur doit d'abord
   * poser une question préalable au serveur Google, qui n'y répond pas, et l'envoi échouerait).
   * etape(texte, de, a, tau, suite) : la jauge va de « de » vers « a » sans l'atteindre (constante de temps tau, en s) ;
   * suite = { apres: s, texte, de, a, tau, suite } enchaîne l'étape suivante au bout de « apres » secondes.
   */
  function fenetreAttente(titre) {
    S.attente = (S.attente || 0) + 1;
    var barre = el('div'), jauge = el('div', { class: 'jauge', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, barre);
    var h = el('h2', { text: titre }), sous = el('div', { class: 'j-sous', text: 'Ne touchez à rien' });
    var pct = el('div', { class: 'j-pct', text: '0 %' }), etape = el('div', { class: 'j-etape' });
    var corps = el('div', { class: 'j-corps' }), pied = el('div', { class: 'pied', style: 'justify-content:center' });
    var voile = el('div', { class: 'voile attente', role: 'dialog', 'aria-modal': 'true', 'aria-label': titre }, el('div', { class: 'boite' }, h, sous, jauge, pct, etape, corps, pied));
    document.body.appendChild(voile);
    var avantQuitter = window.onbeforeunload;
    window.onbeforeunload = function (ev) { ev.preventDefault(); ev.returnValue = 'Publication en cours'; return 'Publication en cours'; };
    var cur = 0, ph = null, minuteur = setInterval(tic, 250);
    function poser(x) {
      cur = Math.max(cur, Math.min(100, x));
      barre.style.width = cur.toFixed(1) + '%'; pct.textContent = Math.floor(cur) + ' %'; jauge.setAttribute('aria-valuenow', String(Math.floor(cur)));
    }
    function tic() {
      if (!ph) return;
      var t = (Date.now() - ph.t0) / 1000;
      poser(ph.de + (ph.a - ph.de) * (1 - Math.exp(-t / ph.tau)));
      if (ph.suite && t >= ph.suite.apres) { var x = ph.suite; aEtape(x.texte, x.de, x.a, x.tau, x.suite); }
    }
    function aEtape(texte, de, a, tau, suite) {
      if (!minuteur) return;
      etape.textContent = texte; poser(de);
      ph = { t0: Date.now(), de: Math.max(de, cur), a: a, tau: tau || 3, suite: suite || null };
    }
    return {
      etape: aEtape,
      /** Au-delà du délai normal : jauge orange figée à 95 %, message « on vérifie ». */
      lent: function (texte) { if (!minuteur) return; ph = null; jauge.classList.add('orange'); poser(95); etape.textContent = texte; },
      /** Résultat : o = { ok, titre, lignes: [texte | { t, c }], bouton, apres } ; le bouton ferme la fenêtre. */
      fin: function (o) {
        if (!minuteur) return;
        clearInterval(minuteur); minuteur = null; ph = null;
        jauge.classList.remove('orange');
        if (o.ok) poser(100); else { jauge.classList.add(o.orange ? 'orange' : 'rouge'); pct.classList.add('cache'); h.style.color = o.orange ? 'var(--orange)' : 'var(--rouge)'; }
        h.textContent = o.titre; sous.classList.add('cache'); etape.textContent = '';
        vider(corps);
        (o.lignes || []).filter(Boolean).forEach(function (l) { corps.appendChild(el('p', { class: l.c || '', text: l.t || l })); });
        window.onbeforeunload = avantQuitter || null;
        var b = el('button', { class: 'btn principal', style: 'min-width:140px', text: o.bouton || 'OK', onclick: function () {
          if (voile.parentNode) voile.parentNode.removeChild(voile);
          S.attente = Math.max(0, (S.attente || 1) - 1);
          if (o.apres) o.apres();
        } });
        pied.appendChild(b);
        setTimeout(function () { b.focus(); }, 30);
      }
    };
  }

  function puces(options, val, choisir, terne) {
    var c = el('div', { class: 'puces' });
    function dessiner(v) {
      vider(c);
      options.forEach(function (o) {
        c.appendChild(el('button', { type: 'button', class: 'puce' + (o[0] === v ? ' on' : '') + (terne && terne(o[0]) ? ' terne' : ''), text: o[1],
          onclick: function () { choisir(o[0]); dessiner(o[0]); } }));
      });
    }
    dessiner(val); c.redessiner = dessiner; return c;
  }

  /* ---------------- Saisie / modification ---------------- */
  function ouvrirFormulaire(x) {
    var g = reglages();
    var maintenant = new Date();
    var f = x ? { i: x.i, d: x.d, sv: x.sv, h: x.h, n: x.n, t: x.t || '', e: '', c: x.c, z: x.z, v: x.v === 'r' ? '' : x.v, o: (x.o === 't' || x.o === 'c') ? x.o : 't', al: x.al || '', no: x.no || '' }
      : { i: null, d: S.date, sv: (S.date === aujourdhui() && maintenant.getHours() * 60 + maintenant.getMinutes() >= 870) ? 's' : 'm', h: '', n: '', t: '', e: '', c: 2, z: 'i', v: '', o: 't', al: '', no: '' };
    var err = el('div', { class: 'msg-err' });
    var iNom = el('input', { value: f.n, maxlength: '60', autocomplete: 'off', placeholder: 'Nom du client' });
    var iTel = el('input', { value: f.t, type: 'tel', maxlength: '25', autocomplete: 'off', placeholder: '06…' });
    var iDate = el('input', { type: 'date', value: f.d });
    var iCouv = el('input', { type: 'number', min: '1', max: '200', value: String(f.c), inputmode: 'numeric', style: 'width:90px' });
    var iHeure = el('input', { type: 'time', step: '900', value: f.h, style: 'width:130px' });
    var iAl = el('input', { value: f.al, maxlength: '80', placeholder: 'Ex. arachides (effacée après le service)' });
    var iNote = el('textarea', { maxlength: '200', placeholder: 'Anniversaire, poussette, prénom du serveur…' }); iNote.value = f.no;
    var iMail = el('input', { type: 'email', value: '', maxlength: '100', placeholder: 'Facultatif' });
    var zH = el('div'), zV = el('div', { class: 'champ' });
    var pC = puces([1, 2, 3, 4, 5, 6, 8, 10].map(function (n) { return [n, String(n)]; }), f.c, function (n) { f.c = n; iCouv.value = String(n); });
    iCouv.addEventListener('input', function () { f.c = Number(iCouv.value); pC.redessiner(f.c); });
    function heures() { return f.sv === 'm' ? creneaux(g.md, g.mf) : creneaux(g.sd, f.v === 'b' || !f.v ? g.sb : g.sm); }
    var pH;
    function dessinerH() { vider(zH); pH = puces(heures().map(function (h) { return [h, h]; }), f.h, function (h) { f.h = h; iHeure.value = h; }); zH.appendChild(pH); }
    iHeure.addEventListener('input', function () { f.h = iHeure.value; if (pH) pH.redessiner(f.h); });
    function dessinerV() {
      vider(zV); if (f.sv !== 's') return;
      zV.appendChild(el('label', { text: 'Le soir, le client vient pour' }));
      zV.appendChild(puces([['b', '🍷 Boire un verre'], ['m', '🍽 Manger'], ['d', '🍷🍽 Les deux']], f.v, function (v) { f.v = v; dessinerH(); }));
    }
    var pS = puces([['m', 'Midi'], ['s', 'Soir']], f.sv, function (s) { f.sv = s; if (f.h && heures().indexOf(f.h) < 0) { f.h = ''; iHeure.value = ''; } dessinerV(); dessinerH(); });
    var btn = el('button', { class: 'btn principal', text: x ? 'Enregistrer' : 'Réserver' });
    var pied = el('div', { class: 'pied' });
    if (x && x.s !== 'n') pied.appendChild(el('button', { class: 'btn danger', text: 'Annuler la réservation', onclick: function () {
      confirmer('Annuler la réservation ?', ['La réservation de ' + x.n + ' (' + x.c + ' p., ' + libDate(x.d) + ' à ' + x.h + ') passe en « annulée » et ses couverts sont libérés. Aucun mail n\'est envoyé au client. « Rétablir » sur la carte la remet si besoin.'], 'Oui, annuler')
        .then(function (ok) { if (ok) { m.fermer(); changerStatut(x, 'n'); } });
    } }));
    pied.appendChild(el('div', { class: 'droite' }, el('button', { class: 'btn', text: 'Fermer', onclick: function () { m.fermer(); } }), btn));
    var m = modale([
      el('h2', { text: x ? 'Modifier la réservation' : 'Nouvelle réservation' }),
      el('div', { class: 'champ' }, el('label', { text: 'Canal' }), puces([['t', '☎ Téléphone'], ['c', 'Sur place / comptoir']], f.o, function (v) { f.o = v; })),
      el('div', { class: 'rang' }, el('div', { class: 'champ' }, el('label', { text: 'Nom' }), iNom), el('div', { class: 'champ' }, el('label', { text: 'Téléphone' }), iTel)),
      el('div', { class: 'champ' }, el('label', { text: 'Nombre de personnes' }), el('div', { class: 'puces' }, pC, iCouv)),
      el('div', { class: 'rang' }, el('div', { class: 'champ' }, el('label', { text: 'Date' }), iDate), el('div', { class: 'champ' }, el('label', { text: 'Service' }), pS)),
      zV,
      el('div', { class: 'champ' }, el('label', null, 'Heure d\'arrivée ', el('span', { class: 'aide', text: '(autre : ' }), iHeure, el('span', { class: 'aide', text: ')' })), zH),
      el('div', { class: 'champ' }, el('label', { text: 'Zone' }), puces([['i', 'Intérieur'], ['t', 'Terrasse'], ['x', 'Indifférent']], f.z, function (v) { f.z = v; }, function (z) { return z === 't' && !g.to; })),
      el('div', { class: 'rang' }, el('div', { class: 'champ' }, el('label', { text: 'Allergie' }), iAl), el('div', { class: 'champ' }, el('label', { text: 'E-mail (facultatif)' }), iMail)),
      el('div', { class: 'champ' }, el('label', { text: 'Note' }), iNote),
      err, pied
    ]);
    dessinerV(); dessinerH();
    if (!x) setTimeout(function () { iNom.focus(); }, 50);
    else appel('fiche', { id: x.i }).then(function (r) { if (!iMail.value) iMail.value = r.e || ''; f.e = r.e || ''; }).catch(function () { /* l'e-mail reste vide */ });

    btn.addEventListener('click', function () {
      err.textContent = '';
      f.n = iNom.value.trim(); f.t = iTel.value.trim(); f.e = iMail.value.trim(); f.no = iNote.value.trim(); f.al = iAl.value.trim(); f.d = iDate.value;
      f.c = Number(iCouv.value); f.h = iHeure.value || f.h;
      if (!f.n) { err.textContent = 'Le nom est obligatoire.'; return; }
      if (f.o === 't' && !f.t) { err.textContent = 'Le téléphone est obligatoire pour une réservation par téléphone.'; return; }
      if (!f.h) { err.textContent = 'Choisissez une heure d\'arrivée.'; return; }
      if (f.h >= '15:00' && f.h < '17:00') { err.textContent = 'Pas de réservation entre 15h et 17h.'; return; }
      f.sv = f.h < '15:00' ? 'm' : 's';
      if (f.sv === 's' && !f.v) { err.textContent = 'Le soir : boire, manger ou les deux ?'; return; }
      if (!(f.c >= 1 && f.c <= 200)) { err.textContent = 'Nombre de personnes : entre 1 et 200.'; return; }
      var av = avertissements(f, x);
      var go = av.length ? confirmer('À vérifier avant d\'enregistrer', av, 'Enregistrer quand même') : Promise.resolve(true);
      go.then(function (ok) {
        if (!ok) return;
        var id = f.i || nouvelId();
        var item = { i: id, d: f.d, sv: f.sv, h: f.h, n: f.n, c: f.c, z: f.z, v: f.sv === 'm' ? 'r' : f.v, s: x ? x.s : 'c', o: f.o };
        if (f.t) item.t = f.t; if (f.al) item.al = f.al; if (f.no) item.no = f.no;
        m.fermer();
        mettreEnFile({ a: 'enregistrer', p: { i: id, nouveau: !x, d: f.d, h: f.h, n: f.n, t: f.t, e: f.e, c: f.c, z: f.z, v: item.v, al: f.al, no: f.no, o: f.o, avert: av.join(' ; ') },
          d: f.d, item: item, lib: f.n, ok: (x ? 'Modification enregistrée : ' : 'Réservation enregistrée : ') + f.n + ' (' + f.c + ' p.)' });
        toast('Envoi en cours…');
        if (f.d !== S.date) aller('#/jour/' + f.d);
      });
    });
  }

  /** Avertissements calculés sur l'appareil (mêmes règles que le moteur) : rien n'attend le serveur. */
  function avertissements(f, x) {
    var g = reglages(), a = [];
    if (g.jo.split(',').indexOf(String(jourSemaine(f.d))) < 0 || (g.fe || '').split(',').indexOf(f.d) >= 0) a.push('Le bistrot est normalement fermé ce jour-là.');
    if (f.d < aujourdhui()) a.push('Cette date est déjà passée.');
    if (f.sv === 'm' && (f.h < g.md || f.h > g.mf)) a.push('Heure hors créneaux du midi (' + g.md + '–' + g.mf + ').');
    if (f.sv === 's') {
      var fin = f.v === 'b' ? g.sb : g.sm;
      if (f.h < g.sd || f.h > fin) a.push(f.v === 'b' ? 'Heure hors créneaux du soir (' + g.sd + '–' + g.sb + ').' : 'Arrivée après ' + g.sm + ' : la cuisine prend les commandes jusqu\'à 22h.');
    }
    if (f.z === 't' && f.sv === 's') a.push('La terrasse n\'est normalement pas réservable le soir.');
    if (f.z === 't' && !g.to) a.push('La terrasse est fermée à la réservation (réglage).');
    var c = f.d === S.date ? { j: jourAffiche() } : copie(f.d);
    if (c && c.j) {
      var actifs = c.j.r.filter(function (y) { return y.sv === f.sv && (y.s === 'c' || y.s === 'a') && (!x || y.i !== x.i); });
      var zone = f.z === 't' ? 't' : 'i';
      var occ = actifs.filter(function (y) { return (y.z === 't' ? 't' : 'i') === zone; }).reduce(function (s, y) { return s + y.c; }, 0);
      var cap = zone === 't' ? g.ct : g.ci;
      if (occ + f.c > cap) a.push('Capacité ' + (zone === 't' ? 'terrasse' : 'intérieure') + ' dépassée : ' + (occ + f.c) + ' couverts pour ' + cap + '.');
      var tel = (f.t || '').replace(/\D/g, ''), nom = normaliser(f.n);
      c.j.r.filter(function (y) { return (y.s === 'c' || y.s === 'a') && (!x || y.i !== x.i); }).forEach(function (y) {
        if ((tel.length >= 8 && (y.t || '').replace(/\D/g, '') === tel) || normaliser(y.n) === nom) a.push('Doublon possible : ' + y.n + ', ' + y.c + ' p. à ' + y.h + ' le même jour.');
      });
    } else if (f.d !== S.date) a.push('Jour non chargé sur cet appareil : capacité et doublons non vérifiés.');
    return a;
  }

  /* ---------------- Recherche ---------------- */
  function ouvrirRecherche() {
    var q = el('input', { placeholder: 'Nom ou 4 chiffres du téléphone', autocomplete: 'off' });
    var res = el('div', { class: 'liste-res' }), err = el('div', { class: 'msg-err' }), t;
    function lancer() {
      err.textContent = '';
      if (q.value.trim().length < 2) { vider(res); return; }
      appel('rechercher', { q: q.value }).then(function (liste) {
        vider(res);
        if (!liste.length) { res.appendChild(el('div', { class: 'vide', text: 'Aucune réservation dans les 60 prochains jours.' })); return; }
        liste.forEach(function (r) {
          res.appendChild(el('div', { class: 'carte s-' + r.s, onclick: function () { m.fermer(); aller('#/jour/' + r.d); } },
            el('div', null, el('div', { style: 'font-weight:700', text: maj1(libCourt(r.d)) }), el('div', { text: r.h })),
            el('div', null, el('div', { class: 'c-l1' }, el('span', { class: 'c-nom', text: r.n }), el('span', { class: 'c-couv', text: r.c + ' p.' })),
              el('div', { class: 'c-badges' }, el('span', { class: 'badge st', text: LIB.s[r.s] }), r.t ? el('span', { class: 'badge', text: r.t }) : null))));
        });
      }).catch(function (e) { err.textContent = e.message; });
    }
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(lancer, 450); });
    var m = modale([el('h2', { text: 'Rechercher une réservation' }), el('div', { class: 'champ' }, q), err, res,
      el('div', { class: 'pied' }, el('div', { class: 'droite' }, el('button', { class: 'btn', text: 'Fermer', onclick: function () { m.fermer(); } })))]);
    setTimeout(function () { q.focus(); }, 50);
  }

  /* ---------------- Patron ---------------- */
  function oublierSession() { S.session = null; lsDel('session'); }
  function oublierAppareil() {
    S.jeton = null;
    lsCles().forEach(function (k) { if (k !== 'session') lsDel(k); }); // copies locales effacées quand l'appareil est retiré
  }

  function ecranPatron(onglet) {
    S.ecran = 'patron';
    entete('Espace patron', [el('button', { class: 'hb', text: 'Accueil', onclick: function () { aller('#/'); } })]);
    var app = vider($('app'));
    var page = el('div', { class: 'page' });
    app.appendChild(page);
    if (!S.session) return connexion(page);
    var tabs = [['appareils', 'Appareils'], ['patrons', 'Patrons'], ['reglages', 'Réglages'], ['carte', 'La carte'], ['boissons', 'Boissons du midi'], ['instagram', 'Instagram'], ['sauvegardes', 'Sauvegardes'], ['donnees', 'Données personnelles']];
    onglet = onglet || 'appareils';
    page.appendChild(el('div', { class: 'onglets' }, tabs.map(function (t) {
      return el('button', { class: 'puce' + (t[0] === onglet ? ' on' : ''), text: t[1], onclick: function () { aller('#/patron/' + t[0]); } });
    }), el('button', { class: 'puce', text: 'Se déconnecter', onclick: function () {
      appel('deconnexion', {}).catch(function () { /* rien */ }).then(function () { oublierSession(); toast('Déconnecté'); aller('#/'); });
    } })));
    page.appendChild(el('p', { class: 'aide', text: 'Connecté : ' + S.session.email }));
    var zone = el('div', { class: 'panneau' }, el('div', { class: 'squelette', text: 'Chargement…' }));
    page.appendChild(zone);
    ({ appareils: ongAppareils, patrons: ongPatrons, reglages: ongReglages, carte: ongCarte, boissons: ongBoissons, instagram: ongInstagram, sauvegardes: ongSauvegardes, donnees: ongDonnees }[onglet] || ongAppareils)(zone);
  }

  function connexion(page) {
    var email = el('input', { type: 'email', placeholder: 'Votre adresse e-mail de patron', autocomplete: 'email' });
    var piege = el('input', { name: 'site', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true', style: 'position:absolute;left:-9999px' });
    var code = el('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: 'Code à 6 chiffres' });
    var err = el('div', { class: 'msg-err' });
    var etape2 = el('div', { class: 'cache' }, el('div', { class: 'champ' }, el('label', { text: 'Code reçu par mail' }), code),
      el('button', { class: 'btn principal', text: 'Se connecter', onclick: function () {
        err.textContent = '';
        appel('connexion', { email: email.value, code: code.value, site: piege.value }).then(function (r) {
          S.session = { s: r.s, email: r.email, nom: r.nom, expire: r.expire }; lsSet('session', JSON.stringify(S.session));
          toast('Bonjour ' + (r.nom || '')); route();
        }).catch(function (e) { err.textContent = e.message; });
      } }));
    page.appendChild(el('div', { class: 'panneau' },
      el('h2', { text: 'Connexion patron' }),
      el('p', { class: 'aide', text: 'Un code à 6 chiffres est envoyé à votre adresse si elle fait partie des patrons.' }),
      el('div', { class: 'champ' }, el('label', { text: 'Adresse e-mail' }), email), piege,
      el('button', { class: 'btn', text: 'Recevoir un code', onclick: function () {
        err.textContent = '';
        appel('demanderCode', { email: email.value, site: piege.value }).then(function () {
          etape2.classList.remove('cache'); code.focus(); toast('Si cette adresse est patron, le code arrive par mail.');
        }).catch(function (e) { err.textContent = e.message; });
      } }), etape2, err));
  }

  function erreurDans(zone) { return function (e) { vider(zone).appendChild(el('div', { class: 'msg-err', text: e.message })); }; }

  function ongAppareils(zone) {
    appel('appareils', {}).then(function (liste) {
      vider(zone);
      zone.appendChild(el('h3', { text: 'Appareils de l\'équipe' }));
      if (!S.jeton) {
        var nom = el('input', { placeholder: 'Ex. Tablette bar', maxlength: '40' });
        zone.appendChild(el('div', { class: 'avert' }, el('p', { text: 'Cet appareil n\'est pas autorisé pour l\'équipe.' }),
          el('div', { class: 'champ' }, el('label', { text: 'Nom de cet appareil' }), nom),
          el('button', { class: 'btn principal', text: 'Autoriser cet appareil', onclick: function () {
            appel('autoriserAppareil', { nom: nom.value }).then(function (r) {
              S.jeton = r.j; lsSet('appareil', r.j); lsSet('nom-appareil', r.nom);
              if (lsGet('appareil') !== r.j) toast('Attention : ce navigateur ne garde pas l\'autorisation (navigation privée ?).', 6000);
              else toast('Appareil autorisé : ' + r.nom);
              ongAppareils(zone);
            }).catch(function (e) { toast(e.message, 5000); });
          } })));
      }
      liste.forEach(function (a) {
        zone.appendChild(el('div', { class: 'ligne' },
          el('div', null, el('b', { text: a.nom }), a.moi ? ' (cet appareil)' : '', el('div', { class: 'aide', text: 'Autorisé le ' + a.le + ' par ' + a.par })),
          el('button', { class: 'act rouge', text: 'Retirer', onclick: function () {
            confirmer('Retirer « ' + a.nom + ' » ?', ['Cet appareil ne pourra plus voir ni saisir de réservations. Ses copies locales seront effacées à sa prochaine connexion. Pour le réutiliser, un patron devra l\'autoriser à nouveau.'], 'Retirer')
              .then(function (ok) { if (ok) appel('retirerAppareil', { id: a.id }).then(function () { toast('Appareil retiré'); ongAppareils(zone); }).catch(function (e) { toast(e.message, 5000); }); });
          } })));
      });
      if (!liste.length) zone.appendChild(el('p', { class: 'aide', text: 'Aucun appareil autorisé.' }));
    }).catch(erreurDans(zone));
  }

  function ongPatrons(zone) {
    appel('patrons', {}).then(function (liste) {
      vider(zone);
      zone.appendChild(el('h3', { text: 'Patrons (accès à cet espace)' }));
      liste.forEach(function (a) {
        zone.appendChild(el('div', { class: 'ligne' }, el('div', null, el('b', { text: a.nom || a.email }), el('div', { class: 'aide', text: a.email })),
          a.email === S.session.email ? el('span', { class: 'aide', text: 'vous' }) : el('button', { class: 'act rouge', text: 'Retirer', onclick: function () {
            confirmer('Retirer ' + a.email + ' des patrons ?', ['Cette personne perd l\'accès à l\'espace patron et au dossier du module sur le Drive (au prochain passage du Déployeur, sous 15 minutes). Ses connexions ouvertes sont fermées.'], 'Retirer')
              .then(function (ok) { if (ok) appel('retirerPatron', { email: a.email }).then(function () { ongPatrons(zone); }).catch(function (e) { toast(e.message, 5000); }); });
          } })));
      });
      var e = el('input', { type: 'email', placeholder: 'adresse perso' }), n = el('input', { placeholder: 'Prénom', maxlength: '40' });
      zone.appendChild(el('div', { class: 'rang', style: 'margin-top:12px' }, el('div', { class: 'champ' }, el('label', { text: 'Ajouter un patron' }), e), el('div', { class: 'champ' }, el('label', { text: 'Prénom' }), n)));
      zone.appendChild(el('button', { class: 'btn', text: 'Ajouter', onclick: function () {
        appel('ajouterPatron', { email: e.value, nom: n.value }).then(function () { toast('Patron ajouté'); ongPatrons(zone); }).catch(function (x) { toast(x.message, 5000); });
      } }));
      zone.appendChild(el('p', { class: 'aide', text: 'Les patrons reçoivent aussi l\'accès au dossier du module sur le Drive BBV (classeur et moteur).' }));
    }).catch(erreurDans(zone));
  }

  function ongReglages(zone) {
    appel('reglages', {}).then(function (liste) {
      vider(zone);
      zone.appendChild(el('h3', { text: 'Réglages' }));
      zone.appendChild(el('p', { class: 'aide', text: 'Chaque réglage s\'enregistre seul, sans republier l\'appli. Les écrans le prennent en compte à leur prochaine mise à jour.' }));
      liste.forEach(function (r) {
        var i = el('input', { value: r.v });
        var b = el('button', { class: 'act', text: 'Enregistrer', onclick: function () {
          b.disabled = true;
          appel('reglage', { k: r.k, v: i.value }).then(function (x) { i.value = x.v; toast('Réglage enregistré : ' + r.d); b.disabled = false; lsDel('g'); })
            .catch(function (e) { toast(e.message, 5000); b.disabled = false; });
        } });
        zone.appendChild(el('div', { class: 'ligne' }, el('div', { style: 'flex:1' }, el('div', { class: 'aide', text: r.d }), i), b));
      });
    }).catch(erreurDans(zone));
  }

  function ongSauvegardes(zone) {
    appel('sauvegardes', {}).then(function (liste) {
      vider(zone);
      zone.appendChild(el('h3', { text: 'Sauvegardes' }));
      zone.appendChild(el('p', { class: 'aide', text: 'Une sauvegarde complète est faite chaque nuit à 3h et gardée 30 jours (réglable).' }));
      zone.appendChild(el('button', { class: 'btn', text: 'Sauvegarder maintenant', onclick: function () {
        appel('sauvegarderMaintenant', {}).then(function (r) { toast('Sauvegarde faite : ' + r.nom); ongSauvegardes(zone); }).catch(function (e) { toast(e.message, 5000); });
      } }));
      liste.forEach(function (s) {
        zone.appendChild(el('div', { class: 'ligne' }, el('div', null, el('b', { text: s.le }), el('div', { class: 'aide', text: s.nom + ' · ' + s.ko + ' Ko' })),
          el('button', { class: 'act', text: 'Restaurer', onclick: function () {
            confirmer('Restaurer la sauvegarde du ' + s.le + ' ?', [
              'Toutes les réservations, réglages, appareils, patrons et demandes d\'effacement seront remplacés par leur état du ' + s.le + '.',
              'Tout ce qui a été saisi ou modifié depuis sera perdu.',
              'Juste avant, une sauvegarde de l\'état actuel est faite automatiquement : elle permet de revenir en arrière.',
              'Aucun mail n\'est envoyé.'], 'Restaurer', 'RESTAURER')
              .then(function (ok) { if (ok) appel('restaurer', { id: s.id, confirme: 'RESTAURER' }).then(function (r) { toast('Restauré : ' + r.restaure + ' (filet : ' + r.filet + ')', 8000); ongSauvegardes(zone); }).catch(function (e) { toast(e.message, 6000); }); });
          } })));
      });
    }).catch(erreurDans(zone));
  }

  function ongDonnees(zone) {
    appel('effacements', {}).then(function (enCours) {
      vider(zone);
      zone.appendChild(el('h3', { text: 'Données personnelles' }));
      zone.appendChild(el('p', { class: 'aide', text: 'Conservation : réservations anonymisées 3 ans après leur date ; mention d\'allergie effacée après le service ; journal des actions 12 mois (réglables). Un effacement demandé est exécuté 7 jours plus tard et reste annulable d\'ici là.' }));
      var q = el('input', { placeholder: 'Téléphone complet ou e-mail du client' });
      var res = el('div');
      zone.appendChild(el('div', { class: 'champ' }, el('label', { text: 'Retrouver les données d\'une personne' }), q));
      zone.appendChild(el('button', { class: 'btn', text: 'Chercher', onclick: function () {
        appel('personne', { q: q.value }).then(function (r) {
          vider(res);
          if (!r.resas.length) { res.appendChild(el('p', { class: 'aide', text: 'Aucune donnée pour ' + r.cible + '.' })); return; }
          res.appendChild(el('p', { text: r.resas.length + ' réservation(s) pour ' + r.cible + ' :' }));
          r.resas.forEach(function (x) { res.appendChild(el('div', { class: 'aide', text: libCourt(x.d) + ' ' + x.h + ' · ' + x.n + ' · ' + x.c + ' p. · ' + LIB.s[x.s] })); });
          res.appendChild(el('button', { class: 'btn danger', text: 'Effacer ces données', onclick: function () {
            confirmer('Effacer les données de ' + r.cible + ' ?', [
              'Dans 7 jours, le nom, le téléphone, l\'e-mail, la note et l\'allergie de ces ' + r.resas.length + ' réservation(s) seront remplacés par « Anonyme ». Les couverts restent comptés dans les chiffres.',
              'D\'ici là, la demande est annulable dans cet onglet. Après, l\'effacement est définitif.',
              'Aucun mail n\'est envoyé au client.'], 'Programmer l\'effacement', 'EFFACER')
              .then(function (ok) { if (ok) appel('effacer', { q: q.value }).then(function (x) { toast(x.nb + ' réservation(s) effacée(s) le ' + x.le); ongDonnees(zone); }).catch(function (e) { toast(e.message, 5000); }); });
          } }));
        }).catch(function (e) { toast(e.message, 5000); });
      } }), res);
      zone.appendChild(el('h3', { text: 'Effacements programmés', style: 'margin-top:16px' }));
      if (!enCours.length) zone.appendChild(el('p', { class: 'aide', text: 'Aucun.' }));
      enCours.forEach(function (e) {
        zone.appendChild(el('div', { class: 'ligne' }, el('div', null, el('b', { text: e.cible }), el('div', { class: 'aide', text: e.nb + ' réservation(s) · effacement le ' + e.le + ' · demandé par ' + e.par })),
          el('button', { class: 'act', text: 'Annuler', onclick: function () {
            appel('annulerEffacement', { id: e.id }).then(function () { toast('Effacement annulé'); ongDonnees(zone); }).catch(function (x) { toast(x.message, 5000); });
          } })));
      });
    }).catch(erreurDans(zone));
  }

  /* =====================================================================================
   * Menu du jour (bloc 6) : saisie par toute l'équipe, aperçu fidèle au modèle, orthographe, publication.
   * ===================================================================================== */
  var MS = { d: null, data: null, m: null, statut: '', minuteur: null, fautes: {} };
  var RUB = [['e', 'ENTRÉES', 'entrée'], ['p', 'PLATS', 'plat'], ['s', 'DESSERTS', 'dessert']];

  function menuVide() { return { e: [{ n: '', d: '' }], p: [{ n: '', d: '' }], s: [{ n: '', d: '' }], fr: [] }; }
  function copieMenu(m) { return JSON.parse(JSON.stringify(m || menuVide())); }
  function heureDe(s) { return s ? String(s).slice(11, 16).replace(':', 'h') : ''; }

  function ecranMenu(d) {
    S.ecran = 'menu';
    MS.d = d || aujourdhui();
    var c = lsJson('menu:' + MS.d), b = lsJson('menubrouillon:' + MS.d);
    MS.data = c;
    MS.m = b ? b.m : (c ? (c.menu ? copieMenu(c.menu.m) : (c.pre ? copieMenu(c.pre.m) : menuVide())) : null);
    MS.fautes = {};
    rendreMenu();
    appel('menuLire', { d: MS.d }).then(function (r) {
      if (MS.d !== r.d || S.ecran !== 'menu') return;
      lsSet('menu:' + r.d, JSON.stringify(r));
      MS.data = r;
      var brouillonLocal = lsJson('menubrouillon:' + r.d);
      if (brouillonLocal) MS.m = brouillonLocal.m;            // ce qui n'est pas encore parti reste prioritaire
      else MS.m = r.menu ? copieMenu(r.menu.m) : (r.pre ? copieMenu(r.pre.m) : menuVide());
      rendreMenu();
      window.__mesures.menu = performance.now();
    }, function (e) { if (!e.reseau) toast(e.message, 5000); });
  }

  /** Brouillon : gardé sur l'appareil tout de suite, envoyé au serveur 3 s après la dernière frappe (un seul envoi en attente par jour). */
  function menuModifie() {
    lsSet('menubrouillon:' + MS.d, JSON.stringify({ m: MS.m, t: Date.now() }));
    majStatutMenu('Brouillon : modifications en cours…');
    clearTimeout(MS.minuteur);
    var d = MS.d;
    MS.minuteur = setTimeout(function () {
      var f = fileLire().filter(function (o) { return !(o.a === 'menuEnregistrer' && o.p.d === d); });
      fileEcrire(f);
      var m = copieMenu(MS.m);
      mettreEnFile({ a: 'menuEnregistrer', p: { d: d, m: m }, d: d, lib: 'Brouillon du menu', t: Date.now() });
    }, 3000);
  }

  /** Brouillon bien arrivé : on oublie la copie locale si rien n'a été modifié depuis. */
  function menuEnregistre(op, r) {
    var d = op.p.d, b = lsJson('menubrouillon:' + d);
    if (b && b.t <= op.t) lsDel('menubrouillon:' + d);
    var c = lsJson('menu:' + d);
    if (c) {
      c.menu = c.menu || {};
      c.menu.m = op.p.m; c.menu.statut = r.statut; c.menu.v = r.v; var h = new Date(); c.menu.maj_le = d + ' ' + ('0' + h.getHours()).slice(-2) + ':' + ('0' + h.getMinutes()).slice(-2);
      lsSet('menu:' + d, JSON.stringify(c));
      if (S.ecran === 'menu' && MS.d === d) { MS.data = c; majStatutMenu(statutMenuTexte()); }
    }
  }

  function majStatutMenu(t) { var s = $('menu-statut'); if (s) s.textContent = t; }

  function statutMenuTexte() {
    var r = MS.data;
    if (!r) return 'Chargement…';
    if (lsGet('menubrouillon:' + MS.d)) return 'Brouillon pas encore enregistré sur le serveur (envoi automatique).';
    if (r.menu && r.menu.statut === 'publie') return 'Publié à ' + heureDe(r.menu.publie_le) + ' par ' + r.menu.publie_par + '.';
    if (r.menu && r.menu.statut === 'modifie') return 'Modifié depuis la publication de ' + heureDe(r.menu.publie_le) + ' : republier pour mettre à jour le site et le PDF.';
    if (r.menu) return 'Brouillon enregistré à ' + heureDe(r.menu.maj_le) + ' (pas encore publié).';
    if (r.pre) return 'Pré-rempli avec le menu du ' + libDate(r.pre.date) + ' : à adapter.';
    return 'Nouveau menu.';
  }

  function rendreMenu() {
    var d = MS.d, auj = aujourdhui();
    entete('Menu du jour', [
      el('button', { class: 'hb', text: '← Réservations', onclick: function () { aller('#/'); } }),
      el('div', { class: 'nav' },
        el('button', { class: 'hb', 'aria-label': 'Jour précédent', text: '◀', onclick: function () { aller('#/menu/' + decaler(d, -1)); } }),
        el('div', { class: 'date', id: 'menu-date', text: libelleDateMenu(d, auj) }),
        el('button', { class: 'hb', 'aria-label': 'Jour suivant', text: '▶', onclick: function () { aller('#/menu/' + decaler(d, 1)); } })),
      el('button', { class: 'hb', text: 'Historique', onclick: ouvrirHistorique })
    ]);
    var app = vider($('app'));
    var page = el('div', { class: 'page', style: 'max-width:900px;padding-bottom:110px' });
    app.appendChild(page);
    if (C.env === 'test') page.appendChild(el('div', { class: 'info', style: 'margin:0 0 10px', text: 'Copie de TEST — rien n\'est publié sur le vrai site.' }));
    page.appendChild(el('div', { id: 'menu-date-avert' }));
    majBandeauDate();
    if (!MS.m) { page.appendChild(el('div', { class: 'squelette', text: 'Chargement du menu…' })); return; }
    var r = MS.data || {};
    if (r.jours && String(r.jours).split(',').indexOf(String(jourSemaine(d))) < 0) page.appendChild(el('div', { class: 'avert', text: 'Ce jour n\'est normalement pas un jour de menu du midi.' }));
    page.appendChild(el('p', { id: 'menu-statut', class: 'aide', text: statutMenuTexte() }));
    var bs = blocStory(r, d);
    if (bs) page.appendChild(bs);
    var max = r.max || 5;
    RUB.forEach(function (R) {
      var k = R[0], bloc = el('div', { class: 'panneau' }, el('h3', { text: R[1] }));
      (MS.m[k] || []).forEach(function (it, i) { bloc.appendChild(ligneChoix(k, i, it)); });
      if ((MS.m[k] || []).length < max) bloc.appendChild(el('button', { class: 'act', text: '+ Ajouter un choix', onclick: function () { MS.m[k].push({ n: '', d: '' }); menuModifie(); rendreMenu(); } }));
      else bloc.appendChild(el('p', { class: 'aide', text: max + ' choix au maximum.' }));
      page.appendChild(bloc);
    });
    var fro = r.fro || {};
    if (fro.nb > 0 || fro.fa) {
      var bf = el('div', { class: 'panneau' }, el('h3', { text: 'FROMAGES DU JOUR' }),
        el('p', { class: 'aide', text: 'Affichés sous les desserts : « ' + (window.BDSMenu ? window.BDSMenu.titreFromages(fro.nb) : 'Fromages du jour') + ' »' +
          (fro.fa ? ', puis « ' + fro.fa.n + ' – ' + fro.fa.d + ' »' : '') + (fro.inc ? ' et « ' + fro.inc + ' »' : '') + ' (lignes fixes, modifiables par un patron dans Réglages).' }));
      MS.m.fr = MS.m.fr || [];
      for (var q = 0; q < (fro.nb || 0); q++) bf.appendChild(champFromage(q));
      page.appendChild(bf);
    }
    if (r.carte && r.carte.length) {
      var carte = el('div', { class: 'panneau' }, el('h3', { text: 'LA CARTE' }),
        el('p', { class: 'aide', text: d === auj ? 'Cochez « pas aujourd\'hui » en cas de rupture : le plat disparaît du PDF.' : 'Les ruptures se cochent le jour même.' }));
      r.carte.forEach(function (c) {
        var t = el('input', { type: 'checkbox', style: 'width:auto;margin-right:8px', disabled: d !== auj }); t.checked = !!c.r;
        t.addEventListener('change', function () {
          c.r = t.checked ? 1 : 0; lsSet('menu:' + d, JSON.stringify(r));
          mettreEnFile({ a: 'carteRupture', p: { i: c.i, r: c.r }, d: d, lib: c.n });
        });
        var champ = null;
        if (c.j) {
          // v2.4 : description du jour (pré-remplie avec la veille, sinon la fiche) ; vide = description fixe
          MS.m.cj = MS.m.cj || {};
          if (MS.m.cj[c.i] === undefined) MS.m.cj[c.i] = c.d || '';
          var dj = el('input', { value: MS.m.cj[c.i], maxlength: '160', placeholder: 'Description du jour (vide = « ' + (c.d || '') + ' »)', autocomplete: 'off' });
          dj.addEventListener('input', function () { MS.m.cj[c.i] = dj.value; menuModifie(); });
          var fdj = el('div');
          (MS.fautes['cj' + c.i] || []).forEach(function (f) { fdj.appendChild(ligneFaute(f, MS.m.cj)); });
          champ = el('div', { style: 'margin-top:6px' }, el('label', { class: 'aide', text: 'Description du jour' }), dj, fdj);
        }
        var tete = [el('div', null, el('b', { text: c.n }), c.d && !c.j ? el('div', { class: 'aide', text: c.d }) : null),
          el('label', { style: 'display:flex;align-items:center;white-space:nowrap' }, t, 'pas aujourd\'hui')];
        carte.appendChild(c.j
          ? el('div', { class: 'ligne', style: 'display:block' }, el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px' }, tete[0], tete[1]), champ)
          : el('div', { class: 'ligne' }, tete[0], tete[1]));
      });
      page.appendChild(carte);
    }
    page.appendChild(el('div', { style: 'position:fixed;left:0;right:0;bottom:0;background:#fffdf6;border-top:1px solid #ddd3b8;padding:10px 14px;display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;z-index:6' },
      el('button', { class: 'btn', text: 'Vérifier l\'orthographe', onclick: verifierOrthographe }),
      el('button', { class: 'btn', text: 'Aperçu', onclick: function () { apercuMenu(false); } }),
      r.menu && r.menu.statut === 'publie' ? el('button', { class: 'btn', text: 'Renvoyer le PDF', onclick: renvoyerPdf }) : null,
      el('button', { class: 'btn principal', text: (r.menu && r.menu.publie) ? 'Republier' : 'Publier', onclick: publierMenu })));
  }

  function libelleDateMenu(d, auj) { return d === auj ? 'Aujourd\'hui · ' + maj1(libDate(d)) : d === decaler(auj, 1) ? 'Demain · ' + maj1(libDate(d)) : maj1(libDate(d)); }

  /** v2.6.8 (point 3) : bandeau si l'écran Menu n'est pas sur le menu d'aujourd'hui ; recalculé chaque minute et au retour sur l'appli. */
  function majBandeauDate() {
    if (S.ecran !== 'menu' || !MS.d) return;
    var auj = aujourdhui(), d = MS.d;
    var lab = $('menu-date');
    if (lab) lab.textContent = libelleDateMenu(d, auj);
    var z = $('menu-date-avert');
    if (!z) return;
    vider(z); z.className = '';
    if (d === auj) return;
    var passe = d < auj;
    z.className = 'avert-date' + (passe ? ' passe' : '');
    z.appendChild(el('span', { text: passe ? 'Vous êtes sur le menu du ' + libDate(d) + ', pas celui d\'aujourd\'hui (' + libDate(auj) + ').'
      : 'Vous préparez le menu ' + (d === decaler(auj, 1) ? 'de demain, ' : 'du ') + libDate(d) + ' (aujourd\'hui : ' + libDate(auj) + ').' }));
    z.appendChild(el('button', { class: 'act', text: 'Aller à aujourd\'hui', onclick: function () { aller('#/menu'); } }));
  }

  function ligneChoix(k, i, it) {
    var nom = el('input', { value: it.n, maxlength: '70', placeholder: 'Nom du plat', autocomplete: 'off' });
    var desc = el('input', { value: it.d || '', maxlength: '180', placeholder: 'Description (facultatif)', autocomplete: 'off' });
    var sugg = el('div', { class: 'puces', style: 'margin-top:6px' });
    function proposer() {
      vider(sugg);
      var q = normaliser(nom.value);
      var plats = ((MS.data && MS.data.plats) || []).filter(function (x) { return x.r === k && (!q || normaliser(x.n).indexOf(q) >= 0) && normaliser(x.n) !== q; }).slice(0, 6);
      plats.forEach(function (x) {
        sugg.appendChild(el('button', { type: 'button', class: 'puce', text: x.n, onclick: function () {
          it.n = x.n; it.d = x.d || ''; it.v = x.v ? 1 : 0; menuModifie(); rendreMenu();
        } }));
      });
    }
    nom.addEventListener('focus', proposer);
    nom.addEventListener('input', function () { it.n = nom.value; proposer(); menuModifie(); });
    desc.addEventListener('input', function () { it.d = desc.value; menuModifie(); });
    var outils = el('div', { class: 'c-actions' },
      el('button', { class: 'act', 'aria-label': 'Monter', text: '↑', disabled: i === 0, onclick: function () { var a = MS.m[k]; a.splice(i - 1, 0, a.splice(i, 1)[0]); menuModifie(); rendreMenu(); } }),
      el('button', { class: 'act', 'aria-label': 'Descendre', text: '↓', disabled: i === MS.m[k].length - 1, onclick: function () { var a = MS.m[k]; a.splice(i + 1, 0, a.splice(i, 1)[0]); menuModifie(); rendreMenu(); } }),
      el('button', { class: 'act rouge', 'aria-label': 'Retirer', text: '✕', onclick: function () { MS.m[k].splice(i, 1); menuModifie(); rendreMenu(); } }));
    var cbv = el('input', { type: 'checkbox', style: 'width:auto;margin-right:6px' }); cbv.checked = !!it.v;
    cbv.addEventListener('change', function () { it.v = cbv.checked ? 1 : 0; menuModifie(); });
    var veg = el('label', { style: 'display:flex;align-items:center;font-size:14px;margin-top:2px' }, cbv, 'Végé');
    var fautes = el('div');
    (MS.fautes[k + i] || []).forEach(function (f) { fautes.appendChild(ligneFaute(f, it)); });
    return el('div', { style: 'border-top:1px solid #efe6cf;padding:10px 0' },
      i > 0 ? el('div', { class: 'aide', style: 'font-weight:700', text: 'ou' }) : null,
      el('div', { style: 'display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap' }, el('div', { style: 'flex:1 1 260px;display:grid;gap:6px' }, nom, desc, veg), outils),
      sugg, fautes);
  }

  /** Un champ « Fromage N » : pré-rempli avec la veille, suggestions des fromages déjà servis. */
  function champFromage(q) {
    var fr = MS.m.fr;
    var inp = el('input', { value: fr[q] || '', maxlength: '60', placeholder: 'Fromage ' + (q + 1) + ' (nom, origine facultative)', autocomplete: 'off' });
    var sugg = el('div', { class: 'puces', style: 'margin-top:6px' });
    function proposer() {
      vider(sugg);
      var v = normaliser(inp.value);
      ((MS.data && MS.data.plats) || []).filter(function (x) { return x.r === 'f' && (!v || normaliser(x.n).indexOf(v) >= 0) && normaliser(x.n) !== v && fr.indexOf(x.n) < 0; }).slice(0, 6)
        .forEach(function (x) { sugg.appendChild(el('button', { type: 'button', class: 'puce', text: x.n, onclick: function () { fr[q] = x.n; menuModifie(); rendreMenu(); } })); });
    }
    inp.addEventListener('focus', proposer);
    inp.addEventListener('input', function () { while (fr.length <= q) fr.push(''); fr[q] = inp.value; proposer(); menuModifie(); });
    var fautes = el('div');
    (MS.fautes['fr' + q] || []).forEach(function (f) { fautes.appendChild(ligneFaute(f, fr)); });
    return el('div', { style: 'border-top:1px solid #efe6cf;padding:8px 0' }, inp, sugg, fautes);
  }

  /* ---------- Orthographe (LanguageTool) ---------- */
  function verifierOrthographe() {
    var champs = [];
    RUB.forEach(function (R) { (MS.m[R[0]] || []).forEach(function (it, i) { if (it.n) champs.push({ cle: R[0] + i, it: it, f: 'n', t: it.n }); if (it.d) champs.push({ cle: R[0] + i, it: it, f: 'd', t: it.d }); }); });
    (MS.m.fr || []).forEach(function (t, i) { if (t) champs.push({ cle: 'fr' + i, it: MS.m.fr, f: i, t: t }); });
    Object.keys(MS.m.cj || {}).forEach(function (id) { if (MS.m.cj[id]) champs.push({ cle: 'cj' + id, it: MS.m.cj, f: id, t: MS.m.cj[id] }); });
    if (!champs.length) { toast('Rien à vérifier.'); return; }
    var texte = '', pos = [];
    champs.forEach(function (c) { pos.push(texte.length); texte += c.t + '\n\n'; });
    toast('Vérification en cours…');
    var ctrl = window.AbortController ? new AbortController() : null;
    var coupe = setTimeout(function () { if (ctrl) ctrl.abort(); }, 10000);
    fetch('https://api.languagetool.org/v2/check', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'language=fr&text=' + encodeURIComponent(texte), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .then(function (res) {
        clearTimeout(coupe);
        var dico = ((MS.data && MS.data.dico) || []);
        MS.fautes = {};
        var n = 0;
        (res.matches || []).forEach(function (m) {
          var k = -1; for (var j = 0; j < pos.length; j++) if (m.offset >= pos[j]) k = j;
          if (k < 0) return;
          var c = champs[k], debut = m.offset - pos[k], mot = c.t.substr(debut, m.length);
          if (dico.indexOf(mot.toLowerCase()) >= 0) return;
          (MS.fautes[c.cle] = MS.fautes[c.cle] || []).push({ champ: c.f, debut: debut, long: m.length, mot: mot, msg: m.message,
            prop: (m.replacements || []).slice(0, 3).map(function (x) { return x.value; }) });
          n++;
        });
        rendreMenu();
        if (n) {
          toast(n + ' faute' + (n > 1 ? 's' : '') + ' possible' + (n > 1 ? 's' : '') + ' : voir sous chaque plat.', 5000);
          var tout = $('app').querySelector('.page');
          tout.insertBefore(el('button', { class: 'btn', text: 'Tout corriger (' + n + ')', onclick: toutCorriger }), tout.children[1] || null);
        } else toast('Aucune faute trouvée.');
      }, function () {
        clearTimeout(coupe);
        toast('Le correcteur ne répond pas pour le moment. Vous pouvez publier quand même.', 6000);
      });
  }

  function corriger(it, f, par) {
    var t = it[f.champ] || '';
    it[f.champ] = t.slice(0, f.debut) + par + t.slice(f.debut + f.long);
  }

  function ligneFaute(f, it) {
    return el('div', { class: 'avert', style: 'margin:6px 0 0' },
      el('div', null, el('b', { text: '« ' + f.mot + ' »' }), ' — ' + f.msg),
      el('div', { class: 'puces', style: 'margin-top:6px' },
        f.prop.map(function (p) { return el('button', { type: 'button', class: 'puce', text: p, onclick: function () { corriger(it, f, p); oublierFaute(f); menuModifie(); rendreMenu(); } }); }),
        el('button', { type: 'button', class: 'puce', text: 'Ignorer et mémoriser', onclick: function () {
          var mot = f.mot.trim();
          if (MS.data) (MS.data.dico = MS.data.dico || []).push(mot.toLowerCase());
          oublierFaute(f); rendreMenu();
          if (mot && !/\s/.test(mot)) mettreEnFile({ a: 'dicoAjouter', p: { mot: mot }, lib: 'Mot mémorisé', ok: '« ' + mot + ' » mémorisé.' });
        } })));
  }
  function oublierFaute(f) { Object.keys(MS.fautes).forEach(function (k) { MS.fautes[k] = MS.fautes[k].filter(function (x) { return x !== f; }); }); }

  function toutCorriger() {
    function appliquer(it, cle) {
      // de la fin vers le début, pour garder les positions justes
      (MS.fautes[cle] || []).filter(function (f) { return f.prop.length; }).sort(function (a, b) { return b.debut - a.debut; })
        .forEach(function (f) { corriger(it, f, f.prop[0]); });
    }
    RUB.forEach(function (R) { (MS.m[R[0]] || []).forEach(function (it, i) { appliquer(it, R[0] + i); }); });
    (MS.m.fr || []).forEach(function (t, i) { appliquer(MS.m.fr, 'fr' + i); });
    Object.keys(MS.m.cj || {}).forEach(function (id) { appliquer(MS.m.cj, 'cj' + id); });
    MS.fautes = {}; menuModifie(); rendreMenu(); toast('Corrections appliquées.');
  }

  /* ---------- Aperçu, PDF et publication ---------- */
  function menuPourGabarit() {
    var r = MS.data || {};
    var auj = aujourdhui();
    return { date: MS.d, prix: r.prix || {}, e: MS.m.e.filter(function (x) { return x.n; }), p: MS.m.p.filter(function (x) { return x.n; }), s: MS.m.s.filter(function (x) { return x.n; }),
      fr: (MS.m.fr || []).slice(0, (r.fro || {}).nb || 0).filter(Boolean), fro: r.fro || {},
      carte: (r.carte || []).filter(function (c) { return !(MS.d === auj && c.r); }).map(function (c) { return { n: c.n, d: (c.j && MS.m.cj && MS.m.cj[c.i] && MS.m.cj[c.i].trim()) || c.d, p: c.p }; }),
      boissons: r.bo || null };
  }

  function apercuMenu() {
    var cv = el('canvas', { style: 'width:100%;height:auto;border:1px solid #ddd3b8;border-radius:6px' });
    var info = el('div', { class: 'aide', text: 'Préparation de l\'aperçu…' });
    var liens = el('div', { class: 'puces', style: 'margin-top:10px' });
    var m = modale([el('h2', { text: 'Aperçu du menu (PDF)' }), info, cv, liens,
      el('div', { class: 'pied' }, el('div', { class: 'droite' }, el('button', { class: 'btn', text: 'Fermer', onclick: function () { m.fermer(); } })))]);
    var menu = menuPourGabarit();
    window.BDSMenu.chargerPolices().then(function () {
      var mise = window.BDSMenu.dessiner(cv, menu, 1190);
      info.textContent = mise.tient ? (mise.sansBoissons ? 'Encadré boissons retiré faute de place (le reste du menu tient sur une page).' : mise.f < 1 ? 'Le texte a été un peu réduit pour tenir sur une page.' : 'Le menu tient sur une page.') : 'Le menu ne tient pas sur une page : raccourcissez des descriptions ou retirez un choix avant de publier.';
      info.className = mise.tient ? 'aide' : 'msg-err';
      liens.appendChild(el('button', { type: 'button', class: 'puce', text: 'Télécharger le PDF', onclick: function () {
        window.BDSMenu.versPdf(menu).then(function (x) { telecharger(new Blob([x.octets], { type: 'application/pdf' }), 'menu-du-jour-' + MS.d + '.pdf'); });
      } }));
      // v2.6.4 (B5 bis) : aperçu de l'image story (maquette « Story B · Crème »), rien n'est publié
      var cvS = null;
      liens.appendChild(el('button', { type: 'button', class: 'puce', text: 'Voir l\'image de la story', onclick: function () {
        if (!cvS) { cvS = el('canvas', { style: 'display:block;width:min(100%,360px);height:auto;margin:10px auto 0;border:1px solid #ddd3b8;border-radius:6px' }); liens.parentNode.insertBefore(cvS, liens.nextSibling); }
        var ms = window.BDSMenu.dessinerStory(cvS, menu);
        if (!ms.tient) toast('Trop de plats ou noms trop longs pour la story : raccourcissez quelques noms (les détails vont dans la description).', 8000);
      } }));
      liens.appendChild(el('button', { type: 'button', class: 'puce', text: 'Télécharger l\'image de la story', onclick: function () {
        window.BDSMenu.versStory(menu).then(function (x) { telecharger(new Blob([x.octets], { type: 'image/jpeg' }), 'menu-story-' + MS.d + '.jpg'); }, function (e) { toast(e.message, 8000); });
      } }));
    });
  }

  function telecharger(blob, nom) {
    var a = el('a', { href: URL.createObjectURL(blob), download: nom });
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.parentNode.removeChild(a); }, 1000);
  }

  function publierMenu() {
    if (S.attente) return;
    var menu = menuPourGabarit();
    if (!menu.e.length && !menu.p.length && !menu.s.length) { toast('Le menu est vide.'); return; }
    var r = MS.data || {}, auj = aujourdhui();
    var republication = r.menu && r.menu.publie;
    window.BDSMenu.tient(menu).then(function (mise) {
      if (!mise.tient) { toast('Le menu ne tient pas sur une page : raccourcissez des descriptions ou retirez un choix.', 7000); apercuMenu(); return; }
      var lignes = [
        'Le menu du ' + libDate(MS.d) + ' sera affiché sur la page « Le midi » du site' + (MS.d === auj ? ' tout de suite.' : MS.d > auj ? ', à partir de ce jour-là.' : '.'),
        'Le PDF sera envoyé à la boîte mail du bistrot pour l\'impression' + (republication ? ', avec « (corrigé) » dans l\'objet.' : '.'),
        'Aucun mail n\'est envoyé aux clients.'];
      if (mise.sansBoissons) lignes.push('Encadré boissons retiré faute de place : le menu ne tenait pas sur une page avec lui.');
      if (MS.d < auj) lignes.unshift('Attention : ce n\'est pas le menu d\'aujourd\'hui (' + libDate(auj) + '), mais celui du ' + libDate(MS.d) + ', un jour passé.');
      confirmer(republication ? 'Republier le menu corrigé ?' : 'Publier le menu ?', lignes, republication ? 'Republier' : 'Publier').then(function (ok) {
        if (ok && !S.attente) lancerPublication(menu);
      });
    });
  }

  /**
   * v2.6.8 (point 2) : publication dans la fenêtre d'attente. Étapes : PDF 0-20 %, image de la story 20-35 %, envoi 35-80 % (estimé
   * d'après la taille), traitement par le serveur 80-95 % (estimé, lent), 100 % à la réponse. Au-delà de 30 s : jauge orange, « on vérifie »
   * (menuLire avec le numéro de cette publication, hors file d'attente) ; jamais de message d'échec sans cette vérification.
   */
  function lancerPublication(menu) {
    clearTimeout(MS.minuteur);
    var d = MS.d, m = copieMenu(MS.m), avertImage = '', pid = nouvelId(), t0 = Date.now(), fini = false, envoye = false, minuteurLent = null;
    var s0 = (MS.data || {}).story, storyFaite = !!(s0 && s0.res && Object.keys(s0.res).some(function (k) { var x = s0.res[k]; return x && (x.e === 'reussi' || x.e === 'simule'); }));
    var w = fenetreAttente('Publication du menu…');
    majStatutMenu('Publication en cours…');
    w.etape('Fabrication du PDF', 0, 20, 1.2);
    window.BDSMenu.versPdf(menu).then(function (pdf) {
      // v2.6 : image de la story (1080 × 1920), fabriquée maintenant et rangée par le serveur avec cette version (B5)
      w.etape('Image de la story', 20, 35, 1.2);
      return window.BDSMenu.versStory(menu).then(function (st) { return { pdf: pdf, st: st }; }, function (e) { avertImage = e && e.story ? e.message : 'Image de la story impossible à fabriquer sur cet appareil : la story ne pourra pas être publiée pour cette version.'; return { pdf: pdf, st: null }; });
    }).then(function (x) {
      // Retire de la file un brouillon en attente : la publication enregistre le même menu.
      fileEcrire(fileLire().filter(function (o) { return !(o.a === 'menuEnregistrer' && o.p.d === d); }));
      var q = { d: d, m: m, pdf: x.pdf.base64, confirme: true, pid: pid, pv: C.version || '' }; if (x.pdf.sansBoissons) q.bx = true;
      if (x.st) q.img = x.st.base64;
      var duree = Math.max(2, Math.min(20, JSON.stringify(q).length / 120000));   // envoi estimé à ~1 Mbit/s
      w.etape('Envoi au serveur', 35, 80, duree / 2.3, { apres: duree, texte: 'Traitement par le serveur (site, PDF, image de la story)', de: 80, a: 95, tau: 9 });
      minuteurLent = setTimeout(lent, Math.max(1000, 30000 - (Date.now() - t0)));
      envoye = true;
      return appel('menuPublier', q, { delai: 60000 });
    }).then(function (res) { terminer(res, false); }, echec);

    /** v = résumé de la publication trouvée (objet), false = le serveur répond qu'elle n'est pas arrivée, null = pas de réponse. */
    function verifier(essais) {
      // r.pub absent : moteur d'avant la v2.6.8 (il ne sait pas vérifier) → résultat inconnu, jamais « pas arrivé »
      return envoyer('menuLire', { d: d, pid: pid }, { delai: 15000 }).then(function (r) { return r && 'pub' in r ? (r.pub || false) : null; }, function () { return null; })
        .then(function (v) { return v || essais <= 1 ? v : attendre(6000).then(function () { return fini ? v : verifier(essais - 1); }); });
    }
    function lent() {
      if (fini) return;
      w.lent('Connexion lente… On vérifie si le menu est bien arrivé. Ne republiez pas.');
      verifier(1).then(function (v) { if (v && !fini) terminer(v, true); });   // pas encore arrivé : on attend encore la réponse
    }
    function echec(e) {
      if (fini) return;
      if (!envoye || !e.reseau) {
        fini = true; clearTimeout(minuteurLent); majStatutMenu(statutMenuTexte());
        w.fin({ ok: false, titre: 'Le menu n\'est pas publié', lignes: [e.message || 'Erreur.', 'Le menu est gardé sur la tablette.'] });
        return;
      }
      w.lent('Pas de réponse du serveur… On vérifie si le menu est bien arrivé. Ne republiez pas.');
      verifier(3).then(function (v) {
        if (fini) return;
        if (v) { terminer(v, true); return; }
        diagnostic().then(function (k) {
          if (fini) return;
          fini = true; clearTimeout(minuteurLent); majStatutMenu(statutMenuTexte());
          w.fin({ ok: false, titre: 'Le menu n\'est pas parti : réessayez', lignes: [
            v === false ? 'Le serveur répond maintenant, mais ce menu n\'est pas arrivé. Il est gardé sur la tablette.' : 'Le serveur ne répond pas : impossible de vérifier. Le menu est gardé sur la tablette.',
            { t: DIAG[k], c: 'err' },
            'Réessayez « Publier » dans quelques minutes : si le menu était quand même arrivé, il ne sera pas publié deux fois.'] });
        });
      });
    }
    /** res : réponse du serveur, ou résumé retrouvé par la vérification (verifie = true). */
    function terminer(res, verifie) {
      if (fini) return;
      fini = true; clearTimeout(minuteurLent);
      lsDel('menubrouillon:' + d);
      var auj = aujourdhui(), l = [];
      var site = d === auj ? 'Site à jour' : d > auj ? 'Sur le site à partir du ' + libDate(d) : 'Date passée : la page « Le midi » ne change pas aujourd\'hui';
      var publieLe = res.publie_le || res.le;
      if (res.deja) l.push('Ce menu était déjà publié' + (publieLe ? ' à ' + heureDe(publieLe) : '') + ', identique : rien n\'a été renvoyé (ni PDF, ni nouvelle version). Pour réimprimer : « Renvoyer le PDF », en bas de l\'écran.');
      var mail = res.mail === true || res.mail === 1, enCours = res.mail === -1;
      if (!res.deja || mail) l.push(site + (mail ? (res.deja ? ', PDF renvoyé (l\'envoi précédent avait échoué).' : ', PDF envoyé.')
        : enCours ? ' ; PDF en cours d\'envoi : s\'il n\'arrive pas dans la boîte du bistrot, « Renvoyer le PDF ».'
        : verifie ? ' ; PDF pas envoyé : « Renvoyer le PDF » dans un moment.' : '.'));
      if (res.avertissement) l.push({ t: res.avertissement, c: 'err' });
      var image = !!res.story;
      if (avertImage) l.push({ t: avertImage, c: 'err' });
      else if (res.avertStory) l.push({ t: res.avertStory, c: 'err' });
      else if (res.imgAjoutee) l.push('Image de la story ajoutée à ce menu.');
      if (res.sto && image && d === auj && !(res.deja && storyFaite && !res.imgAjoutee)) l.push({ t: 'Prochaine étape : la story, en haut de l\'écran.', c: 'suite' });
      if (verifie) l.push('(Réponse lente : résultat vérifié auprès du serveur.)');
      if (S.ecran === 'menu' && MS.d === d) ecranMenu(d);
      w.fin({ ok: true, titre: res.deja ? 'Menu déjà publié' : res.corrige ? 'Menu corrigé et publié' : 'Menu publié', lignes: l,
        apres: function () { window.scrollTo(0, 0); } });
    }
  }

  /** v2.6.8 (4a) : renvoyer le PDF du menu publié pour le réimprimer (le site, la version et la story ne changent pas). */
  function renvoyerPdf() {
    if (S.attente) return;
    var r = MS.data || {}, d = MS.d;
    if (!r.menu || !r.menu.publie || r.menu.statut !== 'publie' || lsGet('menubrouillon:' + d)) {
      toast('Le menu a été modifié depuis sa publication : republiez-le (le PDF corrigé partira avec).', 7000); return;
    }
    var menu = menuPourGabarit();
    confirmer('Renvoyer le PDF ?', ['Le PDF du menu du ' + libDate(d) + ' (publié à ' + heureDe(r.menu.publie_le) + ') est renvoyé à la boîte mail du bistrot pour l\'impression, avec « (renvoi) » dans l\'objet.',
      'Rien d\'autre ne change : ni le site, ni la story.'], 'Renvoyer le PDF').then(function (ok) {
      if (!ok || S.attente) return;
      var w = fenetreAttente('Envoi du PDF…');
      w.etape('Fabrication du PDF', 0, 30, 1.2);
      window.BDSMenu.versPdf(menu).then(function (pdf) {
        w.etape('Envoi à la boîte mail du bistrot', 30, 95, 4);
        return appel('menuRenvoyerPdf', { d: d, pdf: pdf.base64, confirme: true, pv: C.version || '' }, { delai: 60000 });
      }).then(function () {
        w.fin({ ok: true, titre: 'PDF renvoyé', lignes: ['Il arrive dans la boîte mail du bistrot d\'ici une minute, avec « (renvoi) » dans l\'objet.'] });
      }, function (e) {
        if (!e.reseau) { w.fin({ ok: false, titre: 'PDF non renvoyé', lignes: [e.message] }); return; }
        diagnostic().then(function (k) {
          w.fin({ ok: false, orange: true, titre: 'Pas de réponse du serveur', lignes: [{ t: DIAG[k], c: 'err' }, 'Le PDF est peut-être parti quand même : regardez dans la boîte mail du bistrot avant de réessayer.'] });
        });
      });
    });
  }

  function ouvrirHistorique() {
    var zone = el('div', null, el('div', { class: 'squelette', text: 'Chargement…' }));
    var m = modale([el('h2', { text: 'Menus publiés' }), zone,
      el('div', { class: 'pied' }, el('div', { class: 'droite' }, el('button', { class: 'btn', text: 'Fermer', onclick: function () { m.fermer(); } })))]);
    appel('menuHistorique', {}).then(function (liste) {
      vider(zone);
      if (!liste.length) zone.appendChild(el('p', { class: 'aide', text: 'Aucun menu publié pour l\'instant.' }));
      liste.forEach(function (h) {
        var resume = RUB.map(function (R) { return (h.m[R[0]] || []).map(function (x) { return x.n; }).join(' / '); }).filter(Boolean).join(' · ');
        zone.appendChild(el('div', { class: 'ligne' },
          el('div', null, el('b', { text: maj1(libCourt(h.d)) }), h.nb > 1 ? ' (corrigé)' : '', el('div', { class: 'aide', text: resume })),
          el('button', { class: 'act', text: 'Reprendre', onclick: function () {
            confirmer('Reprendre ce menu ?', ['Le menu du ' + libDate(h.d) + ' remplace ce qui est saisi pour le ' + libDate(MS.d) + '. Rien n\'est publié tant que vous n\'appuyez pas sur « Publier ».'], 'Reprendre')
              .then(function (ok) { if (!ok) return; MS.m = copieMenu({ e: h.m.e, p: h.m.p, s: h.m.s, fr: h.m.fr || [], cj: h.m.cj || {} }); menuModifie(); m.fermer(); rendreMenu(); });
          } })));
      });
    }).catch(function (e) { vider(zone).appendChild(el('div', { class: 'msg-err', text: e.message })); });
  }

  /* ---------- Story Instagram et Facebook (bloc 7, v2.6) ---------- */
  var NOMS_RX = { ig: 'Instagram', fb: 'Facebook' };
  function etatStory(x, rx) {
    if (!x) return 'pas encore publiée' + (rx && rx.sim ? ' (simulation)' : '');
    var h = heureDe(x.le);
    return { reussi: 'publiée à ' + h + (x.id ? ' (n° ' + x.id + ')' : ''), simule: 'SIMULATION à ' + h + ' : aurait publié', echec: 'échec à ' + h + (x.m ? ' : ' + x.m : ''),
      incertain: 'résultat incertain à ' + h + ' : vérifiez avant de réessayer', en_cours: 'en cours depuis ' + h + '…', refuse: 'refusée : ' + (x.m || '') }[x.e] || x.e;
  }

  /** Bloc « Story » de l'écran Menu : seulement pour le menu publié du jour. */
  function blocStory(r, d) {
    var s = r.story;
    if (!s || d !== aujourdhui() || !r.menu || !r.menu.publie) return null;
    var b = el('div', { class: 'panneau' }, el('h3', { text: 'STORY INSTAGRAM / FACEBOOK' }));
    if (!s.rx.length) { b.appendChild(el('p', { class: 'aide', text: 'Instagram et Facebook sont désactivés (réglages patron).' })); return b; }
    s.rx.forEach(function (x) {
      var e = s.res[x.r];
      b.appendChild(el('div', { class: 'ligne' }, el('div', null, el('b', { text: NOMS_RX[x.r] + (x.force ? ' (simulation en TEST)' : x.sim ? ' (simulation)' : '') }),
        el('div', { class: e && (e.e === 'echec' || e.e === 'incertain') ? 'msg-err' : 'aide', text: etatStory(e, x) })),
        e && e.e === 'incertain' ? el('button', { class: 'act', text: 'Vérifier', onclick: function () { verifierStory(d, x.r); } }) : null));
    });
    var faits = s.rx.filter(function (x) { return s.res[x.r]; });
    var aRefaire = s.rx.filter(function (x) { var e = s.res[x.r]; return e && (e.e === 'echec' || e.e === 'incertain'); }).map(function (x) { return x.r; });
    if (s.anc) b.appendChild(el('div', { class: 'avert', text: 'Le menu a été corrigé après une story : publiez la story corrigée, puis supprimez l\'ancienne à la main dans l\'app Instagram et sur Facebook (l\'appli ne peut pas le faire).' }));
    if (s.mod || (r.menu && r.menu.statut === 'modifie')) { b.appendChild(el('p', { class: 'aide', text: 'Le menu a été modifié depuis sa publication : republiez-le d\'abord.' })); return b; }
    if (!s.img) { b.appendChild(el('p', { class: 'msg-err', text: 'L\'image de la story n\'a pas été rangée avec ce menu : republiez le menu.' })); return b; }
    if (s.pat && !S.session) { b.appendChild(el('p', { class: 'aide', text: 'La story est réservée aux patrons (réglage).' })); return b; }
    var jj = d.slice(8, 10) + '/' + d.slice(5, 7);
    if (!faits.length) b.appendChild(el('button', { class: 'btn principal', text: s.anc ? 'Publier la story corrigée' : 'Publier le menu du ' + jj + ' en story', onclick: function () { confirmerStory(d, s, null); } }));
    else if (faits.length < s.rx.length) {
      var reste = s.rx.filter(function (x) { return !s.res[x.r]; }).map(function (x) { return x.r; });
      b.appendChild(el('button', { class: 'btn', text: 'Publier aussi sur ' + reste.map(function (k) { return NOMS_RX[k]; }).join(' et '), onclick: function () { confirmerStory(d, s, reste); } }));
    }
    aRefaire.forEach(function (k) {
      b.appendChild(el('button', { class: 'btn', style: 'margin-left:8px', text: 'Réessayer ' + NOMS_RX[k], onclick: function () { confirmerStory(d, s, [k]); } }));
    });
    b.appendChild(el('p', { class: 'aide', text: 'Possible de ' + s.fen[0].replace(':', 'h') + ' à ' + s.fen[1].replace(':', 'h') + '. Une seule demande à la fois : la story ne passe pas par la file d\'envoi hors connexion.' }));
    return b;
  }

  /** Confirmation (A2) : l'image renvoyée par le serveur, celle qui sera vraiment publiée. Pas de file d'envoi (B7). */
  function confirmerStory(d, s, reseaux) {
    var zone = el('div', { class: 'squelette', text: 'Chargement de l\'image…' });
    var btn = el('button', { class: 'btn principal', text: 'Publier la story', disabled: true });
    var m = modale([el('h2', { text: 'Publier la story ?' }), zone,
      el('div', { class: 'pied' }, el('div', { class: 'droite' }, el('button', { class: 'btn', text: 'Retour', onclick: function () { m.fermer(); } }), btn))]);
    appel('storyApercu', { d: d }).then(function (a) {
      var rx = a.rx.filter(function (x) { return !reseaux || reseaux.indexOf(x.r) >= 0; });
      var vrais = rx.filter(function (x) { return !x.sim; }), sims = rx.filter(function (x) { return x.sim; });
      vider(zone).className = '';
      zone.appendChild(el('img', { src: 'data:image/jpeg;base64,' + a.img, alt: 'Image de la story', style: 'display:block;max-height:52vh;max-width:100%;margin:0 auto 10px;border:1px solid #ddd3b8;border-radius:6px' }));
      if (vrais.length) zone.appendChild(el('div', { class: 'avert', text: 'Cette image va être publiée en story ' + vrais.map(function (x) { return x.r === 'ig' ? 'sur le compte Instagram ' + (C.env === 'test' ? '@bistrotdesainte.test (compte de test, sans abonnés)' : '@bistrotdesainte') : 'sur la page Facebook Bistrot de Sainté'; }).join(' et ') +
        ', visible par tous les abonnés pendant 24 h. Elle ne pourra être retirée qu\'à la main depuis ' + vrais.map(function (x) { return x.r === 'ig' ? 'l\'app Instagram' : 'Facebook (ou Meta Business Suite)'; }).join(' et ') + '.' }));
      if (sims.length) zone.appendChild(el('div', { class: 'info', text: 'SIMULATION pour ' + sims.map(function (x) { return NOMS_RX[x.r]; }).join(' et ') + ' : rien ne sera publié, le journal notera « aurait publié ».' }));
      zone.appendChild(el('p', { class: 'aide', text: 'Un mail avec l\'image et le résultat part aux patrons.' }));
      btn.disabled = false;
      btn.onclick = function () {
        if (S.attente) return;
        m.fermer();
        lancerStory(d, reseaux, rx);
      };
    }).catch(function (e) { vider(zone).appendChild(el('div', { class: 'msg-err', text: e.message })); zone.className = ''; });
  }

  /**
   * v2.6.8 (point 2) : publication de la story dans la fenêtre d'attente (environ 20 s ; 22 s le 28/12). Jauge estimée par étapes :
   * image déposée, préparation par Instagram, publication. Au-delà de 40 s : jauge orange et vérification (menuLire, hors file d'attente) ;
   * sans réponse : on suit l'état de la story sur le serveur avant tout message d'échec.
   */
  function lancerStory(d, reseaux, rx) {
    var demandes = rx.map(function (x) { return x.r; }), sim = rx.every(function (x) { return x.sim; }), fini = false, minuteurLent = null;
    var nom = demandes.indexOf('ig') >= 0 ? 'Instagram' : 'Facebook';
    var w = fenetreAttente('Publication de la story…');
    if (sim) w.etape('Simulation : rien n\'est publié', 0, 95, 1.5);
    else w.etape('Image déposée', 0, 25, 2, { apres: 4, texte: 'Préparation par ' + nom, de: 25, a: 75, tau: 6, suite: { apres: 12, texte: 'Publication', de: 75, a: 95, tau: 5 } });
    minuteurLent = setTimeout(function () {
      if (fini) return;
      w.lent('Connexion lente… On vérifie si la story est bien partie. Ne réessayez pas.');
      suivre(1, false);
    }, 40000);
    var p = { d: d, confirme: true }; if (reseaux) p.r = reseaux;
    appel('storyPublier', p, { delai: 120000 }).then(function (res) { conclure(res.res, false); }, function (e) {
      if (fini) return;
      if (!e.reseau) { fini = true; clearTimeout(minuteurLent); w.fin({ ok: false, titre: 'Story non publiée', lignes: [e.message], apres: rafraichirMenu }); return; }
      w.lent('Pas de réponse du serveur… On vérifie si la story est bien partie. Ne réessayez pas.');
      suivre(20, true);
    });

    function rafraichirMenu() { if (S.ecran === 'menu' && MS.d === d) ecranMenu(d); window.scrollTo(0, 0); }
    /** État des réseaux demandés sur le serveur. apresEchec : la demande n'a pas abouti, donc « rien sur le serveur » = pas partie. */
    function suivre(essais, apresEchec) {
      envoyer('menuLire', { d: d }, { delai: 15000 }).then(function (r) {
        if (fini) return;
        var st = r.story || {}, res = {}, enCours = false, absent = false;
        demandes.forEach(function (k) { var x = (st.res || {})[k]; res[k] = x || null; if (!x) absent = true; else if (x.e === 'en_cours') enCours = true; });
        if (!enCours && !absent) { conclure(res, true); return; }
        if (absent && !enCours && apresEchec) { fin(false, 'La story n\'est pas partie : réessayez', ['Le serveur répond maintenant, mais la story n\'y est pas arrivée.', 'Vous pouvez réessayer depuis l\'écran Menu.']); return; }
        if (essais > 1) attendre(8000).then(function () { suivre(essais - 1, apresEchec); });
        else if (apresEchec) fin(false, 'Story toujours en cours', ['Le serveur la prépare encore. Ne réessayez pas : rouvrez l\'écran Menu dans quelques minutes pour voir le résultat.']);
      }, function () {
        if (fini) return;
        if (essais > 1 && apresEchec) { attendre(8000).then(function () { suivre(essais - 1, apresEchec); }); return; }
        if (!apresEchec) return;   // la demande principale court encore
        diagnostic().then(function (k) { fin(false, 'Résultat inconnu', [{ t: DIAG[k], c: 'err' }, 'Ne réessayez pas tout de suite : rouvrez l\'écran Menu dans quelques minutes pour voir si la story est partie.']); });
      });
    }
    function fin(ok, titre, lignes) {
      if (fini) return;
      fini = true; clearTimeout(minuteurLent);
      w.fin({ ok: ok, orange: !ok, titre: titre, lignes: lignes, apres: rafraichirMenu });
    }
    function conclure(res, verifie) {
      if (fini) return;
      var ks = Object.keys(res || {}).filter(function (k) { return demandes.indexOf(k) >= 0 || !reseaux; });
      var bons = ks.filter(function (k) { return res[k] && (res[k].e === 'reussi' || res[k].e === 'simule'); });
      var l = ks.map(function (k) { var x = res[k]; return { t: NOMS_RX[k] + ' : ' + etatStory(x), c: x && (x.e === 'reussi' || x.e === 'simule') ? '' : 'err' }; });
      if (ks.some(function (k) { return res[k] && res[k].e === 'incertain'; })) l.push('Résultat incertain : regardez sur Instagram ou Facebook avant de réessayer (bouton « Vérifier » sur l\'écran Menu).');
      if (verifie) l.push('(Réponse lente : résultat vérifié auprès du serveur.)');
      var tous = bons.length === ks.length && ks.length > 0;
      fini = true; clearTimeout(minuteurLent);
      if (S.ecran === 'menu' && MS.d === d) ecranMenu(d);
      w.fin({ ok: tous, orange: !tous && bons.length > 0, titre: tous ? (sim ? 'Simulation terminée' : 'Story publiée') : bons.length ? 'Story publiée en partie' : 'Story non publiée', lignes: l,
        apres: function () { window.scrollTo(0, 0); } });
    }
  }

  function verifierStory(d, r) {
    appel('storyVerifier', { d: d, r: r }).then(function (x) {
      toast(NOMS_RX[r] + ' : ' + (x && x.e === 'reussi' ? 'la story est bien publiée.' : 'aucune story trouvée, vous pouvez réessayer.'), 7000);
      if (S.ecran === 'menu' && MS.d === d) ecranMenu(d);
    }).catch(function (e) { toast(e.message, 7000); });
  }

  /* ---------- Patron : Instagram et Facebook (clé en écriture seule, état, déconnexion) ---------- */
  function ongInstagram(zone) {
    appel('metaEtat', {}).then(function (e) {
      vider(zone);
      zone.appendChild(el('h3', { text: 'Instagram et Facebook (story du menu)' }));
      if (e.env === 'test') zone.appendChild(el('div', { class: 'info', text: 'TEST : Facebook reste toujours en simulation ; Instagram publie seulement sur le compte de test, avec la clé « Menu du jour TEST ».' }));
      zone.appendChild(el('div', { class: 'ligne' }, el('div', null, el('b', { text: 'Clé Meta' }),
        el('div', { class: 'aide', text: e.cle ? 'Clé enregistrée le ' + e.le.slice(8, 10) + '/' + e.le.slice(5, 7) + ' à ' + heureDe(e.le) + '. Elle n\'est jamais réaffichée.' : 'Aucune clé enregistrée.' }))));
      var champ = el('input', { type: 'password', autocomplete: 'off', placeholder: 'Coller ici la clé générée chez Meta', spellcheck: 'false' });
      var bc = el('button', { class: 'act', text: e.cle ? 'Remplacer la clé' : 'Enregistrer la clé', onclick: function () {
        var v = champ.value.trim(); champ.value = '';
        if (!v) return;
        bc.disabled = true;
        appel('metaCle', { cle: v }).then(function () { v = ''; toast('Clé enregistrée.'); ongInstagram(zone); }, function (x) { v = ''; bc.disabled = false; toast(x.message, 9000); });
      } });
      zone.appendChild(el('div', { class: 'ligne', style: 'display:block' }, el('div', { class: 'aide', text: 'La clé est vérifiée chez Meta (bon utilisateur système, autorisations de la liste fermée) avant d\'être enregistrée côté serveur.' }), champ,
        el('div', { style: 'margin-top:8px' }, bc)));
      var manque = [];
      if (!e.attendu) manque.push('meta_utilisateur'); if (!e.ig) manque.push('meta_ig_id'); if (e.env === 'prod' && !e.page) manque.push('meta_page_id'); if (!e.gcs) manque.push('gcs_bucket et gcs_compte_service');
      if (manque.length) zone.appendChild(el('p', { class: 'aide', text: 'Réglages à remplir (onglet Réglages) : ' + manque.join(', ') + '.' }));
      zone.appendChild(el('p', { class: 'aide', text: 'Réseaux : ' + (e.rx.length ? e.rx.map(function (x) { return NOMS_RX[x.r] + (x.sim ? ' (simulation)' : ''); }).join(', ') : 'aucun actif') + '. Coupure d\'urgence et simulation : réglages instagram_actif, facebook_actif, story_simulation.' }));
      if (e.cle) zone.appendChild(el('button', { class: 'btn', text: 'Déconnecter Instagram et Facebook', onclick: function () {
        confirmer('Déconnecter Instagram et Facebook ?', ['La clé Meta sera effacée du serveur : plus aucune story ne pourra être publiée tant qu\'un patron n\'en colle pas une nouvelle.',
          'En cas de vol ou de doute, révoquez d\'abord le jeton chez Meta (Paramètres de l\'entreprise › Utilisateurs système › Révoquer les tokens) et retirez-lui la page et l\'Instagram.'], 'Déconnecter')
          .then(function (ok) { if (ok) appel('metaDeconnecter', { confirme: true }).then(function () { toast('Clé effacée.'); ongInstagram(zone); }).catch(function (x) { toast(x.message, 6000); }); });
      } }));
      zone.appendChild(el('h3', { text: 'Dernières stories', style: 'margin-top:18px' }));
      if (!e.hist.length) zone.appendChild(el('p', { class: 'aide', text: 'Aucune story pour l\'instant.' }));
      e.hist.forEach(function (h) {
        zone.appendChild(el('div', { class: 'ligne' }, el('div', null, el('b', { text: maj1(libCourt(h.d)) + ' · v' + h.v + ' · ' + NOMS_RX[h.r] }),
          el('div', { class: 'aide', text: etatStory({ e: h.e, le: h.le, id: h.id, m: h.m }) + ' · par ' + h.par }))));
      });
    }).catch(erreurDans(zone));
  }

  /* ---------- Patron : la carte à l'année ---------- */
  function ongCarte(zone) {
    appel('carteListe', {}).then(function (liste) {
      vider(zone);
      zone.appendChild(el('h3', { text: 'La carte (plats à l\'année)' }));
      zone.appendChild(el('p', { class: 'aide', text: '« Description du jour » : l\'équipe réécrit chaque jour la description de ce plat dans l\'écran Menu du jour (le nom et le prix restent ici). Nom, description et prix s\'affichent sur le PDF du menu (sur le site, le bloc « À la carte » est écrit par Site). « Retirer » enlève le plat de la carte sans l\'effacer ; l\'équipe coche « pas aujourd\'hui » en cas de rupture. Les prix de la formule se règlent dans l\'onglet Réglages.' }));
      liste.concat([{ i: '', n: '', d: '', p: '', a: true, o: 0 }]).forEach(function (c) {
        var n = el('input', { value: c.n, placeholder: c.i ? '' : 'Nouveau plat', maxlength: '80' });
        var dd = el('input', { value: c.d, placeholder: 'Description', maxlength: '160' });
        var p = el('input', { value: c.p, placeholder: 'Prix (ex. 13 ou 11€ ou 20€)', maxlength: '20', style: 'max-width:200px' });
        var o = el('input', { value: String(c.o || ''), type: 'number', placeholder: 'Ordre', style: 'max-width:90px' });
        var jr = el('input', { type: 'checkbox', style: 'width:auto;margin-right:6px' }); jr.checked = !!c.j;
        function envoyer(actif) {
          appel('carteEnregistrer', { i: c.i, n: n.value, d: dd.value, p: p.value, o: Number(o.value) || 0, a: actif, j: jr.checked }).then(function () {
            toast(actif === false ? 'Plat retiré de la carte' : 'Plat enregistré'); ongCarte(zone);
          }).catch(function (e) { toast(e.message, 5000); });
        }
        zone.appendChild(el('div', { class: 'ligne', style: 'display:block;opacity:' + (c.a ? 1 : 0.55) },
          el('div', { class: 'rang' }, n, dd), el('div', { style: 'display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;align-items:center' }, p, o,
            el('label', { style: 'display:flex;align-items:center;font-size:14px;white-space:nowrap', title: 'L\'équipe peut écrire chaque jour la description de ce plat dans l\'écran Menu du jour' }, jr, 'Description du jour'),
            el('button', { class: 'act', text: c.i ? 'Enregistrer' : 'Ajouter', onclick: function () { envoyer(c.i ? c.a : true); } }),
            c.i ? (c.a ? el('button', { class: 'act rouge', text: 'Retirer', onclick: function () {
              confirmer('Retirer « ' + c.n + ' » de la carte ?', ['Le plat n\'apparaîtra plus sur le PDF du menu du jour. Il reste enregistré : « Remettre » le fait revenir.'], 'Retirer').then(function (ok) { if (ok) envoyer(false); });
            } }) : el('button', { class: 'act', text: 'Remettre', onclick: function () { envoyer(true); } })) : null)));
      });
    }).catch(erreurDans(zone));
  }

  /* ---------- Patron : boissons du midi (encadré du PDF, v2.5) ---------- */
  function ongBoissons(zone) {
    appel('boissonsListe', {}).then(function (liste) {
      vider(zone);
      zone.appendChild(el('h3', { text: 'Boissons du midi (encadré du PDF)' }));
      zone.appendChild(el('p', { class: 'aide', text: 'Lignes de l\'encadré « Suggestions boissons du bistrot », sous La carte sur le PDF du menu et l\'image story (pas sur le site ni sur l\'écran du jour). 5 lignes au plus. Prix en texte libre : « 5€ », ou un prix long sur sa propre ligne, par exemple « pichet 25 cl · 6,50€ / 50 cl · 12€ ». « Retirer » enlève la ligne sans l\'effacer. Titre, note du bas et marche/arrêt de l\'encadré : onglet Réglages (boissons_titre, boissons_note, boissons_actif). Si le menu ne tient pas sur une page, l\'encadré est retiré automatiquement.' }));
      liste.concat([{ i: '', n: '', d: '', p: '', a: true, o: 0 }]).forEach(function (b) {
        var n = el('input', { value: b.n, placeholder: b.i ? '' : 'Nouvelle ligne (ex. Café gourmand)', maxlength: '60' });
        var dd = el('input', { value: b.d, placeholder: 'Détail (facultatif)', maxlength: '140' });
        var p = el('input', { value: b.p, placeholder: 'Prix (facultatif)', maxlength: '50', style: 'max-width:280px' });
        var o = el('input', { value: String(b.o || ''), type: 'number', placeholder: 'Ordre', style: 'max-width:90px' });
        function envoyer(actif) {
          appel('boissonsEnregistrer', { i: b.i, n: n.value, d: dd.value, p: p.value, o: Number(o.value) || 0, a: actif }).then(function () {
            toast(actif === false ? 'Ligne retirée de l\'encadré' : 'Ligne enregistrée'); ongBoissons(zone);
          }).catch(function (e) { toast(e.message, 5000); });
        }
        zone.appendChild(el('div', { class: 'ligne', style: 'display:block;opacity:' + (b.a ? 1 : 0.55) },
          el('div', { class: 'rang' }, n, dd), el('div', { style: 'display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;align-items:center' }, p, o,
            el('button', { class: 'act', text: b.i ? 'Enregistrer' : 'Ajouter', onclick: function () { envoyer(b.i ? b.a : true); } }),
            b.i ? (b.a ? el('button', { class: 'act rouge', text: 'Retirer', onclick: function () {
              confirmer('Retirer « ' + b.n + ' » de l\'encadré ?', ['La ligne n\'apparaîtra plus sur le PDF du menu. Elle reste enregistrée : « Remettre » la fait revenir.'], 'Retirer').then(function (ok) { if (ok) envoyer(false); });
            } }) : el('button', { class: 'act', text: 'Remettre', onclick: function () { envoyer(true); } })) : null)));
      });
    }).catch(erreurDans(zone));
  }

  demarrer();
})();
