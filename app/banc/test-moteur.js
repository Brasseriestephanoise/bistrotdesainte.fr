const assert = require('assert');
const { creer } = require('./gas');
const G = creer();
const { ctx, sheets, stats } = G;
let nbOk = 0;
function ok(cond, msg) { assert.ok(cond, msg); nbOk++; }
const call = (a, p, j, s, e = 'test') => { const r = ctx.api_({ a, p, j, s, e }); return r; };

ctx.autoriser();
ok(G.triggers.length === 1, 'déclencheur de nuit');
ok(sheets.Patrons.rows.length === 2 && sheets.Patrons.rows[1][0] === 'proprietaire@exemple.fr', 'premier patron = compte BBV');

// Environnement : une page PROD ne parle pas au moteur TEST
ok(call('ping', {}, null, null, 'prod').c === 'ENV', 'env refusé');
ok(call('ping', {}).ok, 'ping');
ok(!call('eval', {}).ok && !call('constructor', {}).ok && !call('hasOwnProperty', {}).ok, 'actions hors liste refusées');
ok(call('jour', {}).c === 'APPAREIL', 'jour sans appareil');
ok(call('appareils', {}).c === 'SESSION', 'patron sans session');

// Connexion patron par code mail
ok(call('demanderCode', { email: 'inconnu@x.fr' }).ok && stats.mails.length === 0, 'inconnu : même réponse, aucun mail');
ok(call('demanderCode', { email: 'proprietaire@exemple.fr', site: 'robot' }).ok === false, 'champ piège');
ok(call('demanderCode', { email: 'proprietaire@exemple.fr' }).ok && stats.mails.length === 1, 'code envoyé');
const corps = Buffer.from(stats.mails[0].split('\r\n\r\n')[1], 'base64').toString('utf8');
const code = corps.match(/(\d{6})/)[1];
ok(!/^From:/m.test(stats.mails[0]), 'alias non configuré : pas de From alias');
ok(call('connexion', { email: 'proprietaire@exemple.fr', code: '000000' }).m === 'Code incorrect.', 'mauvais code');
const cx = call('connexion', { email: 'proprietaire@exemple.fr', code });
ok(cx.ok && /^[a-f0-9]{64}$/.test(cx.r.s), 'session ouverte');
const S = cx.r.s;
ok(call('connexion', { email: 'proprietaire@exemple.fr', code }).ok === false, 'code à usage unique');

// Le patron autorise la tablette
const ap = call('autoriserAppareil', { nom: 'Tablette bar' }, null, S);
ok(ap.ok, 'appareil autorisé'); const J = ap.r.j;
ok(sheets.Appareils.rows[1][0] !== J && sheets.Appareils.rows[1][0].length === 64, 'seul le hash est stocké');

const auj = ctx.aujourdhui_();
let jour = ctx.ajouterJours_(auj, 1); while (ctx.jourSemaine_ ? false : false) {}
const id = () => 'R' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 10).toUpperCase();

// Création avec texte piège
const i1 = id();
let r = call('enregistrer', { i: i1, nouveau: true, d: jour, h: '12:30', n: '=HYPERLINK("x")<img>', t: '+33 6 12 34 56 78', c: 4, z: 'i', v: 'r', o: 't', al: 'arachides', no: '@note' }, J);
ok(r.ok && r.r.jours[jour].j.r.length === 1, 'création + jour renvoyé');
ok(!sheets.Reservations.rows.flat().some(c => String(c).startsWith('#FORMULE#')), 'aucune formule écrite');
ok(r.r.jours[jour].j.r[0].n.indexOf('<') < 0, 'chevrons retirés');
// Renvoi automatique de la même création : pas de doublon
r = call('enregistrer', { i: i1, nouveau: true, d: jour, h: '12:30', n: 'X', t: '0612345678', c: 4, z: 'i', v: 'r', o: 't' }, J);
ok(r.ok && r.r.dejaRecu && sheets.Reservations.rows.length === 2, 'renvoi sans doublon');

// Règles
ok(/15h et 17h/.test(call('enregistrer', { i: id(), nouveau: true, d: jour, h: '15:30', n: 'A', c: 2, z: 'i', o: 'c' }, J).m), '15h-17h');
ok(!call('enregistrer', { i: id(), nouveau: true, d: jour, h: '19:00', n: 'A', t: '0611', c: 2, z: 'i', o: 't' }, J).ok, 'tel invalide');
ok(!call('enregistrer', { i: id(), nouveau: true, d: jour, h: '19:00', n: 'A', t: '0611223344', c: 2, z: 'i', o: 't' }, J).ok, 'soir sans venue');
ok(!call('enregistrer', { i: id(), nouveau: true, d: jour, h: '12:00', n: 'A', c: 2, z: 'i', o: 's' }, J).ok, 'canal site interdit à l\'équipe');
ok(!call('enregistrer', { i: 'pasbon', nouveau: true, d: jour, h: '12:00', n: 'A', c: 2, z: 'i', o: 'c' }, J).ok, 'id invalide');
const i2 = id();
ok(call('enregistrer', { i: i2, nouveau: true, d: jour, h: '20:00', n: 'Martin', t: '06 22 33 44 55', c: 6, z: 'i', v: 'm', o: 't' }, J).ok, 'soir manger');

