/**
 * Module de réservation – Le Bistrot de Sainté · MOTEUR (API de données)
 * Version v2.0 – v1.4 + Menu du jour (bloc 6) : saisie sur la tablette, la carte à l'année, publication sur le site et PDF par mail.
 * Aucune adresse e-mail du bistrot dans ce fichier public : l'adresse d'envoi est un réglage (onglet Reglages).
 *
 * Script lié à son classeur (TEST ou PROD), créé et publié par le « Déployeur Réservations Bistrot ».
 * Les pages sont servies par GitHub Pages ; ce script ne fait que lire et écrire les données (doPost JSON).
 *
 * Règles de construction (voir fiche technique) :
 * - Fonctions publiques : doGet, doPost, autoriser, nuit. Tout le reste finit par « _ ».
 * - Propriétés du script écrites une par une (propSet_), jamais toutes d'un coup, jamais effacées en bloc.
 * - Aucun secret ni donnée client dans le code. Réglages modifiables dans l'onglet Reglages / l'écran Réglages.
 * - Chaque action est vérifiée côté serveur : public, équipe (appareil autorisé ou patron), patron (session).
 */

const VERSION = 'v2.5';
const TZ = 'Europe/Paris';

const T = {
  RESA: 'Reservations', JOURS: 'Jours', APPAREILS: 'Appareils', ADMINS: 'Patrons', SESSIONS: 'Sessions',
  REGLAGES: 'Reglages', JOURNAL: 'Journal', EFFACEMENTS: 'Effacements', MESSAGES: 'Messages',
  MENUS: 'Menus', PLATS: 'Plats', DICO: 'Dico', CARTE: 'Carte', BOISSONS: 'Boissons'
};
const COLS = {
  Reservations: ['id', 'date', 'service', 'heure', 'nom', 'telephone', 'tel_chiffres', 'email', 'couverts', 'zone', 'venue',
    'allergie', 'note', 'statut', 'source', 'tables', 'cree_le', 'cree_par', 'maj_le', 'maj_par', 'arrive_le', 'parti_le',
    'jeton_annulation', 'refus_actus', 'effacement_prevu', 'anonymise_le'],
  Jours: ['date', 'version', 'donnees'],
  Appareils: ['jeton_hash', 'nom', 'cree_le', 'cree_par', 'actif', 'retire_le'],
  Patrons: ['email', 'nom', 'actif', 'ajoute_le', 'ajoute_par'],
  Sessions: ['jeton_hash', 'email', 'expire', 'cree_le'],
  Reglages: ['cle', 'valeur', 'description'],
  Journal: ['horodatage', 'qui', 'action', 'id', 'detail'],
  Effacements: ['id', 'cible', 'ids_resa', 'demande_le', 'execution_prevue', 'demande_par', 'statut', 'fait_le'],
  Messages: ['recu_le', 'sujet', 'nom', 'email', 'telephone', 'longueur', 'piece_jointe', 'empreinte', 'statut'],
  Menus: ['date', 'statut', 'version', 'brouillon', 'publie', 'maj_le', 'maj_par', 'publie_le', 'publie_par', 'nb_publications'],
  Plats: ['cle', 'rubrique', 'nom', 'description', 'veggie', 'nb', 'dernier'],
  Dico: ['mot', 'ajoute_le', 'ajoute_par'],
  Carte: ['id', 'ordre', 'nom', 'description', 'prix', 'actif', 'rupture', 'maj_le', 'maj_par', 'jour'],
  Boissons: ['id', 'ordre', 'nom', 'detail', 'prix', 'actif', 'maj_le', 'maj_par']
};

/** Réglages : clé → [valeur par défaut, type, description]. Rien d'écrit en dur qui expire : tout est ici, modifiable. */
const REGLAGES = {
  capacite_interieur: ['80', 'entier', 'Couverts salle + étage'],
  capacite_terrasse: ['80', 'entier', 'Couverts terrasse en saison'],
  terrasse_ouverte: ['non', 'ouinon', 'Terrasse ouverte à la réservation'],
  jours_ouverts: ['1,2,3,4,5,6', 'jours', 'Jours ouverts (1 = lundi … 7 = dimanche)'],
  fermetures: ['', 'dates', 'Jours fermés exceptionnels et fériés (AAAA-MM-JJ, séparés par des virgules)'],
  midi_debut: ['12:00', 'heure', 'Première arrivée du midi'],
  midi_fin: ['13:45', 'heure', 'Dernière arrivée du midi'],
  soir_debut: ['17:00', 'heure', 'Première arrivée du soir'],
  soir_fin_manger: ['21:30', 'heure', 'Dernière arrivée du soir pour manger / les deux'],
  soir_fin_boire: ['23:00', 'heure', 'Dernière arrivée du soir pour boire un verre'],
  groupe_max_en_ligne: ['10', 'entier', 'Taille max d\'un groupe en ligne (lot 2)'],
  duree_midi_min: ['75', 'entier', 'Durée estimée d\'une réservation le midi (minutes)'],
  duree_soir_min: ['120', 'entier', 'Durée estimée d\'une réservation le soir (minutes)'],
  delai_absent_min: ['20', 'entier', 'Minutes de retard avant de signaler une réservation « en retard »'],
  conservation_resa_ans: ['3', 'entier', 'Anonymisation des réservations après N ans'],
  conservation_journal_mois: ['12', 'entier', 'Durée de conservation du journal des actions (mois) – à confirmer'],
  conservation_sauvegardes_jours: ['30', 'entier', 'Nombre de jours de sauvegardes gardées'],
  session_patron_heures: ['12', 'entier', 'Durée d\'une connexion patron (heures)'],
  limite_publique_heure: ['60', 'entier', 'Demandes publiques max par heure (au-delà : refus + alerte)'],
  alerte_mail: ['', 'email', 'Adresse qui reçoit les alertes de panne (vide = propriétaire du compte)'],
  alias_ok: ['non', 'ouinon', 'L\'alias « réservations » du bistrot est configuré dans Gmail (« oui » obligatoire avant tout mail client)'],
  expediteur: ['', 'email', 'Adresse d\'envoi des mails : l\'alias « réservations » du bistrot configuré dans Gmail'],
  nom_expediteur: ['Le Bistrot de Sainté', 'texte', 'Nom affiché des mails'],
  repondre_a_clients: ['', 'email', 'Adresse « répondre à » des mails envoyés aux clients (la boîte du bistrot)'],
  nom_formulaire: ['Formulaire du site – Bistrot de Sainté', 'texte', 'Nom affiché des mails envoyés par le formulaire de contact'],
  // Formulaire de contact du site (bloc 5). Les adresses restent ici, côté serveur, jamais dans les pages.
  contact_ouvert: ['non', 'ouinon', 'Formulaire de contact du site actif (« oui » une fois l\'adresse contact ci-dessous remplie)'],
  dest_autre: ['', 'email', 'Contact : adresse « contact » du bistrot (autre demande, et repli de tous les sujets)'],
  dest_groupe: ['', 'email', 'Contact : adresse pour « Réservation de groupe » (vide = adresse contact)'],
  dest_privatisation: ['', 'email', 'Contact : adresse pour « Privatisation » (vide = adresse contact)'],
  dest_evenements: ['', 'email', 'Contact : adresse pour « Expo ou concert » (vide = adresse contact)'],
  dest_recrutement: ['', 'email', 'Contact : adresse pour « Candidature » (vide = adresse contact)'],
  dest_presse: ['', 'email', 'Contact : adresse pour « Presse / partenariat » (vide = adresse contact)'],
  contact_max_heure: ['20', 'entier', 'Contact : messages max par heure (au-delà : refus + alerte)'],
  contact_conservation_jours: ['30', 'entier', 'Contact : jours de conservation de la trace des messages (le texte n\'est jamais gardé)'],
  // Menu du jour (bloc 6)
  prix_formule_complete: ['20', 'prix', 'Menu : entrée + plat + dessert (€)'],
  prix_formule_deux: ['17', 'prix', 'Menu : entrée + plat ou plat + dessert (€)'],
  prix_plat_du_jour: ['14', 'prix', 'Menu : plat du jour (€)'],
  prix_fromage: ['3', 'prix', 'Menu : supplément fromage (€)'],
  menu_nb_fromages: ['3', 'entier', 'Menu : nombre de fromages du jour (« Sélection de N fromages du jour » ; 0 = pas de ligne fromages)'],
  faisselle_nom: ['Faisselle', 'texte', 'Menu : choix fixe proposé après les fromages (vide = pas de faisselle)'],
  faisselle_desc: ['nature, crème ou coulis de fruits', 'texte', 'Menu : description de la faisselle'],
  menu_incitation: ['Fromage ET dessert ? +{prix}€ seulement', 'texte', 'Menu : ligne sous les desserts ({prix} = supplément fromage ; vide = pas de ligne)'],
  menu_jours: ['1,2,3,4,5,6', 'jours', 'Menu : jours de menu du midi (1 = lundi … 7 = dimanche)'],
  menu_max_choix: ['5', 'entier', 'Menu : nombre maximum de choix par rubrique'],
  menu_texte_repli: ['Menu du jour à découvrir sur place, du lundi au samedi midi', 'texte', 'Menu : texte affiché sur le site quand aucun menu n\'est publié pour le jour même'],
  dest_menu: ['', 'email', 'Menu : adresse qui reçoit le PDF à imprimer (vide = même adresse que « dest_autre », la boîte du bistrot)'],
  nom_menu: ['Menu du jour – Bistrot de Sainté', 'texte', 'Menu : nom affiché des mails du menu'],
  boissons_actif: ['oui', 'ouinon', 'Menu : encadré « Suggestions boissons » sur le PDF du menu (lignes dans l\'onglet patron « Boissons du midi »)'],
  boissons_titre: ['SUGGESTIONS BOISSONS DU BISTROT', 'texte', 'Menu : titre de l\'encadré boissons'],
  boissons_note: ['Retrouvez la carte des boissons sous votre menu.', 'texte', 'Menu : note en bas de l\'encadré boissons (vide = pas de note)']
};

const RUBRIQUES = { e: 'entrée', p: 'plat', s: 'dessert' };

const SUJETS = {
  groupe: 'Réservation de groupe', privatisation: 'Privatisation', evenements: 'Proposer une expo ou un concert',
  recrutement: 'Candidature', presse: 'Presse / partenariat', autre: 'Autre demande'
};

const STATUTS = { c: 'confirmee', a: 'arrivee', p: 'partie', x: 'absent', n: 'annulee' };
const CODE_STATUT = { confirmee: 'c', arrivee: 'a', partie: 'p', absent: 'x', annulee: 'n' };
const ZONES = { i: 'interieur', t: 'terrasse', x: 'indifferent' };
const CODE_ZONE = { interieur: 'i', terrasse: 't', indifferent: 'x' };
const VENUES = { r: 'repas', b: 'boire', m: 'manger', d: 'les_deux' };
const CODE_VENUE = { repas: 'r', boire: 'b', manger: 'm', les_deux: 'd' };
const SOURCES = { t: 'telephone', c: 'comptoir', s: 'site', g: 'google' };
const CODE_SOURCE = { telephone: 't', comptoir: 'c', site: 's', google: 'g' };

/* =============================== Entrées publiques =============================== */

function doGet() {
  return json_({ ok: true, r: { service: 'Réservations Bistrot de Sainté', version: VERSION, env: prop_('ENV') || '?' } });
}

function doPost(e) {
  const t0 = Date.now();
  let req;
  try { req = JSON.parse(e && e.postData ? e.postData.contents : '{}'); } catch (err) { return json_({ ok: false, m: 'Requête illisible.' }); }
  const res = api_(req || {});
  res.ms = Date.now() - t0;
  return json_(res);
}

/** À lancer une fois dans l'éditeur (bouton Exécuter) : accorde les autorisations, crée les onglets et le déclencheur de nuit. */
function autoriser() {
  installer_();
  console.log('OK : onglets, réglages et tâche de nuit en place (' + VERSION + ', ' + (prop_('ENV') || 'env ?') + ').');
}

