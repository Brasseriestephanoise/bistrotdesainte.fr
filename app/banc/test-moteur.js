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
const pub = (p) => ctx.api_({ a: 'contact', p: Object.assign({ tel: '06 11 22 33 44' }, p), e: 'test' });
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
ok(/téléphone/i.test(pub({ sujet: 'autre', nom: 'A', email: 'a@b.fr', tel: '', message: 'Bonjour', ms: 9000 }).m), 'v1.5 : téléphone obligatoire');
ok(/10 chiffres/.test(pub({ sujet: 'autre', nom: 'A', email: 'a@b.fr', tel: '06 12 34', message: 'Bonjour', ms: 9000 }).m), 'v1.5 : téléphone trop court refusé');
ok(!pub({ sujet: 'autre', nom: 'A', email: 'a@b.fr', tel: '06 12 abc 34 56 78', message: 'Bonjour', ms: 9000 }).ok, 'v1.5 : lettres refusées');
ok(ctx.telValide_('06.12.34.56.78') && ctx.telValide_('+33 6 12 34 56 78') && ctx.telValide_('0612345678') && !ctx.telValide_('+33 6'), 'v1.5 : formats français et international');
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
// ---------- Bloc 6 : menu du jour ----------
const today = ctx.aujourdhui_();
let rm = call('menuLire', { d: today }, J);
ok(rm.ok && !rm.r.menu && !rm.r.pre && rm.r.prix.complete === '20' && rm.r.max === 5, 'menu vide, prix par défaut');
ok(call('menuPublic', {}).r.m === null && /découvrir sur place/.test(call('menuPublic', {}).r.repli), 'site : repli sans menu');
ok(call('carteEnregistrer', { n: 'Salade du moment', d: 'lentilles, toast fourme', p: '13' }, J).c === 'SESSION', 'carte : patron seulement');
const c1 = call('carteEnregistrer', { n: 'Salade du moment', d: 'lentilles, toast fourme', p: '13' }, null, S2).r.i;
const c2 = call('carteEnregistrer', { n: 'Tartare de bœuf', d: 'frites et salade', p: '18,5' }, null, S2).r.i;
ok(call('carteListe', {}, null, S2).r.length === 2, 'carte : 2 plats');
// v2.4 : description du jour
sheets.Carte.rows[0].pop(); ctx.ENTETES_VUS_ = null;
ok(call('carteEnregistrer', { i: c1, n: 'Salade du moment', d: 'lentilles, toast fourme', p: '13', j: true }, null, S2).ok && sheets.Carte.rows[0][9] === 'jour', 'v2.4 : colonne « jour » ajoutée à un onglet Carte existant');
ok(call('carteListe', {}, null, S2).r.find(x => x.i === c1).j === true && call('carteListe', {}, null, S2).r.find(x => x.i === c2).j === false, 'v2.4 : case « Description du jour » enregistrée');
ok(call('reglage', { k: 'prix_formule_deux', v: '17,50 €' }, null, S2).r.v === '17.5' && !call('reglage', { k: 'prix_plat_du_jour', v: 'gratuit' }, null, S2).ok, 'prix contrôlés');
const menu = { cj: { [c1]: 'betterave, chèvre, noix', [c2]: 'interdit (pas de case)', XX: 'inconnu' }, e: [{ n: 'Velouté de courge', d: 'toast à la fourme', v: 1 }, { n: '=HYPERLINK("x")', d: '' }, { n: '' }], p: [{ n: 'Steak de céleri', d: 'purée', v: 1 }, { n: 'Saucisse', d: 'sarasson', v: 0 }],
  s: [1, 2, 3, 4, 5, 6, 7].map(i => ({ n: 'Dessert ' + i })), fr: ['Fourme de Montbrison', 'Saint-nectaire', '', 'Comté en trop'] };