// Jour : version et réponse minuscule si rien n'a changé
let j1 = call('jour', { d: jour }, J).r;
ok(j1.j.st.m.att === 4 && j1.j.st.s.att === 6 && j1.g.ci === 80, 'stats précalculées');
const lect0 = stats.lectures;
let j2 = call('jour', { d: jour, v: j1.v, rv: j1.rv }, J).r;
ok(j2.m === 0 && !j2.j, 'inchangé : pas de données');
ok(stats.lectures === lect0, 'inchangé : aucune lecture du classeur');
ok(JSON.stringify(j1).length < 100000, 'charge < 100 Ko');

// Statuts
ok(call('statut', { i: i1, s: 'a' }, J).ok, 'arrivé');
r = call('statut', { i: i1, s: 'p' }, J);
ok(r.r.jours[jour].j.st.m.arr === 4 && r.r.jours[jour].j.st.m.int === 0, 'parti libère');
ok(!call('statut', { i: i1, s: 'z' }, J).ok, 'statut inconnu');
ok(call('jour', { d: jour, v: j1.v, rv: j1.rv }, J).r.j, 'version changée → données');

// Modification avec changement de date : les deux jours sont recalculés
const jour2 = ctx.ajouterJours_(jour, 1);
r = call('enregistrer', { i: i2, d: jour2, h: '20:00', n: 'Martin', t: '06 22 33 44 55', c: 8, z: 'i', v: 'd', o: 't' }, J);
ok(r.ok && r.r.jours[jour].j.r.length === 1 && r.r.jours[jour2].j.r[0].c === 8, 'déplacement de date');

// Recherche
ok(call('rechercher', { q: 'mart' }, J).r.length === 1, 'recherche nom');
ok(call('rechercher', { q: '4455' }, J).r.length === 1, 'recherche tel');

// Patron : réglage un par un, contrôlé
ok(!call('reglage', { k: 'midi_fin', v: '25:00' }, null, S).ok, 'réglage invalide refusé');
ok(call('reglage', { k: 'midi_fin', v: '14h00' }, null, S).r.v === '14:00', 'réglage normalisé');
ok(!call('reglage', { k: 'inconnu', v: '1' }, null, S).ok, 'clé inconnue');
ok(call('jour', { d: jour, v: 999, rv: 'x' }, J).r.g.mf === '14:00', 'écran reçoit le réglage');
ok(call('reglage', { k: 'midi_fin', v: '14:00' }, J).c === 'SESSION', 'équipe ne règle pas');

// Patrons
ok(call('ajouterPatron', { email: 'benjamin.perso@exemple.fr', nom: 'Benjamin' }, null, S).ok, 'ajout patron');
ok(!call('retirerPatron', { email: 'proprietaire@exemple.fr' }, null, S).ok, 'pas se retirer soi-même');

// Sauvegarde / restauration
const sv = call('sauvegarderMaintenant', {}, null, S);
ok(sv.ok, 'sauvegarde');
const liste = call('sauvegardes', {}, null, S).r;
ok(liste.length === 1, 'liste sauvegardes');
call('statut', { i: i1, s: 'n' }, J);
ok(!call('restaurer', { id: liste[0].id }, null, S).ok, 'restauration sans confirmation refusée');
r = call('restaurer', { id: liste[0].id, confirme: 'RESTAURER' }, null, S);
ok(r.ok && call('sauvegardes', {}, null, S).r.length === 2, 'restauré + filet');
ok(call('jour', { d: jour }, J).r.j.r[0].s === 'p', 'état restauré');
ok(!call('restaurer', { id: 'Fautre', confirme: 'RESTAURER' }, null, S).ok, 'fichier étranger refusé');