/** Tâche de nuit (déclencheur 3h) : sauvegarde, purge RGPD, effacements dus, recalcul des jours, nettoyage. */
function nuit() {
  const etapes = [
    ['sauvegarde', function () { sauvegarder_('nuit'); }],
    ['effacements', executerEffacements_],
    ['purge RGPD', purgeRgpd_],
    ['recalcul des jours', recalculerTousLesJours_],
    ['nettoyage', nettoyer_],
    ['messages du site', purgerMessages_]
  ];
  const echecs = [];
  etapes.forEach(function (et) {
    try { et[1](); } catch (err) { echecs.push(et[0] + ' : ' + (err && err.message ? err.message : err)); console.error(err); }
  });
  journal_('nuit', 'tache_nuit', '', echecs.length ? 'ÉCHEC ' + echecs.join(' | ') : 'ok');
  if (echecs.length) {
    alerte_('panne_nuit', 'Réservations du bistrot : la tâche de nuit a rencontré un problème',
      'Bonjour,\n\nLa tâche automatique de cette nuit (sauvegarde, protection des données) ne s\'est pas terminée correctement :\n\n- ' +
      echecs.join('\n- ') + '\n\nLes réservations continuent de fonctionner. Demandez à Claude (conversation Moteur) de regarder.\n\nLe module de réservation (' + (prop_('ENV') || '') + ')');
  }
}

/* =============================== Routeur =============================== */

function ACTIONS_() {
  return {
    ping: ['public', actPing_],
    demanderCode: ['public', actDemanderCode_],
    connexion: ['public', actConnexion_],
    contactEtat: ['public', actContactEtat_],
    contact: ['public', actContact_],
    menuPublic: ['public', actMenuPublic_],
    menuLire: ['equipe', actMenuLire_],
    menuEnregistrer: ['equipe', actMenuEnregistrer_],
    menuPublier: ['equipe', actMenuPublier_],
    menuHistorique: ['equipe', actMenuHistorique_],
    carteRupture: ['equipe', actCarteRupture_],
    dicoAjouter: ['equipe', actDicoAjouter_],
    carteListe: ['patron', actCarteListe_],
    carteEnregistrer: ['patron', actCarteEnregistrer_],
    boissonsListe: ['patron', actBoissonsListe_],
    boissonsEnregistrer: ['patron', actBoissonsEnregistrer_],
    jour: ['equipe', actJour_],
    fiche: ['equipe', actFiche_],
    enregistrer: ['equipe', actEnregistrer_],
    statut: ['equipe', actStatut_],
    rechercher: ['equipe', actRechercher_],
    deconnexion: ['patron', actDeconnexion_],
    autoriserAppareil: ['patron', actAutoriserAppareil_],
    appareils: ['patron', actAppareils_],
    retirerAppareil: ['patron', actRetirerAppareil_],
    patrons: ['patron', actPatrons_],
    ajouterPatron: ['patron', actAjouterPatron_],
    retirerPatron: ['patron', actRetirerPatron_],
    reglages: ['patron', actReglages_],
    reglage: ['patron', actReglage_],
    sauvegardes: ['patron', actSauvegardes_],
    sauvegarderMaintenant: ['patron', actSauvegarderMaintenant_],
    restaurer: ['patron', actRestaurer_],
    personne: ['patron', actPersonne_],
    effacer: ['patron', actEffacer_],
    annulerEffacement: ['patron', actAnnulerEffacement_],
    effacements: ['patron', actEffacements_]
  };
}

/**
 * req = { a: action, p: paramètres, j: jeton appareil, s: jeton session patron, e: environnement attendu ('test'|'prod') }
 * Réponse : { ok, r } ou { ok:false, m: message, c: code }.
 */
function api_(req) {
  try {
    const A = ACTIONS_();
    if (typeof req.a !== 'string' || !Object.prototype.hasOwnProperty.call(A, req.a)) throw err_('Action inconnue.');
    const env = prop_('ENV') || '';
    if (req.e !== env) return { ok: false, c: 'ENV', m: 'Cette page ne correspond pas à ce moteur (' + env + ').' };
    const role = A[req.a][0];
    const ctx = { appareil: verifierAppareil_(req.j), patron: verifierSession_(req.s) };
    ctx.qui = ctx.patron ? ctx.patron.email : (ctx.appareil ? ctx.appareil.nom : 'public');
    if (role === 'equipe' && !ctx.appareil && !ctx.patron) {
      return { ok: false, c: req.s ? 'SESSION' : 'APPAREIL', m: 'Cet appareil n\'est pas (ou plus) autorisé.' };
    }
    if (role === 'patron' && !ctx.patron) return { ok: false, c: 'SESSION', m: 'Connexion patron nécessaire.' };
    const p = (req.p && typeof req.p === 'object') ? req.p : {};
    return { ok: true, r: A[req.a][1](p, ctx) };
  } catch (e) {
    if (e && e.utilisateur) return { ok: false, m: e.message, c: e.code || '' };
    console.error(e && e.stack ? e.stack : e);
    alerte_('erreur_technique', 'Réservations du bistrot : erreur technique',
      'Bonjour,\n\nUne erreur technique est survenue sur le module de réservation (' + (prop_('ENV') || '') + ') pendant l\'action « ' +
      String(req && req.a) + ' » :\n\n' + String(e && e.message ? e.message : e) +
      '\n\nSi l\'équipe signale un souci, demandez à Claude (conversation Moteur) de regarder.\n\nLe module de réservation');
    return { ok: false, m: 'Erreur technique. Réessayez ; si ça continue, prévenez un patron.' };
  }
}

/* =============================== Actions : public =============================== */

function actPing_() { return { t: Utilities.formatDate(new Date(), TZ, 'HH:mm'), v: VERSION }; }

/** Connexion patron, étape 1 : un code à 6 chiffres est envoyé par mail si l'adresse est un patron actif. */
function actDemanderCode_(p) {
  limitePublique_('code', p);
  const email = String(p.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw err_('Adresse e-mail invalide.');
  limiteCle_('code:' + email, 3, 900, 'Trop de demandes pour cette adresse. Réessayez dans 15 minutes.');
  const patron = patronActif_(email);
  if (patron) {
    const code = ('00000' + Math.floor(Math.random() * 1e6)).slice(-6);
    const sel = Utilities.getUuid();
    CacheService.getScriptCache().put('otp:' + email, JSON.stringify({ h: hash_(sel + code), s: sel, n: 0 }), 600);
    envoyerMail_(email, 'Votre code de connexion : ' + code,
      'Bonjour ' + (patron.nom || '') + ',\n\nVoici votre code pour ouvrir l\'espace patron du module de réservation : ' + code +
      '\n\nIl est valable 10 minutes. Si vous n\'avez rien demandé, ignorez ce mail.\n\nLe Bistrot de Sainté', false);
    journal_(email, 'code_demande', '', '');
  } else {
    journal_('public', 'code_refuse', '', email);
  }
  // Même réponse dans les deux cas : on ne révèle pas qui est patron.
  return { envoye: true };
}

/** Connexion patron, étape 2 : vérifie le code, ouvre une session (durée réglable). */
function actConnexion_(p) {
  limitePublique_('connexion', p);
  const email = String(p.email || '').trim().toLowerCase();
  const cache = CacheService.getScriptCache();
  const brut = cache.get('otp:' + email);
  if (!brut) throw err_('Code expiré ou inconnu. Redemandez un code.');
  const o = JSON.parse(brut);
  if (o.n >= 5) { cache.remove('otp:' + email); throw err_('Trop d\'essais. Redemandez un code.'); }
  if (hash_(o.s + String(p.code || '').trim()) !== o.h) {
    o.n++; cache.put('otp:' + email, JSON.stringify(o), 600);
    throw err_('Code incorrect.');
  }
  cache.remove('otp:' + email);
  const patron = patronActif_(email);
  if (!patron) throw err_('Cette adresse n\'est plus autorisée.');
  const jeton = jetonAleatoire_();
  const heures = Math.max(1, Math.min(720, entierReglage_('session_patron_heures')));
  const expire = Date.now() + heures * 3600 * 1000;
  ajouterLigne_(T.SESSIONS, { jeton_hash: hash_(jeton), email: email, expire: String(expire), cree_le: maintenant_() });
  cache.put('ses:' + hash_(jeton), JSON.stringify({ email: email, nom: patron.nom, expire: expire }), 21600);
  journal_(email, 'connexion', '', '');
  return { s: jeton, email: email, nom: patron.nom, expire: expire };
}

/* =============================== Actions : formulaire de contact (bloc 5) =============================== */

/** Le formulaire ne s'affiche que si le serveur est prêt à envoyer (sinon le site garde son repli). */
function actContactEtat_() { return { ouvert: contactPret_() }; }

function contactPret_() {
  const g = reglages_();
  // v1.3 : plus besoin de l'alias. Le message part du compte d'hébergement vers la boîte du bistrot ; le visiteur ne reçoit rien.
  return g.contact_ouvert === 'oui' && !!g.dest_autre;
}

/** Message du formulaire public : contrôles anti-robot, envoi par mail à l'adresse du sujet, « répondre à » = le visiteur. */
/** Téléphone du formulaire (v1.5) : français avec ou sans espaces/points, ou international (+…) ; au moins 10 chiffres. */
function telValide_(t) {
  const s = String(t || '').trim();
  if (!/^\+?[0-9][0-9 .()\-]*$/.test(s)) return false;
  const n = s.replace(/\D/g, '').length;
  return n >= 10 && n <= 15;
}

function actContact_(p) {
  if (!contactPret_()) throw err_('Le formulaire n\'est pas disponible pour le moment. Appelez-nous.');
  limitePublique_('contact', p);
  if (Number(p.ms) < 3000) { journal_('public', 'robot', '', 'contact rempli en ' + Number(p.ms) + ' ms'); throw err_('Demande refusée.'); }
  const sujet = Object.prototype.hasOwnProperty.call(SUJETS, p.sujet) ? p.sujet : '';
  if (!sujet) throw err_('Choisissez un sujet.');
  const nom = texte_(p.nom, 80);
  const email = String(p.email || '').trim().toLowerCase().slice(0, 120);
  const tel = texte_(p.tel, 25);
  const message = texteLong_(p.message, 4000);
  if (!nom) throw err_('Indiquez votre nom.');
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) throw err_('Adresse e-mail invalide.');
  if (!telValide_(tel)) throw err_(tel ? 'Numéro de téléphone invalide (au moins 10 chiffres).' : 'Indiquez votre numéro de téléphone.');
  if (message.length < 5) throw err_('Écrivez votre message.');
  const pj = sujet === 'recrutement' ? pieceJointe_(p.pj) : null;
  const g = reglages_();
  const max = entierReglage_('contact_max_heure') || 20;
  const cache = CacheService.getScriptCache();
  const cleH = 'ct:' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHH');
  const n = Number(cache.get(cleH) || 0) + 1;
  cache.put(cleH, String(n), 3700);
  if (n > max) {
    if (n === max + 1) alerte_('abus_contact', 'Site du bistrot : trop de messages par le formulaire de contact',
      'Bonjour,\n\nLe formulaire de contact du site a reçu plus de ' + max + ' messages en une heure. Les suivants sont refusés jusqu\'à l\'heure prochaine (les visiteurs voient le numéro de téléphone).\n\nSi c\'est un robot, rien à faire : la protection fonctionne. Si c\'est normal, augmentez le réglage « contact_max_heure ».\n\nLe module de réservation');
    throw err_('Trop de messages en ce moment. Appelez-nous ou réessayez plus tard.');
  }
  limiteCle_('contact:' + email, 3, 3600, 'Vous avez déjà envoyé plusieurs messages. Nous vous répondons rapidement.');
  const empreinte = hash_(email + '|' + sujet + '|' + message).slice(0, 16);
  if (cache.get('ctd:' + empreinte)) return { envoye: true, deja: true };
  const dest = g['dest_' + sujet] || g.dest_autre;
  const corps = 'Nouveau message depuis le formulaire du site.\n\nSujet : ' + SUJETS[sujet] + '\nNom : ' + nom + '\nE-mail : ' + email +
    (tel ? '\nTéléphone : ' + tel : '') + (pj ? '\nPièce jointe : ' + pj.nom : '') + '\n\n' + message +
    '\n\n—\nRépondez directement à ce mail : la réponse part au visiteur.';
  envoyerMail_(dest, SUJETS[sujet] + ' – ' + nom + ' (formulaire du site)', corps, false, { replyTo: email, pj: pj, nom: g.nom_formulaire });
  cache.put('ctd:' + empreinte, '1', 600);
  verrou_(function () {
    ajouterLigne_(T.MESSAGES, { recu_le: maintenant_(), sujet: sujet, nom: nom, email: email, telephone: tel, longueur: String(message.length),
      piece_jointe: pj ? pj.nom : '', empreinte: empreinte, statut: 'envoye' });
  });
  if (sujet === 'privatisation') accrochePrivatisation_({ nom: nom, email: email, tel: tel, message: message });
  return { envoye: true };
}

