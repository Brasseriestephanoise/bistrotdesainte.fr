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
  function libCourt(s) { return versDate(s).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function jourSemaine(s) { var j = versDate(s).getUTCDay(); return j === 0 ? 7 : j; }
  function aujourdhui() { return (S.jour && S.jour.auj) || ymd(new Date()); }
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
  function appel(a, p) {
    var pr = chaine.then(function () { return envoyer(a, p || {}); });
    chaine = pr.catch(function () { /* la chaîne continue */ });
    return pr;
  }

  function envoyer(a, p) {
    if (!C.api) return Promise.reject(erreur('Le moteur n\'est pas encore branché sur cette page.', false));
    S.derniere = Date.now();
    var ctrl = window.AbortController ? new AbortController() : null;
    var lent = setTimeout(function () { bandeauLent(true); }, 8000);
    var coupe = setTimeout(function () { if (ctrl) ctrl.abort(); }, 30000);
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
        throw erreur('Pas de réponse du serveur.', true);
      });
  }
  function erreur(m, reseau, code) { var e = new Error(m); e.reseau = !!reseau; e.serveur = false; e.code = code || ''; return e; }

  function bandeauLent(oui) {
    S.lent = oui; majBandeau();
  }
  function majBandeau() {
    var b = vider($('bandeau'));
    var n = fileLire().length;
    if (S.lent) {
      b.appendChild(el('span', { text: navigator.onLine === false ? 'Hors connexion : les actions sont gardées et partiront au retour du réseau.' : 'Connexion lente, on réessaie…' }));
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
    window.addEventListener('hashchange', route);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && S.ecran === 'jour' && !S.modale) rafraichir(true); });
    window.addEventListener('online', function () { traiterFile(true); });
    setInterval(function () {
      if (document.hidden || S.modale || S.ecran !== 'jour' || fileLire().length || !(S.jeton || S.session)) return;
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
    if (h < 10 || h > 23 || Date.now() - S.derniere < 300000 || S.envoiEnCours) return;
    appel('ping', {}).catch(function () { /* silencieux */ });
  }

  function route() {
    var h = location.hash || '#/';
    if (S.modale) fermerToutes();
    if (h.indexOf('#/patron') === 0) return ecranPatron(h.split('/')[2] || '');
    if (!S.jeton && !S.session) return ecranBienvenue();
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
      if (r.m === 0 && c) { c.auj = r.auj; c.h = r.h; garderCopie(c); }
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
        el('div', { class: 'date', text: (date === auj ? 'Aujourd\'hui · ' : '') + libDate(date) }),
        el('button', { class: 'hb', 'aria-label': 'Jour suivant', text: '▶', onclick: function () { aller('#/jour/' + decaler(date, 1)); } }),
        date !== auj ? el('button', { class: 'hb', text: 'Aujourd\'hui', onclick: function () { aller('#/jour/' + auj); } }) : null),
      el('button', { class: 'hb', text: '🔍', 'aria-label': 'Rechercher', onclick: ouvrirRecherche }),
      el('button', { class: 'hb', text: 'Patron', onclick: function () { aller('#/patron'); } }),
      el('button', { class: 'hb principal', text: '+ Réservation', onclick: function () { ouvrirFormulaire(null); } })
    ]);
    var app = vider($('app'));
    if (C.env === 'test') app.appendChild(el('div', { class: 'info', text: 'Copie de TEST — données fictives uniquement.' }));
    if (!S.jour || !S.jour.j) { app.appendChild(el('div', { class: 'squelette', text: 'Chargement du ' + libDate(date) + '…' })); return; }
    var g = reglages();
    if (g.jo.split(',').indexOf(String(jourSemaine(date))) < 0 || (g.fe || '').split(',').indexOf(date) >= 0) app.appendChild(el('div', { class: 'info', text: 'Jour normalement fermé.' }));
    var ja = jourAffiche();
    app.appendChild(el('main', { class: 'jour' }, blocService(ja, 'm', 'Midi'), blocService(ja, 's', 'Soir')));
    app.appendChild(el('footer', { text: (S.session ? S.session.email : (lsGet('nom-appareil') || 'Appareil')) + ' · ' + (C.version || '') + (S.jour.h ? ' · à jour à ' + S.jour.h : ' · copie locale') }));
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
            el('div', null, el('div', { style: 'font-weight:700;text-transform:capitalize', text: libCourt(r.d) }), el('div', { text: r.h })),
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
    var tabs = [['appareils', 'Appareils'], ['patrons', 'Patrons'], ['reglages', 'Réglages'], ['sauvegardes', 'Sauvegardes'], ['donnees', 'Données personnelles']];
    onglet = onglet || 'appareils';
    page.appendChild(el('div', { class: 'onglets' }, tabs.map(function (t) {
      return el('button', { class: 'puce' + (t[0] === onglet ? ' on' : ''), text: t[1], onclick: function () { aller('#/patron/' + t[0]); } });
    }), el('button', { class: 'puce', text: 'Se déconnecter', onclick: function () {
      appel('deconnexion', {}).catch(function () { /* rien */ }).then(function () { oublierSession(); toast('Déconnecté'); aller('#/'); });
    } })));
    page.appendChild(el('p', { class: 'aide', text: 'Connecté : ' + S.session.email }));
    var zone = el('div', { class: 'panneau' }, el('div', { class: 'squelette', text: 'Chargement…' }));
    page.appendChild(zone);
    ({ appareils: ongAppareils, patrons: ongPatrons, reglages: ongReglages, sauvegardes: ongSauvegardes, donnees: ongDonnees }[onglet] || ongAppareils)(zone);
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

  demarrer();
})();