// Effacement RGPD annulable puis exécuté
ok(call('personne', { q: '06 22 33 44 55' }, null, S).r.resas.length === 1, 'données d\'une personne');
r = call('effacer', { q: '0622334455' }, null, S);
ok(r.ok && r.r.nb === 1, 'effacement programmé');
const eid = r.r.id;
ok(call('effacements', {}, null, S).r.length === 1, 'listé');
ok(call('annulerEffacement', { id: eid }, null, S).ok && call('effacements', {}, null, S).r.length === 0, 'annulé');
r = call('effacer', { q: '0622334455' }, null, S);
G.regler(new Date(Date.now() + 8 * 86400000));
ctx.nuit();
G.regler(null);
const ligne = sheets.Reservations.rows.find(l => l[0] === i2);
ok(ligne[4] === 'Anonyme' && ligne[5] === '' && ligne[25] !== '', 'anonymisé après 7 jours');
ok(sheets.Reservations.rows.find(l => l[0] === i1)[11] === '', 'allergie effacée après le service');
ok(sheets.Journal.rows.some(l => l[2] === 'tache_nuit' && l[4] === 'ok'), 'nuit ok sans alerte');

// Appareils : retrait
const ap2 = call('autoriserAppareil', { nom: 'Tel Ousmane' }, null, S).r.j;
ok(call('jour', {}, ap2).ok, '2e appareil');
const idA = call('appareils', {}, null, S).r.find(a => a.nom === 'Tel Ousmane').id;
ok(call('retirerAppareil', { id: idA }, null, S).ok && call('jour', {}, ap2).c === 'APPAREIL', 'retiré');