/** Point d'accroche du lot 3 : la demande de devis de privatisation sera créée ici dans l'appli. Rien pour l'instant. */
function accrochePrivatisation_(demande) { return demande && null; }

/** Pièce jointe de candidature : PDF uniquement, 2 Mo maximum, vérifié sur son contenu et pas seulement son nom. */
function pieceJointe_(pj) {
  if (!pj || !pj.b64) return null;
  const nom = texte_(pj.nom, 80).replace(/[^\wÀ-ÿ .()-]/g, '_') || 'candidature.pdf';
  let octets;
  try { octets = Utilities.base64Decode(String(pj.b64)); } catch (e) { throw err_('Pièce jointe illisible.'); }
  if (octets.length > 2 * 1024 * 1024) throw err_('Pièce jointe trop lourde (2 Mo maximum).');
  if (!(octets[0] === 0x25 && octets[1] === 0x50 && octets[2] === 0x44 && octets[3] === 0x46)) throw err_('Seuls les fichiers PDF sont acceptés.');
  return { nom: /\.pdf$/i.test(nom) ? nom : nom + '.pdf', b64: Utilities.base64Encode(octets) };
}

/* =============================== Menu du jour (bloc 6) =============================== */

/** Page « Le midi » du site : le menu publié pour aujourd'hui seulement (jamais un vieux menu), sinon le texte de repli. */
function actMenuPublic_() {
  const auj = aujourdhui_();
  const cle = 'menupub:' + auj + ':' + (prop_('MENU_PUB_V') || '0');
  const cache = CacheService.getScriptCache();
  const c = cache.get(cle);
  if (c) return JSON.parse(c);
  const g = reglages_();
  const ligne = ligneMenu_(auj);
  let m = null, maj = '';
  if (ligne) {
    const r = lireLigne_(onglet_(T.MENUS), ligne);
    if (r.publie) { try { m = JSON.parse(r.publie); } catch (e) { m = null; } }
    // « Mis à jour à 11h42 » : heure de la dernière publication ou republication (heure de Paris)
    if (m && /\d{2}:\d{2}/.test(r.publie_le)) maj = String(r.publie_le).match(/(\d{2}):(\d{2})/).slice(1).join('h');
  }
  const res = { d: auj, m: m, maj: maj, prix: prixMenu_(g), fro: fromagesInfo_(g), carte: carteDuJour_(auj), repli: g.menu_texte_repli };
  cache.put(cle, JSON.stringify(res), 3600);
  return res;
}

/** Écran Menu du jour : le menu de la date (ou celui du dernier jour publié, pré-rempli), la carte, les prix, les suggestions. Un seul appel. */
function actMenuLire_(p) {
  const d = dateValide_(p.d || aujourdhui_());
  const g = reglages_();
  const res = { d: d, carte: [],
    prix: prixMenu_(g), fro: fromagesInfo_(g), max: Math.max(1, Math.min(8, Number(g.menu_max_choix) || 5)), jours: g.menu_jours,
    plats: platsConnus_(), dico: dicoMots_(), bo: boissonsDuMenu_(g) };
  const ligne = ligneMenu_(d);
  if (ligne) {
    const r = lireLigne_(onglet_(T.MENUS), ligne);
    res.menu = { statut: r.statut, v: Number(r.version) || 0, m: JSON.parse(r.brouillon || r.publie || '{}'), publie: r.publie ? 1 : 0,
      publie_le: r.publie_le, publie_par: r.publie_par, maj_le: r.maj_le, maj_par: r.maj_par };
  } else {
    const dernier = prop_('MENU_DERNIER');
    if (dernier && dernier !== d) {
      const l2 = ligneMenu_(dernier);
      if (l2) { const r2 = lireLigne_(onglet_(T.MENUS), l2); res.pre = { date: dernier, m: JSON.parse(r2.publie || r2.brouillon || '{}') }; }
    }
  }
  // Seuls les plats « actifs » de la carte vont à l'écran
  res.carte = carteListe_().filter(function (c) { return c.actif === 'oui'; })
    .map(function (c) { const o = { i: c.id, n: c.nom, d: c.description, p: c.prix, r: c.rupture === aujourdhui_() ? 1 : 0 }; if (c.jour === 'oui') o.j = 1; return o; });
  return res;
}

/** Brouillon : gardé tant qu'il n'est pas publié (le menu déjà publié sur le site ne change pas). */
function actMenuEnregistrer_(p, ctx) {
  const d = dateValide_(p.d);
  const m = nettoyerMenu_(p.m);
  const out = verrou_(function () {
    const sh = onglet_(T.MENUS);
    const ligne = ligneMenu_(d);
    const now = maintenant_();
    if (ligne) {
      const r = lireLigne_(sh, ligne);
      ecrireCellules_(sh, ligne, COLS.Menus, { brouillon: JSON.stringify(m), version: String((Number(r.version) || 0) + 1),
        statut: r.publie ? 'modifie' : 'brouillon', maj_le: now, maj_par: ctx.qui });
      return { v: (Number(r.version) || 0) + 1, statut: r.publie ? 'modifie' : 'brouillon' };
    }
    ajouterLigne_(T.MENUS, { date: d, statut: 'brouillon', version: '1', brouillon: JSON.stringify(m), publie: '', maj_le: now, maj_par: ctx.qui,
      publie_le: '', publie_par: '', nb_publications: '0' });
    return { v: 1, statut: 'brouillon' };
  });
  CacheService.getScriptCache().remove('mjour:' + d);
  return out;
}

/**
 * Publier : met le menu sur la page « Le midi » (pour sa date) et envoie le PDF à la boîte du bistrot.
 * Le PDF est fabriqué sur l'appareil (même mise en page) ; le serveur vérifie qu'il s'agit bien d'un PDF.
 */
function actMenuPublier_(p, ctx) {
  if (p.confirme !== true) throw err_('Confirmation manquante.');
  const d = dateValide_(p.d);
  const m = nettoyerMenu_(p.m);
  if (!m.e.length && !m.p.length && !m.s.length) throw err_('Le menu est vide.');
  const pdf = pdfMenu_(p.pdf);
  const g = reglages_();
  const res = verrou_(function () {
    const sh = onglet_(T.MENUS);
    let ligne = ligneMenu_(d);
    const now = maintenant_();
    let deja = 0, version = 1;
    if (ligne) {
      const r = lireLigne_(sh, ligne);
      deja = Number(r.nb_publications) || 0;
      version = (Number(r.version) || 0) + 1;
      ecrireCellules_(sh, ligne, COLS.Menus, { statut: 'publie', version: String(version), brouillon: JSON.stringify(m), publie: JSON.stringify(m),
        maj_le: now, maj_par: ctx.qui, publie_le: now, publie_par: ctx.qui, nb_publications: String(deja + 1) });
    } else {
      ajouterLigne_(T.MENUS, { date: d, statut: 'publie', version: '1', brouillon: JSON.stringify(m), publie: JSON.stringify(m), maj_le: now, maj_par: ctx.qui,
        publie_le: now, publie_par: ctx.qui, nb_publications: '1' });
    }
    if (!deja) compterPlats_(m, d);
    CacheService.getScriptCache().remove('mjour:' + d);
    if (!prop_('MENU_DERNIER') || d >= prop_('MENU_DERNIER')) propSet_('MENU_DERNIER', d);
    majMenuPublic_();
    journal_(ctx.qui, deja ? 'menu_republie' : 'menu_publie', d, resumeMenu_(m) + (p.bx ? ' | encadré boissons retiré faute de place' : ''));
    return { corrige: deja > 0, publie_le: now, v: version };
  });
  // Envoi du PDF pour l'impression (après l'enregistrement : le site est à jour même si le mail échoue).
  res.mail = false;
  const dest = g.dest_menu || g.dest_autre;
  if (!dest) { res.avertissement = 'Le PDF n\'a pas été envoyé : adresse « dest_menu » à régler par un patron.'; return res; }
  try {
    const jl = jourLong_(d);
    const titre = 'Menu du jour – ' + jl.charAt(0).toUpperCase() + jl.slice(1) + (res.corrige ? ' (corrigé)' : '');
    envoyerMail_(dest, titre, 'Bonjour,\n\nVoici le menu du jour du ' + jourLong_(d) + (res.corrige ? ', corrigé' : '') + ', à imprimer (PDF en pièce jointe).\n\nIl est en ligne sur la page « Le midi » du site' + (d === aujourdhui_() ? '.' : ' à partir du ' + jourLong_(d) + '.') + '\n\nLe module de réservation',
      false, { nom: g.nom_menu, pj: { nom: 'menu-du-jour-' + d + '.pdf', b64: pdf } });
    res.mail = true;
  } catch (e) {
    console.error(e);
    res.avertissement = 'Le menu est en ligne, mais le PDF n\'a pas pu être envoyé par mail. Réessayez « Publier » dans un moment.';
  }
  return res;
}

function actMenuHistorique_() {
  const sh = onglet_(T.MENUS);
  const n = sh.getLastRow();
  if (n < 2) return [];
  const debut = Math.max(2, n - 119);
  return sh.getRange(debut, 1, n - debut + 1, COLS.Menus.length).getDisplayValues().map(function (l) {
    const o = {}; COLS.Menus.forEach(function (c, i) { o[c] = lireCellule_(l[i]); }); return o;
  }).filter(function (r) { return r.publie; })
    .sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 60)
    .map(function (r) { const m = JSON.parse(r.publie); return { d: r.date, m: m, le: r.publie_le, par: r.publie_par, nb: Number(r.nb_publications) || 1 }; });
}

/** « Pas aujourd'hui » sur un plat de la carte (rupture) : l'équipe peut le cocher le jour même. */
function actCarteRupture_(p, ctx) {
  const id = String(p.i || '');
  return verrou_(function () {
    const c = carteListe_().filter(function (x) { return x.id === id; })[0];
    if (!c) throw err_('Plat introuvable.');
    const valeur = p.r ? aujourdhui_() : '';
    ecrireCellules_(onglet_(T.CARTE), c._ligne, COLS.Carte, { rupture: valeur, maj_le: maintenant_(), maj_par: ctx.qui });
    CacheService.getScriptCache().remove('carte');
    majMenuPublic_();
    journal_(ctx.qui, p.r ? 'carte_rupture' : 'carte_dispo', id, c.nom);
    return { i: id, r: p.r ? 1 : 0 };
  });
}

/** Mot validé pour l'orthographe (nom propre, plat maison) : n'est plus signalé ensuite. */
function actDicoAjouter_(p, ctx) {
  const mot = texte_(p.mot, 40);
  if (!mot || /\s/.test(mot)) throw err_('Un seul mot à la fois.');
  return verrou_(function () {
    if (dicoMots_().indexOf(mot.toLowerCase()) < 0) {
      ajouterLigne_(T.DICO, { mot: mot.toLowerCase(), ajoute_le: maintenant_(), ajoute_par: ctx.qui });
      CacheService.getScriptCache().remove('dico');
      journal_(ctx.qui, 'dico_ajout', '', mot);
    }
    return { mot: mot.toLowerCase() };
  });
}