rm = call('menuEnregistrer', { d: today, m: menu }, J);
ok(rm.ok && rm.r.statut === 'brouillon', 'brouillon enregistré');
ok(!sheets.Menus.rows.flat().some(c => String(c).startsWith('#FORMULE#')), 'menu : aucune formule écrite');
ok(call('menuPublic', {}).r.m === null, 'brouillon pas sur le site');
rm = call('menuLire', { d: today }, J).r;
ok(JSON.stringify(rm.menu.m.cj) === JSON.stringify({ [c1]: 'betterave, chèvre, noix' }) && rm.carte.find(x => x.i === c1).j === 1 && !rm.carte.find(x => x.i === c2).j, 'v2.4 : description du jour gardée seulement pour les plats cochés');
ok(call('jour', { d: today }, J).r.mj.cj[0].d === 'betterave, chèvre, noix', 'v2.4 : description du jour sur l\'écran du jour');
ok(rm.menu.m.e.length === 2 && rm.menu.m.s.length === 5 && rm.menu.m.p[0].v === 1 && rm.menu.statut === 'brouillon', 'menu nettoyé (vides retirés, 5 max)');
ok(rm.menu.m.e[0].v === 1 && JSON.stringify(rm.menu.m.fr) === '["Fourme de Montbrison","Saint-nectaire"]', 'v2.1 : végé sur une entrée, fromages du jour (3 max, vides de fin retirés)');
ok(rm.fro.nb === 3 && rm.fro.fa.n === 'Faisselle' && rm.fro.inc === 'Fromage ET dessert ? +3€ seulement', 'v2.1 : faisselle et ligne d\'incitation (montant du réglage)');
let jm = call('jour', { d: today }, J).r.mj;
ok(jm && jm.pub === 0 && jm.fr.length === 2 && jm.e[0].v === 1 && !jm.e[0].d, 'v2.1 : écran du jour = menu en bref (brouillon) avec fromages et végé');
const pdfMenu = Buffer.from('%PDF-1.4 menu').toString('base64');
ok(!call('menuPublier', { d: today, m: menu, pdf: pdfMenu }, J).ok, 'publier : confirmation obligatoire');
ok(!call('menuPublier', { d: today, m: menu, pdf: Buffer.from('pas un pdf').toString('base64'), confirme: true }, J).ok, 'publier : vrai PDF exigé');
const destAutre = ctx.reglages_().dest_autre;
call('reglage', { k: 'dest_autre', v: '' }, null, S2);
let rp = call('menuPublier', { d: today, m: menu, pdf: pdfMenu, confirme: true }, J);
ok(rp.ok && rp.r.mail === false && /dest_menu/.test(rp.r.avertissement), 'publié sur le site, PDF non envoyé sans aucune adresse');
call('reglage', { k: 'dest_autre', v: destAutre }, null, S2);
const nbm0 = stats.mails.length;
rp = call('menuPublier', { d: today, m: menu, pdf: pdfMenu, confirme: true }, J);
ok(rp.r.mail && stats.mails.length === nbm0 + 1 && new RegExp('^To: ' + destAutre.replace('.', '\\.'), 'm').test(stats.mails[nbm0]), 'dest_menu vide : PDF envoyé à dest_autre (boîte du bistrot)');
let pubM = call('menuPublic', {}).r;
ok(pubM.m && pubM.m.e[0].n === 'Velouté de courge' && pubM.carte.length === 2 && pubM.prix.deux === '17.5', 'site : menu du jour + carte + prix');
ok(call('reglage', { k: 'dest_menu', v: 'boite@exemple.fr' }, null, S2).ok, 'dest_menu réglé');
const nbm = stats.mails.length;
rp = call('menuPublier', { d: today, m: Object.assign({}, menu, { e: [{ n: 'Velouté de courge', d: 'toast à la fourme et noisettes' }] }), pdf: pdfMenu, confirme: true }, J);
const mm = stats.mails[stats.mails.length - 1];
const objet = Buffer.from(mm.match(/^Subject: =\?UTF-8\?B\?(.*)\?=/m)[1], 'base64').toString();
ok(rp.r.mail && rp.r.corrige && stats.mails.length === nbm + 1 && /\(corrigé\)$/.test(objet) && /^To: boite@exemple\.fr/m.test(mm) && /filename="menu-du-jour-/.test(mm), 'republication : PDF renvoyé avec « (corrigé) »');
ok(Buffer.from(mm.match(/^From: =\?UTF-8\?B\?([^?]+)\?=/m)[1], 'base64').toString() === 'Menu du jour – Bistrot de Sainté', 'nom d\'expéditeur du menu');
ok(call('menuPublic', {}).r.m.e[0].d === 'toast à la fourme et noisettes', 'site : menu corrigé');
ok(call('carteRupture', { i: c1, r: 1 }, J).ok && call('menuPublic', {}).r.carte.length === 1, 'rupture du jour : plat retiré du site');
ok(call('carteRupture', { i: c1, r: 0 }, J).ok && call('menuPublic', {}).r.carte.length === 2, 'rupture annulée');
ok(sheets.Plats.rows.length - 1 === 11 && sheets.Plats.rows.some(l => l[1] === 'f' && l[2] === 'Saint-nectaire') && sheets.Plats.rows.find(l => l[2] === 'Velouté de courge')[5] === '1', 'plats comptés une fois (pas à la correction)');
const demain = ctx.ajouterJours_(today, 1);
rm = call('menuLire', { d: demain }, J).r;
ok(!rm.menu && rm.pre && rm.pre.date === today && rm.pre.m.e[0].n === 'Velouté de courge' && rm.plats.length === 11 && rm.pre.m.fr.length === 2, 'lendemain : pré-rempli + suggestions');
ok(call('menuEnregistrer', { d: demain, m: rm.pre.m }, J).ok && call('menuPublier', { d: demain, m: rm.pre.m, pdf: pdfMenu, confirme: true }, J).ok, 'menu de demain publié d\'avance');
ok(call('menuPublic', {}).r.d === today && call('menuPublic', {}).r.m.e[0].d === 'toast à la fourme et noisettes', 'site : toujours le menu du jour, pas celui de demain');
G.regler(new Date(Date.now() + 3 * 86400000));
ok(call('menuPublic', {}).r.m === null, 'jamais un vieux menu : repli 3 jours plus tard');
G.regler(null);
ok(call('menuHistorique', {}, J).r.length === 2, 'historique');
ok(call('jour', { d: today }, J).r.mj.pub === 1, 'v2.1 : écran du jour suit la publication');
const mp = call('menuPublic', {}).r;
ok(/^\d{2}h\d{2}$/.test(mp.maj) && mp.maj === sheets.Menus.rows.find(l => l[0] === today)[7].slice(11, 16).replace(':', 'h'), 'v2.2 : « Mis à jour à HHhMM » = heure de la dernière publication');
ok(/Subject: =\?UTF-8\?B\?/.test(stats.mails[stats.mails.length - 1]) && /– [A-Z]\S+ \d+ [a-zéû]+ \d{4}/.test(Buffer.from(stats.mails[stats.mails.length - 1].match(/^Subject: =\?UTF-8\?B\?(.*)\?=/m)[1], 'base64').toString()), 'v2.2 : objet « Menu du jour – Mercredi 9 décembre 2026 »');
ok(call('reglage', { k: 'prix_fromage', v: '3,5' }, null, S2).ok && call('menuPublic', {}).r.fro.inc === 'Fromage ET dessert ? +3,5€ seulement', 'v2.1 : incitation suit le prix du fromage');
call('reglage', { k: 'prix_fromage', v: '3' }, null, S2);
ok(call('dicoAjouter', { mot: 'Papytaine' }, J).ok && call('menuLire', { d: today }, J).r.dico.indexOf('papytaine') >= 0 && !call('dicoAjouter', { mot: 'deux mots' }, J).ok, 'dictionnaire');
ok(sheets.Journal.rows.some(l => l[2] === 'menu_republie') && sheets.Journal.rows.some(l => l[2] === 'carte_rupture'), 'journal : qui et quand');

// v2.5 : boissons du midi (encadré du PDF)
ok(sheets.Boissons && sheets.Boissons.rows.length === 4, 'v2.5 : autoriser() crée l\'onglet Boissons pré-rempli');
delete sheets.Boissons; ctx.CacheService.getScriptCache().remove('boissons');   // classeur d'avant la v2.5
let bl = call('boissonsListe', {}, null, S2).r;
ok(sheets.Boissons && sheets.Boissons.rows.length === 4 && bl.length === 3 && bl[0].n === 'Vins à la verse' && bl[0].p === 'pichet 25 cl · 6,50€ / 50 cl · 12€' && bl[1].p === '5€' && !bl[2].p, 'v2.5 : onglet Boissons créé et pré-rempli (3 lignes, dans l\'ordre)');
ok(sheets.Journal.rows.some(l => l[2] === 'boissons_init'), 'v2.5 : pré-remplissage tracé au journal');
ok(!call('boissonsListe', {}, J).ok, 'v2.5 : onglet Boissons réservé aux patrons');
let rb = call('menuLire', { d: today }, J).r.bo;
ok(rb && rb.t === 'SUGGESTIONS BOISSONS DU BISTROT' && rb.nt === 'Retrouvez la carte des boissons sous votre menu.' && rb.l.length === 3 && rb.l[2].n === '14 bières pression brassées près d\'ici', 'v2.5 : encadré envoyé à l\'écran Menu (titre, note, 3 lignes)');
ok(call('boissonsEnregistrer', { i: bl[1].i, n: 'Badoit ou Montarcher 1 L', p: '5,50€', o: 2 }, null, S2).ok && call('menuLire', { d: today }, J).r.bo.l[1].p === '5,50€' && sheets.Journal.rows.some(l => l[2] === 'boissons_modif'), 'v2.5 : modification sans republier, tracée');
call('boissonsEnregistrer', { n: 'Café', p: '2€' }, null, S2); call('boissonsEnregistrer', { n: 'Thé', p: '3€' }, null, S2);
ok(!call('boissonsEnregistrer', { n: 'Sirop', p: '3€' }, null, S2).ok, 'v2.5 : 5 lignes au plus');
const idCafe = call('boissonsListe', {}, null, S2).r.find(x => x.n === 'Café').i;
ok(call('boissonsEnregistrer', { i: idCafe, n: 'Café', p: '2€', a: false }, null, S2).ok && call('menuLire', { d: today }, J).r.bo.l.length === 4 && call('boissonsListe', {}, null, S2).r.length === 5, 'v2.5 : « Retirer » sans effacer');
ok(call('reglage', { k: 'boissons_note', v: '' }, null, S2).ok && call('menuLire', { d: today }, J).r.bo.nt === '', 'v2.5 : note vide = pas de note');
ok(call('reglage', { k: 'boissons_actif', v: 'non' }, null, S2).ok && call('menuLire', { d: today }, J).r.bo === null, 'v2.5 : encadré désactivable');
call('reglage', { k: 'boissons_actif', v: 'oui' }, null, S2); call('reglage', { k: 'boissons_note', v: 'Retrouvez la carte des boissons sous votre menu.' }, null, S2);
ok(!call('menuPublic', {}).r.bo && !JSON.stringify(call('jour', { d: today }, J).r.mj || {}).includes('Badoit'), 'v2.5 : rien sur le site ni sur l\'écran du jour');
ok(call('menuPublier', { d: today, m: Object.assign({}, menu, { s: [{ n: 'Crème brûlée' }] }), pdf: pdfMenu, confirme: true, bx: true }, J).ok && / encadré boissons retiré faute de place \| anciennes pages \(avant v2\.6\.8\)$/.test(sheets.Journal.rows.filter(l => l[2] === 'menu_republie').pop()[4]), 'v2.5 : « encadré retiré faute de place » noté au journal');
const nbB = sheets.Boissons.rows.length; sheets.Boissons.rows.splice(1); ctx.CacheService.getScriptCache().remove('boissons');
ok(call('boissonsListe', {}, null, S2).r.length === 0 && sheets.Boissons.rows.length === 1 && nbB === 6, 'v2.5 : onglet existant jamais ré-écrit');

// v2.6.8 (4a) : publication identique = rien de nouveau ; « Renvoyer le PDF » ; vérification d'une publication sans réponse
const mJ = Object.assign({}, menu, { e: [{ n: 'Œuf mimosa', d: 'maison' }] });
const sujet = m => Buffer.from(m.match(/^Subject: =\?UTF-8\?B\?(.*)\?=/m)[1], 'base64').toString();
let nbx = stats.mails.length;
let rx = call('menuPublier', { d: today, m: mJ, pdf: pdfMenu, confirme: true, pid: 'P1abcdefgh', pv: 'v2.6.8' }, J);
const nbPub = Number(sheets.Menus.rows.find(l => l[0] === today)[9]);
ok(rx.ok && !rx.r.deja && rx.r.mail && stats.mails.length === nbx + 1 && / \| pages v2\.6\.8$/.test(sheets.Journal.rows.filter(l => l[2] === 'menu_republie').pop()[4]), 'v2.6.8 : publication normale (version des pages au journal)');
let pubx = call('menuLire', { d: today, pid: 'P1abcdefgh' }, J).r.pub;
ok(pubx && pubx.d === today && pubx.nb === nbPub && pubx.mail === 1 && pubx.deja === 0 && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(pubx.le), 'v2.6.8 : la tablette retrouve sa publication par son numéro (réponse perdue)');
ok(call('menuLire', { d: today, pid: 'Pinconnu99' }, J).r.pub === null && !('pub' in call('menuLire', { d: today, pid: '<script>' }, J).r) && !('pub' in call('menuLire', { d: today }, J).r), 'v2.6.8 : numéro inconnu → null ; numéro invalide ou absent → rien');
nbx = stats.mails.length;
rx = call('menuPublier', { d: today, m: mJ, pdf: pdfMenu, confirme: true, pid: 'P2abcdefgh', pv: 'v2.6.8' }, J);
ok(rx.ok && rx.r.deja === 1 && rx.r.mail === false && !rx.r.avertissement && stats.mails.length === nbx && Number(sheets.Menus.rows.find(l => l[0] === today)[9]) === nbPub && rx.r.nb === nbPub, 'v2.6.8 (4a) : même menu republié → ni nouvelle version ni PDF');
ok(/^identique à la publication de \d{2}h\d{2} : rien renvoyé \| pages v2\.6\.8$/.test(sheets.Journal.rows.filter(l => l[2] === 'menu_deja_publie').pop()[4]) && call('menuLire', { d: today, pid: 'P2abcdefgh' }, J).r.pub.deja === 1, 'v2.6.8 : « déjà publié » au journal et retrouvable par son numéro');
rx = call('menuPublier', { d: today, m: mJ, pdf: pdfMenu, confirme: true }, J);
ok(rx.r.deja === 1 && /^Ce menu était déjà publié à \d{2}h\d{2}, identique : rien n'a été renvoyé \(ni nouvelle version, ni PDF\)\. Cette tablette n'a pas envoyé l'image de la story : rechargez l'appli, puis republiez\.$/.test(rx.r.avertissement) && / \| anciennes pages \(avant v2\.6\.8\)$/.test(sheets.Journal.rows.filter(l => l[2] === 'menu_deja_publie').pop()[4]), 'v2.6.8 : anciennes pages → message « déjà publié à HHhMM » dans l\'avertissement');
call('menuEnregistrer', { d: today, m: Object.assign({}, mJ, { p: [{ n: 'Autre plat' }] }) }, J);
ok(call('menuLire', { d: today }, J).r.menu.statut === 'modifie', 'brouillon modifié après publication');
ok(/modifié depuis sa publication/.test(call('menuRenvoyerPdf', { d: today, pdf: pdfMenu, confirme: true }, J).m), 'v2.6.8 : « Renvoyer le PDF » refusé si le menu a été modifié (il faut republier)');
call('menuEnregistrer', { d: today, m: mJ }, J);
rx = call('menuPublier', { d: today, m: mJ, pdf: pdfMenu, confirme: true, pv: 'v2.6.8' }, J);
ok(rx.r.deja === 1 && call('menuLire', { d: today }, J).r.menu.statut === 'publie' && Number(sheets.Menus.rows.find(l => l[0] === today)[9]) === nbPub, 'v2.6.8 : brouillon revenu au menu publié + Publier → redevient « publié », sans nouvelle version');
ok(!call('menuRenvoyerPdf', { d: today, pdf: pdfMenu }, J).ok && !call('menuRenvoyerPdf', { d: today, pdf: Buffer.from('xx').toString('base64'), confirme: true }, J).ok, 'v2.6.8 : renvoi : confirmation et vrai PDF exigés');
ok(/pas encore publié/.test(call('menuRenvoyerPdf', { d: ctx.ajouterJours_(today, 5), pdf: pdfMenu, confirme: true }, J).m), 'v2.6.8 : renvoi d\'un menu jamais publié refusé');
nbx = stats.mails.length;
rx = call('menuRenvoyerPdf', { d: today, pdf: pdfMenu, confirme: true, pv: 'v2.6.8' }, J);
ok(rx.ok && rx.r.mail && stats.mails.length === nbx + 1 && /\(renvoi\)$/.test(sujet(stats.mails[nbx])) && /filename="menu-du-jour-/.test(stats.mails[nbx]) && Number(sheets.Menus.rows.find(l => l[0] === today)[9]) === nbPub, 'v2.6.8 : « Renvoyer le PDF » : PDF renvoyé avec « (renvoi) », rien d\'autre ne change');
ok(/^PDF renvoyé pour l'impression \(publication de \d{2}h\d{2}\) \| pages v2\.6\.8$/.test(sheets.Journal.rows.filter(l => l[2] === 'menu_pdf_renvoye').pop()[4]), 'v2.6.8 : renvoi noté au journal');
for (let k = 0; k < 4; k++) call('menuRenvoyerPdf', { d: today, pdf: pdfMenu, confirme: true }, J);
ok(/5 fois en une heure/.test(call('menuRenvoyerPdf', { d: today, pdf: pdfMenu, confirme: true }, J).m), 'v2.6.8 : renvoi limité à 5 par heure');
// Envoi du PDF en échec : « Republier » à l'identique (anciennes pages) renvoie le PDF, sans nouvelle version
const envoiGmail = ctx.Gmail.Users.Messages.send;
ctx.Gmail.Users.Messages.send = () => { throw new Error('Gmail indisponible'); };
const mK = Object.assign({}, menu, { e: [{ n: 'Poireaux vinaigrette' }] });
rx = call('menuPublier', { d: today, m: mK, pdf: pdfMenu, confirme: true, pid: 'P3abcdefgh' }, J);
ctx.Gmail.Users.Messages.send = envoiGmail;
ok(rx.ok && rx.r.mail === false && rx.r.mailErr === 1 && /Réessayez « Publier »/.test(rx.r.avertissement) && call('menuLire', { d: today, pid: 'P3abcdefgh' }, J).r.pub.mail === 0, 'v2.6.8 : PDF en échec : menu en ligne, avertissement, vérification « mail : 0 »');
nbx = stats.mails.length;
rx = call('menuPublier', { d: today, m: mK, pdf: pdfMenu, confirme: true }, J);
ok(rx.r.deja === 1 && rx.r.mail === true && stats.mails.length === nbx + 1 && /\(renvoi\)$/.test(sujet(stats.mails[nbx])) && sheets.Journal.rows.filter(l => l[2] === 'menu_pdf_renvoye').pop()[4].indexOf('avait échoué') > 0, 'v2.6.8 : envoi précédent en échec → la republication identique renvoie le PDF');
nbx = stats.mails.length;
ok(call('menuPublier', { d: today, m: mK, pdf: pdfMenu, confirme: true }, J).r.mail === false && stats.mails.length === nbx, 'v2.6.8 : … une seule fois');

console.log('MOTEUR : ' + nbOk + ' contrôles OK');