// Limite publique
ctx.CacheService.getScriptCache().put('pub:' + ctx.Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyyMMddHH'), '60');
const avant = stats.mails.length;
ok(!call('demanderCode', { email: 'x@y.fr' }).ok && stats.mails.length === avant + 1, 'abus : refus + une alerte');
ok(!call('demanderCode', { email: 'x@y.fr' }).ok && stats.mails.length === avant + 1, 'pas de 2e alerte');

// Erreur de saisie ≠ panne : aucune alerte
const m0 = stats.mails.length;
call('enregistrer', { i: id(), nouveau: true, d: 'pas-une-date', h: '12:00', n: 'A', c: 2, z: 'i', o: 'c' }, J);
ok(stats.mails.length === m0, 'erreur de saisie sans alerte');

// Déconnexion
ok(call('deconnexion', {}, null, S).ok && call('appareils', {}, null, S).c === 'SESSION', 'déconnexion');

// Garde-fou : aucune écriture groupée des propriétés dans le code
const src = require('fs').readFileSync(__dirname + '/../moteur/Code.gs', 'utf8');
ok(!/\.setProperties\s*\(|deleteAllProperties\s*\(/.test(src), 'propriétés écrites une par une');
ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write/.test(require('fs').readFileSync(__dirname + '/../src/app.js', 'utf8')), 'pas d\'innerHTML');


// ---------- Bloc 5 : formulaire de contact ----------
G.regler(null);
const pub = (p) => ctx.api_({ a: 'contact', p, e: 'test' });
ok(call('contactEtat', {}).r.ouvert === false, 'contact fermé par défaut');
ok(/pas disponible/.test(pub({ sujet: 'autre', nom: 'A', email: 'a@b.fr', message: 'Bonjour', ms: 9000 }).m), 'envoi refusé tant que fermé');
ctx.CacheService.getScriptCache().remove('pub:' + ctx.Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyyMMddHH'));
const S2 = (() => { call('demanderCode', { email: 'proprietaire@exemple.fr' }); const brut = stats.mails[stats.mails.length - 1]; const c = Buffer.from(brut.split('\r\n\r\n')[1], 'base64').toString().match(/(\d{6})/)[1]; return call('connexion', { email: 'proprietaire@exemple.fr', code: c }).r.s; })();
[['dest_autre', 'contact@exemple.fr'], ['dest_recrutement', 'emploi@exemple.fr'], ['contact_ouvert', 'oui']]
  .forEach(([k, v]) => ok(call('reglage', { k, v }, null, S2).ok, 'réglage ' + k));
ok(call('contactEtat', {}).r.ouvert === true, 'contact ouvert sans alias (v1.3)');
ctx.CacheService.getScriptCache().remove('pub:' + ctx.Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyyMMddHH'));
const nb0 = stats.mails.length;
ok(!pub({ sujet: 'autre', nom: 'Robot', email: 'r@b.fr', message: 'Bonjour', ms: 500 }).ok, 'rempli trop vite = robot');
ok(!pub({ sujet: 'autre', nom: 'Robot', email: 'r@b.fr', message: 'Bonjour', ms: 9000, site: 'x' }).ok, 'champ piège');
ok(!pub({ sujet: 'inconnu', nom: 'A', email: 'a@b.fr', message: 'Bonjour', ms: 9000 }).ok, 'sujet inconnu');
ok(!pub({ sujet: 'autre', nom: 'A', email: 'pasunmail', message: 'Bonjour', ms: 9000 }).ok, 'email invalide');
let rc = pub({ sujet: 'groupe', nom: 'Léa <b>Martin</b>', email: 'Lea@Exemple.fr', tel: '06 11 22 33 44', message: 'Bonjour,\n\nNous serons 14 samedi.\n=HYPERLINK', ms: 9000 });
ok(rc.ok && stats.mails.length === nb0 + 1, 'message envoyé');
const m1 = stats.mails[stats.mails.length - 1];
ok(/^To: contact@exemple\.fr/m.test(m1) && /^Reply-To: lea@exemple\.fr/m.test(m1) && /^From: =\?UTF-8\?B\?[^?]+\?= <proprietaire@exemple\.fr>/m.test(m1), 'groupe sans adresse dédiée → contact, répondre au visiteur, envoyé du compte (sans alias)');
ok(Buffer.from(m1.match(/^From: =\?UTF-8\?B\?([^?]+)\?=/m)[1], 'base64').toString() === 'Formulaire du site – Bistrot de Sainté', 'nom affiché « Formulaire du site – Bistrot de Sainté » (v1.4)');
ok(Buffer.from(m1.match(/^Subject: =\?UTF-8\?B\?(.*)\?=/m)[1], 'base64').toString().startsWith('Réservation de groupe – '), 'objet qui commence par le sujet');
const corpsM = Buffer.from(m1.split('\r\n\r\n')[1], 'base64').toString();
ok(corpsM.includes('Nous serons 14 samedi.') && !corpsM.includes('<b>'), 'retours à la ligne gardés, chevrons retirés');
ok(pub({ sujet: 'groupe', nom: 'Léa Martin', email: 'lea@exemple.fr', message: 'Bonjour,\n\nNous serons 14 samedi.\n=HYPERLINK', ms: 9000 }).r.deja && stats.mails.length === nb0 + 1, 'double clic : pas de 2e mail');
const ligneMsg = sheets.Messages.rows[sheets.Messages.rows.length - 1];
ok(ligneMsg.join('|').indexOf('samedi') < 0 && !ligneMsg.some(c => String(c).startsWith('#FORMULE#')), 'texte du message non conservé');
const pdf = Buffer.from('%PDF-1.4 essai').toString('base64');
rc = pub({ sujet: 'recrutement', nom: 'Paul', email: 'paul@exemple.fr', message: 'Candidature serveur', ms: 9000, pj: { nom: 'cv.pdf', b64: pdf } });
const m2 = stats.mails[stats.mails.length - 1];
ok(rc.ok && /^To: emploi@exemple\.fr/m.test(m2) && /multipart\/mixed/.test(m2) && /filename="cv\.pdf"/.test(m2), 'candidature avec PDF vers l\'adresse dédiée');
ok(!pub({ sujet: 'recrutement', nom: 'Paul', email: 'paul2@exemple.fr', message: 'Candidature', ms: 9000, pj: { nom: 'cv.pdf', b64: Buffer.from('MZ exe').toString('base64') } }).ok, 'faux PDF refusé');
const r4 = [1, 2, 3, 4].map(i => pub({ sujet: 'autre', nom: 'X', email: 'x1@exemple.fr', message: 'Message numéro ' + i, ms: 9000 }));
ok(r4[0].ok && r4[1].ok && r4[2].ok && !r4[3].ok, '3 messages / heure / adresse');
ok(!/@bistrotdesainte/.test(require('fs').readFileSync(__dirname + '/../src/contact.js', 'utf8')) && !/@bistrotdesainte/.test(src), 'aucune adresse du bistrot dans les fichiers publics');
G.regler(new Date(Date.now() + 31 * 86400000)); const avantN = sheets.Messages.rows.length; ctx.nuit(); G.regler(null);
ok(avantN > 1 && sheets.Messages.rows.length === 1, 'traces effacées après 30 jours');

ok(call('reglage', { k: 'repondre_a_clients', v: 'boite@exemple.fr' }, null, S2).ok && call('reglage', { k: 'alias_ok', v: 'oui' }, null, S2).ok && call('reglage', { k: 'expediteur', v: 'resa@exemple.fr' }, null, S2).ok, 'réglages mails clients');
ctx.envoyerMail_('client@exemple.fr', 'Confirmation', 'Bonjour', true);
const m3 = stats.mails[stats.mails.length - 1];
ok(/^From: .*<resa@exemple\.fr>/m.test(m3) && /^Reply-To: boite@exemple\.fr/m.test(m3), 'mail client : depuis l\'alias, répondre à la boîte du bistrot');
console.log('MOTEUR : ' + nbOk + ' contrôles OK');