function actCarteListe_() {
  return carteListe_().map(function (c) { return { i: c.id, o: Number(c.ordre) || 0, n: c.nom, d: c.description, p: c.prix, a: c.actif === 'oui', r: c.rupture, j: c.jour === 'oui' }; });
}

/** Un plat de la carte (création ou modification) ; « retirer » = actif « non » (réversible, rien n'est effacé). */
function actCarteEnregistrer_(p, ctx) {
  const nom = texte_(p.n, 80);
  if (!nom) throw err_('Le nom du plat est obligatoire.');
  const item = { nom: nom, description: texte_(p.d, 160), prix: texte_(p.p, 20), actif: p.a === false ? 'non' : 'oui', ordre: String(Number(p.o) || 0), jour: p.j ? 'oui' : 'non' };
  return verrou_(function () {
    const liste = carteListe_();
    const now = maintenant_();
    let id = String(p.i || '');
    const exist = id ? liste.filter(function (x) { return x.id === id; })[0] : null;
    if (id && !exist) throw err_('Plat introuvable.');
    if (exist) ecrireCellules_(onglet_(T.CARTE), exist._ligne, COLS.Carte, Object.assign(item, { maj_le: now, maj_par: ctx.qui }));
    else {
      id = 'C' + Utilities.getUuid().slice(0, 8).toUpperCase();
      if (!p.o) item.ordre = String(liste.length + 1);
      ajouterLigne_(T.CARTE, Object.assign({ id: id, rupture: '', maj_le: now, maj_par: ctx.qui }, item));
    }
    CacheService.getScriptCache().remove('carte');
    majMenuPublic_();
    journal_(ctx.qui, exist ? 'carte_modif' : 'carte_ajout', id, nom + ' · ' + item.prix + ' · ' + (item.actif === 'oui' ? 'à la carte' : 'retiré') + (item.jour === 'oui' ? ' · description du jour' : ''));
    return { i: id };
  });
}

/* ----- Boissons du midi (v2.5) : encadré « Suggestions boissons du bistrot » du PDF ----- */

const BOISSONS_MAX = 5;
/** Lignes de départ, écrites une seule fois, à la création de l'onglet (consigne du 11/12/2026) ; jamais sur un onglet qui a des lignes. */
const BOISSONS_DEPART = [
  ['Vins à la verse', 'Viognier (blanc) ou Côtes du Forez de Stéphanie Guillot (rouge)', 'pichet 25 cl · 6,50€ / 50 cl · 12€'],
  ['Badoit ou Montarcher 1 L', '', '5€'],
  ['14 bières pression brassées près d\'ici', 'La Brasserie Stéphanoise et La Part des Autres. Demandez la bière du moment !', '']
];
function preremplirBoissons_(sh) {
  if (sh.getLastRow() > 1) return;
  const now = maintenant_();
  const lignes = BOISSONS_DEPART.map(function (b, i) {
    const o = { id: 'B' + Utilities.getUuid().slice(0, 8).toUpperCase(), ordre: String(i + 1), nom: b[0], detail: b[1], prix: b[2], actif: 'oui', maj_le: now, maj_par: 'installation v2.5' };
    return COLS.Boissons.map(function (c) { return cellule_(o[c]); });
  });
  sh.getRange(2, 1, lignes.length, COLS.Boissons.length).setValues(lignes);
  journal_('installation v2.5', 'boissons_init', '', BOISSONS_DEPART.map(function (b) { return b[0]; }).join(' ; '));
}

function boissonsListe_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('boissons');
  if (c) return JSON.parse(c);
  const l = lireTout_(T.BOISSONS).sort(function (a, b) { return (Number(a.ordre) || 0) - (Number(b.ordre) || 0); });
  cache.put('boissons', JSON.stringify(l), 3600);
  return l;
}

/** Ce que le PDF affiche : null si l'encadré est désactivé ou vide. */
function boissonsDuMenu_(g) {
  if (g.boissons_actif !== 'oui') return null;
  const l = boissonsListe_().filter(function (b) { return b.actif === 'oui' && b.nom; }).slice(0, BOISSONS_MAX)
    .map(function (b) { return { n: b.nom, d: b.detail, p: b.prix }; });
  return l.length ? { t: g.boissons_titre || 'SUGGESTIONS BOISSONS DU BISTROT', nt: g.boissons_note || '', l: l } : null;
}

function actBoissonsListe_() {
  return boissonsListe_().map(function (b) { return { i: b.id, o: Number(b.ordre) || 0, n: b.nom, d: b.detail, p: b.prix, a: b.actif === 'oui' }; });
}

/** Une ligne de l'encadré (création ou modification) ; « retirer » = actif « non » (réversible, rien n'est effacé) ; 5 lignes actives au plus. */
function actBoissonsEnregistrer_(p, ctx) {
  const nom = texte_(p.n, 60);
  if (!nom) throw err_('Le nom de la boisson est obligatoire.');
  const item = { nom: nom, detail: texte_(p.d, 140), prix: texte_(p.p, 50), actif: p.a === false ? 'non' : 'oui', ordre: String(Number(p.o) || 0) };
  return verrou_(function () {
    const liste = boissonsListe_();
    const now = maintenant_();
    let id = String(p.i || '');
    const exist = id ? liste.filter(function (x) { return x.id === id; })[0] : null;
    if (id && !exist) throw err_('Ligne introuvable.');
    const actives = liste.filter(function (x) { return x.actif === 'oui' && x.id !== id; }).length;
    if (item.actif === 'oui' && actives >= BOISSONS_MAX) throw err_('5 lignes au plus dans l\'encadré : retirez-en une avant.');
    if (exist) ecrireCellules_(onglet_(T.BOISSONS), exist._ligne, COLS.Boissons, Object.assign(item, { maj_le: now, maj_par: ctx.qui }));
    else {
      id = 'B' + Utilities.getUuid().slice(0, 8).toUpperCase();
      if (!p.o) item.ordre = String(liste.length + 1);
      ajouterLigne_(T.BOISSONS, Object.assign({ id: id, maj_le: now, maj_par: ctx.qui }, item));
    }
    CacheService.getScriptCache().remove('boissons');
    journal_(ctx.qui, exist ? 'boissons_modif' : 'boissons_ajout', id, nom + (item.prix ? ' · ' + item.prix : '') + ' · ' + (item.actif === 'oui' ? 'dans l\'encadré' : 'retiré'));
    return { i: id };
  });
}

/* ----- outils du menu ----- */

function nettoyerMenu_(m) {
  m = (m && typeof m === 'object') ? m : {};
  const max = Math.max(1, Math.min(8, entierReglage_('menu_max_choix') || 5));
  function liste(a) {
    return (Array.isArray(a) ? a : []).map(function (it) {
      const o = { n: texte_(it && it.n, 70), d: texte_(it && it.d, 180) };
      if (it && it.v) o.v = 1;
      return o;
    }).filter(function (o) { return o.n; }).slice(0, max);
  }
  const out = { e: liste(m.e), p: liste(m.p), s: liste(m.s) };
  const nbf = Math.max(0, Math.min(6, entierReglage_('menu_nb_fromages')));
  out.fr = (Array.isArray(m.fr) ? m.fr : []).slice(0, nbf).map(function (x) { return texte_(x, 60); });
  while (out.fr.length && !out.fr[out.fr.length - 1]) out.fr.pop();
  // v2.4 : descriptions du jour des plats de La carte cochés « Description du jour » (le nom et le prix restent aux patrons)
  if (m.cj && typeof m.cj === 'object') {
    const ok = {};
    carteListe_().forEach(function (c) { if (c.jour === 'oui') ok[c.id] = true; });
    Object.keys(m.cj).forEach(function (id) { const t = texte_(m.cj[id], 160); if (ok[id] && t) { out.cj = out.cj || {}; out.cj[id] = t; } });
  }
  return out;
}

function pdfMenu_(b64) {
  if (!b64) throw err_('PDF du menu manquant.');
  let o;
  try { o = Utilities.base64Decode(String(b64)); } catch (e) { throw err_('PDF illisible.'); }
  if (o.length > 4 * 1024 * 1024) throw err_('PDF trop lourd.');
  if (!(o[0] === 0x25 && o[1] === 0x50 && o[2] === 0x44 && o[3] === 0x46)) throw err_('Ce fichier n\'est pas un PDF.');
  return Utilities.base64Encode(o);
}

function ligneMenu_(d) {
  const sh = onglet_(T.MENUS);
  const n = sh.getLastRow();
  if (n < 2) return 0;
  const f = sh.getRange(2, 1, n - 1, 1).createTextFinder(d).matchEntireCell(true).findNext();
  return f ? f.getRow() : 0;
}

function prixMenu_(g) {
  return { complete: g.prix_formule_complete, deux: g.prix_formule_deux, plat: g.prix_plat_du_jour, fromage: g.prix_fromage };
}

/** Lignes fixes de la rubrique Desserts (v2.1) : nombre de fromages, faisselle, ligne d'incitation (montant = supplément fromage). */
function fromagesInfo_(g) {
  const prix = String(g.prix_fromage || '').replace('.', ',');
  return { nb: Math.max(0, Math.min(6, Number(g.menu_nb_fromages) || 0)), fa: g.faisselle_nom ? { n: g.faisselle_nom, d: g.faisselle_desc } : null,
    inc: String(g.menu_incitation || '').replace(/\{prix\}/g, prix) };
}

function carteListe_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('carte');
  if (c) return JSON.parse(c);
  const l = lireTout_(T.CARTE).sort(function (a, b) { return (Number(a.ordre) || 0) - (Number(b.ordre) || 0); });
  cache.put('carte', JSON.stringify(l), 3600);
  return l;
}

function carteDuJour_(d) {
  return carteListe_().filter(function (c) { return c.actif === 'oui' && c.rupture !== d; })
    .map(function (c) { return { n: c.nom, d: c.description, p: c.prix }; });
}

function platsConnus_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('plats');
  if (c) return JSON.parse(c);
  const l = lireTout_(T.PLATS).sort(function (a, b) { return (Number(b.nb) || 0) - (Number(a.nb) || 0) || b.dernier.localeCompare(a.dernier); })
    .slice(0, 400).map(function (x) { const o = { r: x.rubrique, n: x.nom, d: x.description }; if (x.veggie === 'oui') o.v = 1; return o; });
  cache.put('plats', JSON.stringify(l), 3600);
  return l;
}

function compterPlats_(m, d) {
  const sh = onglet_(T.PLATS);
  const tous = lireTout_(T.PLATS);
  const index = {};
  tous.forEach(function (x) { index[x.cle] = x; });
  const fr = (m.fr || []).filter(Boolean).map(function (n) { return { n: n, d: '' }; });
  ['e', 'p', 's', 'f'].forEach(function (r) {
    (r === 'f' ? fr : m[r]).forEach(function (it) {
      const cle = r + '|' + normaliser_(it.n);
      const x = index[cle];
      if (x) ecrireCellules_(sh, x._ligne, COLS.Plats, { nb: String((Number(x.nb) || 0) + 1), dernier: d, description: it.d || x.description, veggie: it.v ? 'oui' : x.veggie });
      else ajouterLigne_(T.PLATS, { cle: cle, rubrique: r, nom: it.n, description: it.d, veggie: it.v ? 'oui' : '', nb: '1', dernier: d });
    });
  });
  CacheService.getScriptCache().remove('plats');
}

function dicoMots_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('dico');
  if (c) return JSON.parse(c);
  const l = lireTout_(T.DICO).map(function (x) { return x.mot; });
  cache.put('dico', JSON.stringify(l), 3600);
  return l;
}

function normaliser_(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }

