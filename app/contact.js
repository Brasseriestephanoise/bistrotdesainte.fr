/* Formulaire de contact du site – Le Bistrot de Sainté (bloc 5).
 * Inséré par le site dans <div id="form-contact"> (page /infos-contact/, ancre #nous-ecrire).
 * Le texte de repli du site (téléphone + adresse protégée) reste en place tant que le serveur n'a pas confirmé qu'il peut envoyer :
 * jamais de formulaire qui n'envoie rien. Aucune adresse e-mail du bistrot dans ce fichier : le routage se fait côté serveur.
 * Tout texte est inséré par textContent (jamais de HTML). */
(function () {
  'use strict';
  var API = 'https://script.google.com/macros/s/AKfycbwoVaxOsNFFrhh6U2ZJGcPjqqkzIDl_jzUOTLmaUqfmz-tJVFRlc016ACKTjBjfSoSs/exec', ENV = 'prod';
  var hote = document.getElementById('form-contact');
  if (!hote || hote.getAttribute('data-bds') === '1') return;
  hote.setAttribute('data-bds', '1');
  if (!API || API.indexOf('__') === 0 || !window.fetch) return; // moteur pas encore branché : le repli du site reste

  var SUJETS = [['groupe', 'Réservation de groupe'], ['privatisation', 'Privatisation'], ['evenements', 'Proposer une expo ou un concert'],
    ['recrutement', 'Candidature'], ['presse', 'Presse / partenariat'], ['autre', 'Autre demande']];
  var CLE = 'bds-contact-' + ENV, ouvertLe = Date.now();

  function lsGet() { try { return JSON.parse(localStorage.getItem(CLE) || 'null'); } catch (e) { return null; } }
  function lsSet(v) { try { localStorage.setItem(CLE, JSON.stringify(v)); } catch (e) { /* rien */ } }
  function el(tag, props) {
    var e = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return e;
  }

  /** Un appel au moteur : 8 s → message « Connexion lente », abandon à 30 s. */
  function appel(a, p, surLent) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var lent = setTimeout(function () { if (surLent) surLent(); }, 8000);
    var coupe = setTimeout(function () { if (ctrl) ctrl.abort(); }, 30000);
    return fetch(API, { method: 'POST', body: JSON.stringify({ a: a, p: p, e: ENV }), redirect: 'follow', credentials: 'omit', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (res) { clearTimeout(lent); clearTimeout(coupe); if (!res || !res.ok) { var x = new Error((res && res.m) || 'Erreur.'); x.serveur = true; throw x; } return res.r; },
        function (e) { clearTimeout(lent); clearTimeout(coupe); if (e && e.serveur) throw e; var x = new Error('Pas de réponse du serveur.'); x.reseau = true; throw x; });
  }

  /* ---------- Style propre au formulaire (aux couleurs du site, sans toucher à /assets/site.css) ---------- */
  if (!document.getElementById('bds-contact-style')) {
    var st = document.createElement('style'); st.id = 'bds-contact-style';
    st.textContent = '.bds-f{display:grid;gap:14px;max-width:640px}.bds-f label{display:block;font-weight:700;margin-bottom:6px}' +
      '.bds-f input,.bds-f select,.bds-f textarea{font:inherit;width:100%;box-sizing:border-box;padding:12px 14px;border:1.5px solid #d9cfb0;border-radius:12px;background:#fff;color:#1c1c1c}' +
      '.bds-f textarea{min-height:140px;resize:vertical}.bds-f input:focus,.bds-f select:focus,.bds-f textarea:focus{outline:2px solid #b8932f;outline-offset:1px}' +
      '.bds-2{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:560px){.bds-2{grid-template-columns:1fr}}' +
      '.bds-b{font:inherit;font-weight:700;border:0;border-radius:999px;padding:14px 26px;background:#105E35;color:#FCF8E4;cursor:pointer;justify-self:start;min-height:48px}' +
      '.bds-b[disabled]{opacity:.6;cursor:wait}.bds-pi{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}' +
      '.bds-m{font-size:.9em;opacity:.8}.bds-e{color:#b3261e;font-weight:600}.bds-ok{background:#e8f3ec;border-radius:14px;padding:16px 18px}' +
      '.bds-l{background:#fdf1d6;border-radius:10px;padding:10px 14px}';
    document.head.appendChild(st);
  }

  var repli = Array.prototype.slice.call(hote.childNodes).filter(function (n) { return n.nodeName !== 'SCRIPT'; });
  function montrerRepli(oui) { repli.forEach(function (n) { if (n.style) n.style.display = oui ? '' : 'none'; }); }

  function construire() {
    var params = new URLSearchParams(location.search);
    var pre = params.get('sujet');
    var sujet = el('select', { id: 'bds-sujet', name: 'sujet', required: true }, el('option', { value: '', text: 'Choisissez un sujet' }));
    SUJETS.forEach(function (s) { sujet.appendChild(el('option', { value: s[0], text: s[1], selected: s[0] === pre })); });
    var nom = el('input', { id: 'bds-nom', name: 'nom', autocomplete: 'name', maxlength: '80', required: true });
    var email = el('input', { id: 'bds-email', name: 'email', type: 'email', autocomplete: 'email', maxlength: '120', required: true });
    var tel = el('input', { id: 'bds-tel', name: 'tel', type: 'tel', autocomplete: 'tel', maxlength: '25', required: true });
    var msg = el('textarea', { id: 'bds-msg', name: 'message', maxlength: '4000', required: true });
    var fichier = el('input', { id: 'bds-pj', name: 'pj', type: 'file', accept: 'application/pdf,.pdf' });
    var zonePj = el('div', null, el('label', { for: 'bds-pj', text: 'CV en PDF (facultatif, 2 Mo maximum)' }), fichier);
    var piege = el('div', { class: 'bds-pi', 'aria-hidden': 'true' }, el('label', { for: 'bds-site', text: 'Ne pas remplir' }), el('input', { id: 'bds-site', name: 'site', tabindex: '-1', autocomplete: 'off' }));
    var info = el('div', { role: 'status', 'aria-live': 'polite' });
    var aide = {};
    ['nom', 'email', 'tel', 'msg'].forEach(function (k) { aide[k] = el('div', { id: 'bds-aide-' + k, class: 'bds-e', 'aria-live': 'polite' }); });
    var btn = el('button', { class: 'bds-b', type: 'submit', text: 'Envoyer' });
    function majPj() { zonePj.style.display = sujet.value === 'recrutement' ? '' : 'none'; }
    sujet.addEventListener('change', majPj);
    var f = el('form', { class: 'bds-f', novalidate: true },
      el('div', null, el('label', { for: 'bds-sujet', text: 'Sujet' }), sujet),
      el('div', { class: 'bds-2' }, el('div', null, el('label', { for: 'bds-nom', text: 'Nom' }), nom, aide.nom), el('div', null, el('label', { for: 'bds-email', text: 'E-mail' }), email, aide.email)),
      el('div', null, el('label', { for: 'bds-tel', text: 'Téléphone' }), tel, aide.tel),
      el('div', null, el('label', { for: 'bds-msg', text: 'Message' }), msg, aide.msg),
      zonePj, piege, btn, info,
      el('p', { class: 'bds-m', text: 'Vos coordonnées servent uniquement à vous répondre (le téléphone, seulement à vous rappeler si besoin). Votre message nous est transmis par e-mail ; le site n\'en garde qu\'une trace sans son contenu, effacée après 30 jours.' }));
    majPj();

    // Nom, e-mail, téléphone et message obligatoires : bouton bloqué et message sous le champ tant qu'ils ne sont pas bons.
    function telOk(t) { t = t.trim(); var n = t.replace(/\D/g, '').length; return /^\+?[0-9][0-9 .()\-]*$/.test(t) && n >= 10 && n <= 15; }
    var champs = {
      nom: [nom, function (v) { return v.trim() ? '' : 'Indiquez votre nom.'; }],
      email: [email, function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Indiquez une adresse e-mail valide.'; }],
      tel: [tel, function (v) { return telOk(v) ? '' : (v.trim() ? 'Numéro invalide : au moins 10 chiffres (ex. 06 12 34 56 78 ou +33 6…).' : 'Indiquez votre numéro de téléphone.'); }],
      msg: [msg, function (v) { return v.trim().length >= 5 ? '' : 'Écrivez votre message.'; }]
    };
    function verifier() {
      var ok = !!sujet.value;
      Object.keys(champs).forEach(function (k) {
        var c = champs[k], e = c[1](c[0].value);
        if (e) ok = false;
        aide[k].textContent = c[0].getAttribute('data-vu') ? e : '';
        c[0].setAttribute('aria-invalid', e && c[0].getAttribute('data-vu') ? 'true' : 'false');
      });
      btn.disabled = !ok;
      return ok;
    }
    Object.keys(champs).forEach(function (k) {
      var c = champs[k][0];
      c.setAttribute('aria-describedby', 'bds-aide-' + k);
      c.addEventListener('input', verifier);
      c.addEventListener('blur', function () { c.setAttribute('data-vu', '1'); verifier(); });
    });
    sujet.addEventListener('change', verifier);
    verifier();

    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      info.className = ''; info.textContent = '';
      var err = !sujet.value ? 'Choisissez un sujet.' : !nom.value.trim() ? 'Indiquez votre nom.' : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim()) ? 'Adresse e-mail invalide.' : !telOk(tel.value) ? 'Indiquez un numéro de téléphone valide (au moins 10 chiffres).' : msg.value.trim().length < 5 ? 'Écrivez votre message.' : '';
      var fic = sujet.value === 'recrutement' && fichier.files && fichier.files[0];
      if (!err && fic && fic.size > 2 * 1024 * 1024) err = 'Le PDF dépasse 2 Mo.';
      if (!err && fic && !/\.pdf$/i.test(fic.name)) err = 'Seuls les fichiers PDF sont acceptés.';
      if (err) { info.className = 'bds-e'; info.textContent = err; return; }
      btn.disabled = true; btn.textContent = 'Envoi…';
      (fic ? lirePdf(fic) : Promise.resolve(null)).then(function (pj) {
        return appel('contact', { sujet: sujet.value, nom: nom.value, email: email.value, tel: tel.value, message: msg.value, site: piege.querySelector('input').value,
          ms: Date.now() - ouvertLe, pj: pj }, function () { info.className = 'bds-l'; info.textContent = 'Connexion lente, on réessaie…'; });
      }).then(function () {
        // Accusé de réception seulement après la confirmation du serveur.
        f.replaceWith(el('div', { class: 'bds-ok', role: 'status' }, el('strong', { text: 'Message envoyé, merci !' }), el('br'), 'Nous vous répondons rapidement à l\'adresse indiquée.'));
      }, function (e) {
        btn.disabled = false; btn.textContent = 'Envoyer';
        info.className = 'bds-e';
        info.textContent = e.reseau ? 'Le message n\'est pas parti (connexion). Réessayez, ou appelez-nous :' : e.message;
        if (e.reseau) montrerRepli(true);
      });
    });
    return f;
  }

  function lirePdf(fic) {
    return new Promise(function (ok, ko) {
      var r = new FileReader();
      r.onload = function () { var s = String(r.result); ok({ nom: fic.name, b64: s.slice(s.indexOf(',') + 1) }); };
      r.onerror = function () { ko(new Error('Fichier illisible.')); };
      r.readAsDataURL(fic);
    });
  }

  var formulaire = null;
  function afficher() { if (formulaire) return; formulaire = construire(); montrerRepli(false); hote.appendChild(formulaire); }
  function retirer() { if (formulaire && formulaire.parentNode) formulaire.parentNode.removeChild(formulaire); formulaire = null; montrerRepli(true); }

  // Déjà vu ouvert il y a moins de 24 h : formulaire affiché tout de suite, vérifié en arrière-plan.
  var memo = lsGet();
  if (memo && memo.ouvert && Date.now() - memo.t < 86400000) afficher();
  appel('contactEtat', {}).then(function (r) {
    lsSet({ ouvert: !!r.ouvert, t: Date.now() });
    if (r.ouvert) afficher(); else retirer();
  }, function () { /* serveur injoignable : si le formulaire est affiché, l'envoi dira quoi faire ; sinon le repli reste */ });
})();