/** Nouvelle version du menu public : le cache de la page « Le midi » est renouvelé (compteur, pas l'heure, pour ne jamais retomber sur la même clé). */
/** Écran du jour de la tablette (v2.1) : le menu du midi en bref (publié, sinon brouillon), avec les fromages du jour. En cache. */
function menuDuJourEcran_(d) {
  const cache = CacheService.getScriptCache();
  const c = cache.get('mjour:' + d);
  if (c) return JSON.parse(c);
  let res = null;
  const ligne = ligneMenu_(d);
  if (ligne) {
    const r = lireLigne_(onglet_(T.MENUS), ligne);
    let m = null;
    try { m = JSON.parse(r.publie || r.brouillon || 'null'); } catch (e) { m = null; }
    if (m) {
      const court = function (a) { return (a || []).map(function (x) { return x.v ? { n: x.n, v: 1 } : { n: x.n }; }); };
      res = { pub: r.publie ? 1 : 0, e: court(m.e), p: court(m.p), s: court(m.s), fr: (m.fr || []).filter(Boolean) };
      if (m.cj) res.cj = carteListe_().filter(function (c) { return m.cj[c.id] && c.actif === 'oui'; }).map(function (c) { return { n: c.nom, d: m.cj[c.id] }; });
    }
  }
  cache.put('mjour:' + d, JSON.stringify(res), 3600);
  return res;
}

function majMenuPublic_() { propSet_('MENU_PUB_V', String((Number(prop_('MENU_PUB_V')) || 0) + 1)); }

function resumeMenu_(m) {
  const cj = m.cj ? Object.keys(m.cj).map(function (k) { return m.cj[k]; }) : [];
  return ['e', 'p', 's'].map(function (r) { return m[r].map(function (x) { return x.n; }).join(' / '); }).join(' | ') + ((m.fr || []).length ? ' | fromages : ' + m.fr.filter(Boolean).join(', ') : '') +
    (cj.length ? ' | carte du jour : ' + cj.join(' ; ') : '');
}

function jourLong_(d) {
  const j = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const mo = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const p = d.split('-').map(Number);
  const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return j[dt.getUTCDay()] + ' ' + p[2] + ' ' + mo[p[1] - 1] + ' ' + p[0];
}

/* =============================== Actions : équipe =============================== */

/** Écran du jour : renvoie le jour précalculé. Si la version n'a pas changé, ne renvoie rien (réponse minuscule). */
function actJour_(p) {
  const date = p.d ? dateValide_(p.d) : aujourdhui_();
  const ver = versionJour_(date);
  const base = { d: date, v: ver, auj: aujourdhui_(), h: Utilities.formatDate(new Date(), TZ, 'HH:mm'), mj: menuDuJourEcran_(date) };
  if (p.v && Number(p.v) === ver && p.rv === versionReglages_()) { base.m = 0; return base; }
  base.j = lireJour_(date);
  base.g = reglagesEcran_();
  base.rv = versionReglages_();
  return base;
}

function actFiche_(p) {
  const r = lireResa_(String(p.id || ''));
  if (!r) throw err_('Réservation introuvable.');
  return { i: r.id, e: r.email, cl: r.cree_le, cp: r.cree_par, ml: r.maj_le, mp: r.maj_par, al: r.arrive_le, pl: r.parti_le, ef: r.effacement_prevu };
}

function actEnregistrer_(p, ctx) {
  const d = {
    date: dateValide_(p.d),
    heure: heureValide_(p.h),
    nom: texte_(p.n, 60),
    telephone: texte_(p.t, 25),
    email: texte_(p.e, 100).toLowerCase(),
    couverts: entier_(p.c, 1, 200, 'Nombre de personnes'),
    zone: choix_(ZONES[p.z], 'Zone'),
    allergie: texte_(p.al, 80),
    note: texte_(p.no, 200),
    source: choix_(SOURCES[p.o], 'Canal')
  };
  if (d.source !== 'telephone' && d.source !== 'comptoir') throw err_('Canal invalide pour une saisie de l\'équipe.');
  if (!d.nom) throw err_('Le nom est obligatoire.');
  if (d.telephone && !/^[0-9+().\s-]{6,25}$/.test(d.telephone)) throw err_('Téléphone invalide.');
  if (d.source === 'telephone' && !d.telephone) throw err_('Le téléphone est obligatoire pour une réservation par téléphone.');
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) throw err_('E-mail invalide.');
  d.tel_chiffres = d.telephone.replace(/\D/g, '');
  d.service = serviceDeHeure_(d.heure);
  d.venue = d.service === 'midi' ? 'repas' : choix_(VENUES[p.v] === 'repas' ? '' : VENUES[p.v], 'Boire / manger / les deux');
  const auj = aujourdhui_();
  if (d.date < ajouterJours_(auj, -7) || d.date > ajouterJours_(auj, 365)) throw err_('Date hors limites (7 jours en arrière à 1 an).');
  const id = String(p.i || '');
  if (!/^R[0-9A-Z]{10,24}$/.test(id)) throw err_('Identifiant de réservation invalide.');

  return verrou_(function () {
    const existante = lireResa_(id);
    const now = maintenant_();
    let r;
    if (existante && p.nouveau) {
      // Renvoi automatique d'une création déjà reçue : on ne crée pas de doublon.
      return { i: id, dejaRecu: true, jours: joursPour_([existante.date]) };
    }
    if (existante) {
      if (existante.anonymise_le) throw err_('Cette réservation a été anonymisée.');
      r = Object.assign({}, existante, d, { maj_le: now, maj_par: ctx.qui });
      ecrireResa_(r);
      journal_(ctx.qui, 'modifier', id, resume_(r) + (p.avert ? ' | confirmé malgré : ' + texte_(p.avert, 300) : ''));
      const dates = existante.date === r.date ? [r.date] : [existante.date, r.date];
      dates.forEach(function (dt) { majJour_(dt); });
      return { i: id, jours: joursPour_(dates) };
    }
    r = Object.assign({
      id: id, statut: 'confirmee', tables: '', cree_le: now, cree_par: ctx.qui, maj_le: '', maj_par: '', arrive_le: '', parti_le: '',
      jeton_annulation: jetonAleatoire_(), refus_actus: '', effacement_prevu: '', anonymise_le: ''
    }, d);
    ajouterLigne_(T.RESA, r);
    journal_(ctx.qui, 'creer', id, resume_(r) + (p.avert ? ' | confirmé malgré : ' + texte_(p.avert, 300) : ''));
    majJour_(r.date);
    return { i: id, jours: joursPour_([r.date]) };
  });
}

function actStatut_(p, ctx) {
  const statut = choix_(STATUTS[p.s], 'Statut');
  return verrou_(function () {
    const r = lireResa_(String(p.i || ''));
    if (!r) throw err_('Réservation introuvable.');
    if (r.anonymise_le) throw err_('Cette réservation a été anonymisée.');
    const avant = r.statut;
    const now = maintenant_();
    r.statut = statut; r.maj_le = now; r.maj_par = ctx.qui;
    if (statut === 'confirmee') { r.arrive_le = ''; r.parti_le = ''; }
    if (statut === 'arrivee') { if (!r.arrive_le) r.arrive_le = now; r.parti_le = ''; }
    if (statut === 'partie') { if (!r.arrive_le) r.arrive_le = now; r.parti_le = now; }
    ecrireResa_(r);
    journal_(ctx.qui, 'statut', r.id, avant + ' -> ' + statut);
    majJour_(r.date);
    return { i: r.id, jours: joursPour_([r.date]) };
  });
}

/** Recherche par nom ou téléphone sur les 60 jours à venir (lecture ciblée par TextFinder, pas de relecture de l'onglet). */
function actRechercher_(p) {
  const q = texte_(p.q, 40);
  if (q.length < 2) throw err_('Tapez au moins 2 caractères.');
  const sh = onglet_(T.RESA);
  const n = sh.getLastRow();
  if (n < 2) return [];
  const debut = aujourdhui_(), fin = ajouterJours_(debut, 60);
  const lignes = {};
  const iNom = COLS.Reservations.indexOf('nom') + 1, iTel = COLS.Reservations.indexOf('tel_chiffres') + 1;
  sh.getRange(2, iNom, n - 1, 1).createTextFinder(q).matchCase(false).findAll().forEach(function (c) { lignes[c.getRow()] = 1; });
  const chiffres = q.replace(/\D/g, '');
  if (chiffres.length >= 4) sh.getRange(2, iTel, n - 1, 1).createTextFinder(chiffres).findAll().forEach(function (c) { lignes[c.getRow()] = 1; });
  return Object.keys(lignes).slice(0, 300).map(function (l) { return lireLigne_(sh, Number(l)); })
    .filter(function (r) { return r.id && r.date >= debut && r.date <= fin && !r.anonymise_le; })
    .sort(function (a, b) { return (a.date + a.heure).localeCompare(b.date + b.heure); })
    .slice(0, 50).map(compact_);
}

/* =============================== Actions : patron =============================== */

function actDeconnexion_(p, ctx) {
  supprimerSession_(ctx.patron.hash);
  journal_(ctx.qui, 'deconnexion', '', '');
  return { ok: true };
}

/** Autorise l'appareil sur lequel le patron est connecté : renvoie le jeton d'appareil (gardé dans le navigateur). */
function actAutoriserAppareil_(p, ctx) {
  const nom = texte_(p.nom, 40) || 'Appareil';
  const jeton = jetonAleatoire_();
  ajouterLigne_(T.APPAREILS, { jeton_hash: hash_(jeton), nom: nom, cree_le: maintenant_(), cree_par: ctx.qui, actif: 'oui', retire_le: '' });
  journal_(ctx.qui, 'autoriser_appareil', '', nom);
  return { j: jeton, nom: nom };
}

function actAppareils_(p, ctx) {
  return lireTout_(T.APPAREILS).filter(function (a) { return a.actif === 'oui'; }).map(function (a) {
    return { id: a.jeton_hash.slice(0, 12), nom: a.nom, le: a.cree_le, par: a.cree_par, moi: ctx.appareil && ctx.appareil.hash === a.jeton_hash };
  });
}

function actRetirerAppareil_(p, ctx) {
  const id = String(p.id || '');
  if (!/^[a-f0-9]{12}$/.test(id)) throw err_('Appareil invalide.');
  return verrou_(function () {
    const sh = onglet_(T.APPAREILS);
    const liste = lireTout_(T.APPAREILS);
    for (let k = 0; k < liste.length; k++) {
      if (liste[k].jeton_hash.slice(0, 12) === id && liste[k].actif === 'oui') {
        ecrireCellules_(sh, liste[k]._ligne, COLS.Appareils, { actif: 'non', retire_le: maintenant_() });
        CacheService.getScriptCache().remove('app:' + liste[k].jeton_hash);
        journal_(ctx.qui, 'retirer_appareil', '', liste[k].nom);
        return { id: id };
      }
    }
    throw err_('Appareil introuvable.');
  });
}

function actPatrons_() {
  return lireTout_(T.ADMINS).filter(function (a) { return a.actif === 'oui'; })
    .map(function (a) { return { email: a.email, nom: a.nom, le: a.ajoute_le }; });
}

function actAjouterPatron_(p, ctx) {
  const email = String(p.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw err_('Adresse e-mail invalide.');
  const nom = texte_(p.nom, 40);
  return verrou_(function () {
    if (patronActif_(email)) throw err_('Cette adresse est déjà patron.');
    ajouterLigne_(T.ADMINS, { email: email, nom: nom, actif: 'oui', ajoute_le: maintenant_(), ajoute_par: ctx.qui });
    CacheService.getScriptCache().remove('patrons');
    journal_(ctx.qui, 'ajouter_patron', '', email);
    return { email: email };
  });
}

function actRetirerPatron_(p, ctx) {
  const email = String(p.email || '').trim().toLowerCase();
  if (email === ctx.patron.email) throw err_('Vous ne pouvez pas vous retirer vous-même : demandez à un autre patron.');
  return verrou_(function () {
    const actifs = lireTout_(T.ADMINS).filter(function (a) { return a.actif === 'oui'; });
    const cible = actifs.filter(function (a) { return a.email === email; })[0];
    if (!cible) throw err_('Patron introuvable.');
    if (actifs.length <= 1) throw err_('Il faut garder au moins un patron.');
    ecrireCellules_(onglet_(T.ADMINS), cible._ligne, COLS.Patrons, { actif: 'non' });
    CacheService.getScriptCache().remove('patrons');
    // Ses sessions ouvertes sont fermées.
    lireTout_(T.SESSIONS).filter(function (s) { return s.email === email; }).forEach(function (s) { supprimerSession_(s.jeton_hash); });
    journal_(ctx.qui, 'retirer_patron', '', email);
    return { email: email };
  });
}

function actReglages_() {
  const v = reglages_();
  return Object.keys(REGLAGES).map(function (k) { return { k: k, v: v[k], t: REGLAGES[k][1], d: REGLAGES[k][2] }; });
}

/** Modifie UN réglage (jamais tous d'un coup), après contrôle de son format. */
function actReglage_(p, ctx) {
  const k = String(p.k || '');
  if (!Object.prototype.hasOwnProperty.call(REGLAGES, k)) throw err_('Réglage inconnu.');
  const v = valeurReglage_(REGLAGES[k][1], p.v);
  return verrou_(function () {
    const sh = onglet_(T.REGLAGES);
    const f = sh.getRange(1, 1, Math.max(1, sh.getLastRow()), 1).createTextFinder(k).matchEntireCell(true).findNext();
    const avant = f ? lireCellule_(sh.getRange(f.getRow(), 2).getDisplayValue()) : '';
    if (f) sh.getRange(f.getRow(), 2).setValue(cellule_(v));
    else ajouterLigne_(T.REGLAGES, { cle: k, valeur: v, description: REGLAGES[k][2] });
    CacheService.getScriptCache().remove('reglages');
    propSet_('REGLAGES_V', String(Date.now()));
    majMenuPublic_();
    journal_(ctx.qui, 'reglage', '', k + ' : « ' + avant + ' » -> « ' + v + ' »');
    return { k: k, v: v };
  });
}

function actSauvegardes_() {
  return listerSauvegardes_().map(function (f) {
    return { id: f.id, nom: f.name, le: Utilities.formatDate(new Date(f.createdTime), TZ, 'dd/MM/yyyy HH:mm'), ko: Math.round(Number(f.size || 0) / 1024) };
  }).sort(function (a, b) { return b.nom.localeCompare(a.nom); });
}

function actSauvegarderMaintenant_(p, ctx) {
  const f = sauvegarder_('manuelle');
  journal_(ctx.qui, 'sauvegarde_manuelle', '', f.name);
  return { nom: f.name };
}

/** Restaure une sauvegarde. Une sauvegarde « avant restauration » est faite d'abord, pour pouvoir revenir en arrière. */
function actRestaurer_(p, ctx) {
  if (p.confirme !== 'RESTAURER') throw err_('Confirmation manquante.');
  const id = String(p.id || '');
  return verrou_(function () {
    const f = listerSauvegardes_().filter(function (x) { return x.id === id; })[0];
    if (!f) throw err_('Ce fichier n\'est pas une sauvegarde du module.');
    const s = JSON.parse(lireFichier_(id));
    if (!s || s.module !== 'reservations-bistrot' || s.env !== prop_('ENV') || !s.onglets) throw err_('Sauvegarde invalide ou d\'un autre environnement.');
    const filet = sauvegarder_('avant-restauration');
    const ss = classeur_();
    Object.keys(s.onglets).forEach(function (nom) {
      if (!COLS[nom] || nom === T.SESSIONS) return;
      const sh = ss.getSheetByName(nom);
      const lignes = s.onglets[nom];
      const nb = sh.getLastRow();
      if (nb > 1) sh.getRange(2, 1, nb - 1, sh.getLastColumn()).clearContent();
      if (lignes.length) {
        const largeur = COLS[nom].length;
        sh.getRange(2, 1, lignes.length, largeur).setValues(lignes.map(function (l) {
          const out = []; for (let k = 0; k < largeur; k++) out.push(cellule_(l[k] === undefined ? '' : l[k])); return out;
        }));
      }
    });
    CacheService.getScriptCache().removeAll(['reglages', 'patrons']);
    propSet_('REGLAGES_V', String(Date.now()));
    recalculerTousLesJours_();
    journal_(ctx.qui, 'restaurer', '', f.name + ' (filet : ' + filet.name + ')');
    return { restaure: f.name, filet: filet.name };
  });
}

/** Données d'une personne (par téléphone ou e-mail), avant effacement. */
function actPersonne_(p) {
  const cible = cibleEffacement_(p.q);
  const ids = resasDe_(cible).map(function (r) { return { i: r.id, d: r.date, h: r.heure, n: r.nom, c: Number(r.couverts), s: CODE_STATUT[r.statut] }; });
  return { cible: cible.valeur, resas: ids };
}

/** Demande d'effacement : exécutée par la tâche de nuit 7 jours plus tard, annulable d'ici là. */
function actEffacer_(p, ctx) {
  const cible = cibleEffacement_(p.q);
  return verrou_(function () {
    const resas = resasDe_(cible);
    if (!resas.length) throw err_('Aucune donnée trouvée pour ' + cible.valeur + '.');
    const prevue = ajouterJours_(aujourdhui_(), 7);
    const id = 'E' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss');
    ajouterLigne_(T.EFFACEMENTS, { id: id, cible: cible.valeur, ids_resa: resas.map(function (r) { return r.id; }).join(','),
      demande_le: maintenant_(), execution_prevue: prevue, demande_par: ctx.qui, statut: 'prevu', fait_le: '' });
    resas.forEach(function (r) { r.effacement_prevu = prevue; ecrireResa_(r); });
    journal_(ctx.qui, 'effacement_demande', id, cible.valeur + ' · ' + resas.length + ' réservation(s) · le ' + prevue);
    return { id: id, nb: resas.length, le: prevue };
  });
}

function actAnnulerEffacement_(p, ctx) {
  return verrou_(function () {
    const e = lireTout_(T.EFFACEMENTS).filter(function (x) { return x.id === String(p.id || '') && x.statut === 'prevu'; })[0];
    if (!e) throw err_('Demande introuvable ou déjà exécutée.');
    ecrireCellules_(onglet_(T.EFFACEMENTS), e._ligne, COLS.Effacements, { statut: 'annule', fait_le: maintenant_() });
    e.ids_resa.split(',').forEach(function (id) { const r = lireResa_(id); if (r) { r.effacement_prevu = ''; ecrireResa_(r); } });
    journal_(ctx.qui, 'effacement_annule', e.id, e.cible);
    return { id: e.id };
  });
}

function actEffacements_() {
  return lireTout_(T.EFFACEMENTS).filter(function (e) { return e.statut === 'prevu'; })
    .map(function (e) { return { id: e.id, cible: e.cible, nb: e.ids_resa ? e.ids_resa.split(',').length : 0, le: e.execution_prevue, par: e.demande_par }; });
}

/* =============================== Jours précalculés =============================== */

/** Version d'un jour : incrémentée à chaque modification de ce jour ; gardée en cache, et dans l'onglet Jours. */
function versionJour_(date) {
  const c = CacheService.getScriptCache().get('jv:' + date);
  if (c !== null) return Number(c);
  const l = ligneJour_(date);
  const v = l ? Number(lireCellule_(onglet_(T.JOURS).getRange(l, 2).getDisplayValue())) || 0 : 0;
  CacheService.getScriptCache().put('jv:' + date, String(v), 21600);
  return v;
}

function lireJour_(date) {
  const cache = CacheService.getScriptCache();
  const c = cache.get('jj:' + date);
  if (c) return JSON.parse(c);
  const l = ligneJour_(date);
  let j = { r: [], st: statsVides_() };
  if (l) { try { j = JSON.parse(onglet_(T.JOURS).getRange(l, 3).getValue()); } catch (e) { j = calculerJour_(date, null); } }
  cache.put('jj:' + date, JSON.stringify(j), 21600);
  return j;
}

/** Recalcule un seul jour à partir des réservations de cette date (lecture ciblée), puis l'écrit (onglet + cache). */
function majJour_(date, resasDuJour) {
  const j = calculerJour_(date, resasDuJour);
  const sh = onglet_(T.JOURS);
  const l = ligneJour_(date);
  const v = (l ? Number(lireCellule_(sh.getRange(l, 2).getDisplayValue())) || 0 : 0) + 1;
  const txt = JSON.stringify(j);
  if (l) sh.getRange(l, 2, 1, 2).setValues([[cellule_(String(v)), cellule_(txt)]]);
  else ajouterLigne_(T.JOURS, { date: date, version: String(v), donnees: txt });
  const cache = CacheService.getScriptCache();
  cache.put('jj:' + date, txt, 21600);
  cache.put('jv:' + date, String(v), 21600);
  return v;
}

function calculerJour_(date, resasDuJour) {
  const resas = resasDuJour || resasDeLaDate_(date);
  const items = resas.slice().sort(function (a, b) { return a.heure.localeCompare(b.heure) || a.cree_le.localeCompare(b.cree_le); })
    .map(compact_);
  const st = statsVides_();
  items.forEach(function (it) {
    const s = st[it.sv];
    if (it.s === 'n' || it.s === 'x') return;
    s.nb++; s.att += it.c;
    if (it.s === 'a' || it.s === 'p') s.arr += it.c;
    if (it.s === 'c' || it.s === 'a') { if (it.z === 't') s.ter += it.c; else s.int += it.c; }
  });
  return { r: items, st: st };
}

function statsVides_() { return { m: { nb: 0, att: 0, arr: 0, int: 0, ter: 0 }, s: { nb: 0, att: 0, arr: 0, int: 0, ter: 0 } }; }

/** Format court envoyé aux écrans (clés d'une ou deux lettres, seulement les champs utiles). */
function compact_(r) {
  const o = { i: r.id, d: r.date, sv: r.service === 'midi' ? 'm' : 's', h: r.heure, n: r.nom, c: Number(r.couverts) || 0,
    z: CODE_ZONE[r.zone] || 'i', v: CODE_VENUE[r.venue] || 'r', s: CODE_STATUT[r.statut] || 'c', o: CODE_SOURCE[r.source] || 't' };
  if (r.telephone) o.t = r.telephone;
  if (r.allergie) o.al = r.allergie;
  if (r.note) o.no = r.note;
  if (r.tables) o.tb = r.tables;
  if (r.effacement_prevu) o.ef = 1;
  return o;
}

function joursPour_(dates) {
  const out = {};
  dates.forEach(function (d) { out[d] = { v: versionJour_(d), j: lireJour_(d) }; });
  return out;
}

function ligneJour_(date) {
  const sh = onglet_(T.JOURS);
  const n = sh.getLastRow();
  if (n < 2) return 0;
  const f = sh.getRange(2, 1, n - 1, 1).createTextFinder(date).matchEntireCell(true).findNext();
  return f ? f.getRow() : 0;
}

function resasDeLaDate_(date) {
  const sh = onglet_(T.RESA);
  const n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 2, n - 1, 1).createTextFinder(date).matchEntireCell(true).findAll()
    .map(function (c) { return lireLigne_(sh, c.getRow()); }).filter(function (r) { return r.id && r.date === date; });
}

/** Nuit : reconstruit tous les jours à venir et récents depuis l'onglet Reservations (corrige toute dérive). */
function recalculerTousLesJours_() {
  const toutes = lireTout_(T.RESA);
  const parDate = {};
  const min = ajouterJours_(aujourdhui_(), -30);
  toutes.forEach(function (r) { if (r.date >= min) (parDate[r.date] = parDate[r.date] || []).push(r); });
  // Jours déjà précalculés mais vidés entre-temps
  lireTout_(T.JOURS).forEach(function (j) { if (j.date >= min && !parDate[j.date]) parDate[j.date] = []; });
  Object.keys(parDate).forEach(function (d) { majJour_(d, parDate[d]); });
}

/* =============================== Garde-fous =============================== */

/** Limites des formulaires publics : champ piège, plafond horaire global, alerte mail en cas d'abus. */
function limitePublique_(nom, p) {
  if (p && p.site) { journal_('public', 'robot', '', nom); throw err_('Demande refusée.'); }
  const cache = CacheService.getScriptCache();
  const cle = 'pub:' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHH');
  const n = Number(cache.get(cle) || 0) + 1;
  cache.put(cle, String(n), 3700);
  const max = entierReglage_('limite_publique_heure') || 60;
  if (n > max) {
    if (n === max + 1) {
      journal_('public', 'abus', '', nom + ' : plus de ' + max + ' demandes en une heure');
      alerte_('abus', 'Réservations du bistrot : trop de demandes publiques',
        'Bonjour,\n\nLe module a reçu plus de ' + max + ' demandes publiques (connexion, réservation en ligne) en une heure. Les suivantes sont refusées jusqu\'à l\'heure prochaine.\n\nSi ce n\'est pas normal (robot), rien d\'autre à faire : la protection fonctionne. Si c\'est normal (forte affluence), augmentez le réglage « limite_publique_heure ».\n\nLe module de réservation');
    }
    throw err_('Trop de demandes en ce moment. Réessayez dans quelques minutes.');
  }
}

function limiteCle_(cle, max, secondes, message) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('lim:' + cle) || 0) + 1;
  cache.put('lim:' + cle, String(n), secondes);
  if (n > max) throw err_(message);
}

/** Alerte mail : seulement pour les vraies pannes, une fois par jour et par type au maximum. */
function alerte_(type, sujet, corps) {
  try {
    const cle = 'ALERTE_' + type;
    const jour = aujourdhui_();
    if (prop_(cle) === jour) return;
    propSet_(cle, jour);
    const dest = reglages_().alerte_mail || Session.getEffectiveUser().getEmail();
    envoyerMail_(dest, sujet, corps, false);
  } catch (e) { console.error('Alerte impossible : ' + e); }
}

/* =============================== Sauvegardes, purge, nettoyage =============================== */

/* Fichiers Drive : API Drive v3 limitée aux fichiers créés par le module (portée drive.file). */
function dossierSauvegardes_() {
  const id = prop_('DOSSIER_SAUVEGARDES');
  if (id) {
    try { const f = Drive.Files.get(id, { fields: 'id,trashed' }); if (!f.trashed) return id; } catch (e) { /* recréé ci-dessous */ }
  }
  const d = Drive.Files.create({ name: 'Sauvegardes réservations bistrot – ' + (prop_('ENV') || '?').toUpperCase(), mimeType: 'application/vnd.google-apps.folder' });
  propSet_('DOSSIER_SAUVEGARDES', d.id);
  return d.id;
}

function listerSauvegardes_() {
  const out = [];
  let page = null;
  do {
    const r = Drive.Files.list({ q: "'" + dossierSauvegardes_() + "' in parents and trashed = false", fields: 'nextPageToken,files(id,name,createdTime,size)', pageSize: 200, pageToken: page });
    (r.files || []).forEach(function (f) { if (/^sauvegarde-/.test(f.name)) out.push(f); });
    page = r.nextPageToken;
  } while (page);
  return out;
}

function lireFichier_(id) {
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media',
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('lecture du fichier impossible (' + r.getResponseCode() + ')');
  return r.getContentText('UTF-8');
}

/** Sauvegarde complète des onglets de données dans un fichier JSON (dossier dédié), relue pour contrôle, puis ménage au-delà de N jours. */
function sauvegarder_(motif) {
  const ss = classeur_();
  const s = { module: 'reservations-bistrot', env: prop_('ENV'), version: VERSION, le: maintenant_(), motif: motif, onglets: {} };
  Object.keys(COLS).forEach(function (nom) {
    if (nom === T.SESSIONS) return;
    const sh = ss.getSheetByName(nom);
    const n = sh ? sh.getLastRow() : 0;
    s.onglets[nom] = n > 1 ? sh.getRange(2, 1, n - 1, COLS[nom].length).getDisplayValues().map(function (l) { return l.map(lireCellule_); }) : [];
  });
  const nomFichier = 'sauvegarde-' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd-HHmm') + '-' + motif + '.json';
  const f = Drive.Files.create({ name: nomFichier, parents: [dossierSauvegardes_()], mimeType: 'application/json' },
    Utilities.newBlob(JSON.stringify(s), 'application/json', nomFichier));
  const relu = JSON.parse(lireFichier_(f.id));
  if (!relu.onglets || Object.keys(relu.onglets).length !== Object.keys(s.onglets).length) throw new Error('sauvegarde illisible après écriture');
  const limite = Date.now() - entierReglage_('conservation_sauvegardes_jours') * 86400000;
  listerSauvegardes_().forEach(function (x) {
    if (new Date(x.createdTime).getTime() < limite) Drive.Files.update({ trashed: true }, x.id);
  });
  return { id: f.id, name: nomFichier };
}

function executerEffacements_() {
  const auj = aujourdhui_();
  lireTout_(T.EFFACEMENTS).filter(function (e) { return e.statut === 'prevu' && e.execution_prevue <= auj; }).forEach(function (e) {
    const dates = {};
    e.ids_resa.split(',').forEach(function (id) { const r = lireResa_(id); if (r) { anonymiser_(r); dates[r.date] = 1; } });
    ecrireCellules_(onglet_(T.EFFACEMENTS), e._ligne, COLS.Effacements, { statut: 'fait', fait_le: maintenant_(), cible: '(effacé)' });
    journal_('nuit', 'effacement_fait', e.id, Object.keys(dates).length + ' jour(s)');
  });
}

/** Anonymisation après N ans ; mention d'allergie effacée après le jour du service. */
function purgeRgpd_() {
  const auj = aujourdhui_();
  const limite = ajouterJours_(auj, -Math.round(365.25 * entierReglage_('conservation_resa_ans')));
  let nAno = 0, nAll = 0;
  lireTout_(T.RESA).forEach(function (r) {
    if (!r.anonymise_le && r.date < limite) { anonymiser_(r); nAno++; }
    else if (r.allergie && r.date < auj) { r.allergie = ''; ecrireResa_(r); nAll++; }
  });
  if (nAno || nAll) journal_('nuit', 'purge_rgpd', '', nAno + ' anonymisée(s), ' + nAll + ' allergie(s) effacée(s)');
}

function anonymiser_(r) {
  Object.assign(r, { nom: 'Anonyme', telephone: '', tel_chiffres: '', email: '', allergie: '', note: '', jeton_annulation: '', refus_actus: '',
    effacement_prevu: '', anonymise_le: maintenant_() });
  ecrireResa_(r);
}

/** Sessions expirées et journal au-delà de la durée de conservation. */
function nettoyer_() {
  const now = Date.now();
  lireTout_(T.SESSIONS).reverse().forEach(function (s) { if (Number(s.expire) < now) onglet_(T.SESSIONS).deleteRow(s._ligne); });
  const mois = entierReglage_('conservation_journal_mois');
  const limite = Utilities.formatDate(new Date(now - mois * 30.44 * 86400000), TZ, 'yyyy-MM-dd');
  const sh = onglet_(T.JOURNAL);
  const n = sh.getLastRow();
  if (n < 2) return;
  const dates = sh.getRange(2, 1, n - 1, 1).getDisplayValues();
  let k = 0;
  while (k < dates.length && lireCellule_(dates[k][0]).slice(0, 10) < limite) k++;
  if (k > 0) sh.deleteRows(2, k);
}

/** Trace des messages du formulaire (sans leur texte) effacée au-delà de la durée réglée. */
function purgerMessages_() {
  const sh = onglet_(T.MESSAGES);
  const n = sh.getLastRow();
  if (n < 2) return;
  const limite = Utilities.formatDate(new Date(Date.now() - entierReglage_('contact_conservation_jours') * 86400000), TZ, 'yyyy-MM-dd');
  const dates = sh.getRange(2, 1, n - 1, 1).getDisplayValues();
  let k = 0;
  while (k < dates.length && lireCellule_(dates[k][0]).slice(0, 10) < limite) k++;
  if (k > 0) sh.deleteRows(2, k);
}

/* =============================== Contrôles d'accès =============================== */

function verifierAppareil_(jeton) {
  if (typeof jeton !== 'string' || !/^[a-f0-9]{64}$/.test(jeton)) return null;
  const h = hash_(jeton);
  const cache = CacheService.getScriptCache();
  const c = cache.get('app:' + h);
  if (c) return c === '-' ? null : JSON.parse(c);
  const a = lireTout_(T.APPAREILS).filter(function (x) { return x.jeton_hash === h && x.actif === 'oui'; })[0];
  const o = a ? { hash: h, nom: a.nom } : null;
  cache.put('app:' + h, o ? JSON.stringify(o) : '-', 300);
  return o;
}

function verifierSession_(jeton) {
  if (typeof jeton !== 'string' || !/^[a-f0-9]{64}$/.test(jeton)) return null;
  const h = hash_(jeton);
  const cache = CacheService.getScriptCache();
  let o = null;
  const c = cache.get('ses:' + h);
  if (c) o = JSON.parse(c);
  else {
    const s = lireTout_(T.SESSIONS).filter(function (x) { return x.jeton_hash === h; })[0];
    if (s) o = { email: s.email, expire: Number(s.expire) };
  }
  if (!o || o.expire < Date.now()) return null;
  const pa = patronActif_(o.email);
  if (!pa) return null;
  cache.put('ses:' + h, JSON.stringify(o), 21600);
  return { hash: h, email: o.email, nom: pa.nom };
}

function supprimerSession_(h) {
  CacheService.getScriptCache().remove('ses:' + h);
  const s = lireTout_(T.SESSIONS).filter(function (x) { return x.jeton_hash === h; })[0];
  if (s) onglet_(T.SESSIONS).deleteRow(s._ligne);
}

function patronActif_(email) {
  const cache = CacheService.getScriptCache();
  let liste = cache.get('patrons');
  if (liste) liste = JSON.parse(liste);
  else {
    liste = lireTout_(T.ADMINS).filter(function (a) { return a.actif === 'oui'; }).map(function (a) { return { email: a.email, nom: a.nom }; });
    cache.put('patrons', JSON.stringify(liste), 600);
  }
  return liste.filter(function (a) { return a.email === email; })[0] || null;
}

/* =============================== Mails =============================== */

/**
 * Envoi par l'API Gmail (autorisation « envoyer uniquement », sans lecture de la boîte).
 * Mail client (pourClient = true) : refusé tant que l'alias n'est pas déclaré configuré, pour que « bbvpro » n'apparaisse jamais.
 */
function envoyerMail_(a, sujet, corps, pourClient, opt) {
  opt = opt || {};
  const g = reglages_();
  const alias = g.alias_ok === 'oui' && !!g.expediteur;
  if (pourClient && !alias) throw new Error('alias reservations@ non configuré : mail client non envoyé');
  const nomUtf8 = function (n) { return '=?UTF-8?B?' + Utilities.base64Encode(n, Utilities.Charset.UTF_8) + '?='; };
  // Nom affiché propre à un usage (ex. formulaire de contact) : adresse du compte d'hébergement, seul ce mail change, aucun réglage Gmail touché.
  const from = opt.nom ? nomUtf8(opt.nom) + ' <' + (alias ? g.expediteur : Session.getEffectiveUser().getEmail()) + '>'
    : (alias ? nomUtf8(g.nom_expediteur) + ' <' + g.expediteur + '>' : '');
  const lignes = [];
  if (from) lignes.push('From: ' + from);
  // « Répondre à » : le visiteur (formulaire), sinon pour un client la boîte du bistrot (réglage repondre_a_clients).
  const repondre = opt.replyTo || (pourClient ? (g.repondre_a_clients || g.expediteur) : '');
  if (repondre) lignes.push('Reply-To: ' + repondre);
  lignes.push('To: ' + a, 'Subject: =?UTF-8?B?' + Utilities.base64Encode(sujet, Utilities.Charset.UTF_8) + '?=', 'MIME-Version: 1.0');
  const texte = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', Utilities.base64Encode(corps, Utilities.Charset.UTF_8)];
  if (opt.pj) {
    const b = 'bds' + Utilities.getUuid().replace(/-/g, '');
    lignes.push('Content-Type: multipart/mixed; boundary="' + b + '"', '', '--' + b);
    Array.prototype.push.apply(lignes, texte);
    lignes.push('--' + b, 'Content-Type: application/pdf; name="' + opt.pj.nom + '"', 'Content-Disposition: attachment; filename="' + opt.pj.nom + '"',
      'Content-Transfer-Encoding: base64', '', opt.pj.b64.replace(/(.{76})/g, '$1\r\n'), '--' + b + '--');
  } else Array.prototype.push.apply(lignes, texte);
  const raw = Utilities.base64EncodeWebSafe(lignes.join('\r\n'), Utilities.Charset.UTF_8);
  Gmail.Users.Messages.send({ raw: raw }, 'me');
}

/* =============================== Installation =============================== */

function installer_() {
  const ss = classeur_();
  ss.setSpreadsheetTimeZone(TZ);
  Object.keys(COLS).forEach(function (nom) {
    let sh = ss.getSheetByName(nom);
    const nouveau = !sh;
    if (!sh) sh = ss.insertSheet(nom);
    sh.getRange(1, 1, 1, COLS[nom].length).setValues([COLS[nom]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (nouveau && nom === T.BOISSONS) preremplirBoissons_(sh);
  });
  const f1 = ss.getSheetByName('Feuille 1') || ss.getSheetByName('Sheet1');
  if (f1 && f1.getLastRow() === 0) ss.deleteSheet(f1);
  const existants = lireReglagesBruts_();
  Object.keys(REGLAGES).forEach(function (k) { if (!(k in existants)) ajouterLigne_(T.REGLAGES, { cle: k, valeur: REGLAGES[k][0], description: REGLAGES[k][2] }); });
  // Premier patron : le propriétaire du compte, si la liste est vide.
  if (!lireTout_(T.ADMINS).length) {
    ajouterLigne_(T.ADMINS, { email: Session.getEffectiveUser().getEmail().toLowerCase(), nom: 'Compte BBV', actif: 'oui', ajoute_le: maintenant_(), ajoute_par: 'installation' });
  }
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'nuit'; })) {
    ScriptApp.newTrigger('nuit').timeBased().atHour(3).everyDays(1).inTimezone(TZ).create();
  }
  dossierSauvegardes_();
  CacheService.getScriptCache().removeAll(['reglages', 'patrons']);
}

/* =============================== Accès aux données =============================== */

function classeur_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('classeur lié introuvable');
  return ss;
}

function onglet_(nom) {
  const ss = classeur_();
  let sh = ss.getSheetByName(nom);
  if (!sh && COLS[nom]) {
    // Onglet ajouté par une nouvelle version : créé automatiquement, sans relancer autoriser().
    sh = ss.insertSheet(nom);
    sh.getRange(1, 1, 1, COLS[nom].length).setValues([COLS[nom]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (nom === T.BOISSONS) preremplirBoissons_(sh);
  }
  if (!sh) throw err_('Onglet « ' + nom + ' » absent : lancez autoriser() dans l\'éditeur.');
  // Colonne ajoutée par une nouvelle version (ex. « jour » de la Carte en v2.4) : en-tête complété une fois par exécution.
  ENTETES_VUS_ = ENTETES_VUS_ || {};
  if (COLS[nom] && !ENTETES_VUS_[nom]) {
    ENTETES_VUS_[nom] = true;
    const n = COLS[nom].length, tete = sh.getRange(1, 1, 1, n).getDisplayValues()[0];
    let l = n; while (l > 0 && !tete[l - 1]) l--;
    if (l < n) sh.getRange(1, l + 1, 1, n - l).setValues([COLS[nom].slice(l)]).setFontWeight('bold');
  }
  return sh;
}
var ENTETES_VUS_ = null;

function lireTout_(nom) {
  const sh = onglet_(nom);
  const n = sh.getLastRow();
  if (n < 2) return [];
  const cols = COLS[nom];
  return sh.getRange(2, 1, n - 1, cols.length).getDisplayValues().map(function (l, k) {
    const o = { _ligne: k + 2 }; cols.forEach(function (c, i) { o[c] = lireCellule_(l[i]); }); return o;
  });
}

function lireLigne_(sh, ligne) {
  const cols = COLS[sh.getName()];
  const l = sh.getRange(ligne, 1, 1, cols.length).getDisplayValues()[0];
  const o = { _ligne: ligne }; cols.forEach(function (c, i) { o[c] = lireCellule_(l[i]); });
  return o;
}

function lireResa_(id) {
  if (!id) return null;
  const sh = onglet_(T.RESA);
  const n = sh.getLastRow();
  if (n < 2) return null;
  const f = sh.getRange(2, 1, n - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  return f ? lireLigne_(sh, f.getRow()) : null;
}

function ecrireResa_(r) {
  const sh = onglet_(T.RESA);
  const ligne = r._ligne || (function () { const x = lireResa_(r.id); return x ? x._ligne : 0; })();
  if (!ligne) throw new Error('ligne de réservation introuvable : ' + r.id);
  sh.getRange(ligne, 1, 1, COLS.Reservations.length).setValues([COLS.Reservations.map(function (c) { return cellule_(r[c]); })]);
}

/** Journal des actions : heure, qui (patron ou appareil), action, réservation, détail. */
function journal_(qui, action, id, detail) {
  try { ajouterLigne_(T.JOURNAL, { horodatage: maintenant_(), qui: qui || '', action: action, id: id || '', detail: detail || '' }); }
  catch (e) { console.error('Journal : ' + e); }
}

function ajouterLigne_(nom, o) {
  onglet_(nom).appendRow(COLS[nom].map(function (c) { return cellule_(o[c]); }));
}

function ecrireCellules_(sh, ligne, cols, valeurs) {
  Object.keys(valeurs).forEach(function (c) { sh.getRange(ligne, cols.indexOf(c) + 1).setValue(cellule_(valeurs[c])); });
}

function resasDe_(cible) {
  const sh = onglet_(T.RESA);
  const n = sh.getLastRow();
  if (n < 2) return [];
  const col = COLS.Reservations.indexOf(cible.type === 'tel' ? 'tel_chiffres' : 'email') + 1;
  return sh.getRange(2, col, n - 1, 1).createTextFinder(cible.cle).matchEntireCell(true).findAll()
    .map(function (c) { return lireLigne_(sh, c.getRow()); }).filter(function (r) { return !r.anonymise_le; });
}

function cibleEffacement_(q) {
  const s = String(q || '').trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return { type: 'email', cle: s, valeur: s };
  const ch = s.replace(/\D/g, '');
  if (ch.length >= 8) return { type: 'tel', cle: ch, valeur: s };
  throw err_('Indiquez un téléphone complet ou une adresse e-mail.');
}

/* =============================== Réglages et propriétés =============================== */

function lireReglagesBruts_() {
  const o = {};
  lireTout_(T.REGLAGES).forEach(function (r) { if (r.cle) o[r.cle.trim()] = String(r.valeur).trim(); });
  return o;
}

function reglages_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('reglages');
  if (c) return JSON.parse(c);
  const o = {};
  Object.keys(REGLAGES).forEach(function (k) { o[k] = REGLAGES[k][0]; });
  const bruts = lireReglagesBruts_();
  Object.keys(REGLAGES).forEach(function (k) {
    if (k in bruts) { try { o[k] = valeurReglage_(REGLAGES[k][1], bruts[k]); } catch (e) { /* valeur invalide : défaut gardé */ } }
  });
  cache.put('reglages', JSON.stringify(o), 600);
  return o;
}

function versionReglages_() { return prop_('REGLAGES_V') || '0'; }

function entierReglage_(k) { return Number(reglages_()[k]) || Number(REGLAGES[k][0]) || 0; }

/** Ce dont l'écran a besoin (clés courtes). */
function reglagesEcran_() {
  const g = reglages_();
  return { ci: Number(g.capacite_interieur), ct: Number(g.capacite_terrasse), to: g.terrasse_ouverte === 'oui', jo: g.jours_ouverts,
    fe: g.fermetures, md: g.midi_debut, mf: g.midi_fin, sd: g.soir_debut, sm: g.soir_fin_manger, sb: g.soir_fin_boire,
    da: Number(g.delai_absent_min) };
}

function valeurReglage_(type, v) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  switch (type) {
    case 'entier': if (!/^\d{1,5}$/.test(s)) throw err_('Nombre entier attendu.'); return String(Number(s));
    case 'ouinon': if (!/^(oui|non)$/i.test(s)) throw err_('« oui » ou « non » attendu.'); return s.toLowerCase();
    case 'heure': { const m = s.match(/^(\d{1,2})\s*[:h]\s*(\d{2})$/); if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw err_('Heure attendue (ex. 12:00).'); return ('0' + m[1]).slice(-2) + ':' + m[2]; }
    case 'jours': { const j = s.split(/[^0-9]+/).filter(String); if (!j.length || j.some(function (x) { return x < 1 || x > 7; })) throw err_('Jours de 1 (lundi) à 7 (dimanche), séparés par des virgules.'); return j.join(','); }
    case 'dates': { if (!s) return ''; const d = s.split(/[\s,;]+/).filter(String); d.forEach(dateValide_); return d.sort().join(','); }
    case 'email': if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) throw err_('Adresse e-mail attendue.'); return s.toLowerCase();
    case 'prix': { const t = s.replace(/\s*€\s*$/, '').replace(',', '.'); if (!/^\d{1,4}(\.\d{1,2})?$/.test(t)) throw err_('Prix attendu (ex. 17 ou 18,5).'); return String(Number(t)); }
    default: return texte_(s, 100);
  }
}

function prop_(k) {
  if (k === 'ENV') return typeof envFixe_ === 'function' ? envFixe_() : '';
  return PropertiesService.getScriptProperties().getProperty(k);
}

/** Seule écriture autorisée dans les propriétés : une clé à la fois. */
function propSet_(k, v) { PropertiesService.getScriptProperties().setProperty(k, v); }

/* =============================== Règles métier =============================== */

function serviceDeHeure_(h) {
  if (h < '11:00') throw err_('Heure trop tôt (pas de réservation avant 11h).');
  if (h < '15:00') return 'midi';
  if (h < '17:00') throw err_('Pas de réservation entre 15h et 17h.');
  return 'soir';
}

function resume_(r) {
  return r.date + ' ' + r.heure + ' · ' + r.couverts + ' p. · ' + r.zone + ' · ' + r.venue + ' · ' + r.source;
}

/* =============================== Utilitaires =============================== */

function verrou_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw err_('Le système est occupé, réessayez dans quelques secondes.');
  try { return fn(); } finally { lock.releaseLock(); }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function err_(m, code) { const e = new Error(m); e.utilisateur = true; e.code = code; return e; }

/** Valeur écrite comme texte littéral : l'apostrophe empêche formules (= + - @) et conversions automatiques. */
function cellule_(v) { const s = v === null || v === undefined ? '' : String(v); return s === '' ? '' : "'" + s; }

function lireCellule_(v) { const s = String(v); return s.charAt(0) === "'" ? s.slice(1) : s; }

function texte_(v, max) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Texte long (message) : garde les retours à la ligne, retire le reste des caractères de contrôle et les chevrons. */
function texteLong_(v, max) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

function entier_(v, min, max, libelle) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw err_(libelle + ' : entre ' + min + ' et ' + max + '.');
  return n;
}

function choix_(v, libelle) { if (!v) throw err_(libelle + ' : choix manquant ou invalide.'); return v; }

function dateValide_(v) {
  const s = String(v || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw err_('Date invalide.');
  const p = s.split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  if (d.getUTCFullYear() !== p[0] || d.getUTCMonth() !== p[1] - 1 || d.getUTCDate() !== p[2]) throw err_('Date invalide : ' + s);
  return s;
}

function heureValide_(v) { const s = String(v || ''); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw err_('Heure invalide.'); return s; }

function ajouterJours_(ymd, n) {
  const p = ymd.split('-').map(Number);
  return Utilities.formatDate(new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)), 'UTC', 'yyyy-MM-dd');
}

function aujourdhui_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

function maintenant_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }

function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function jetonAleatoire_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase(); }
