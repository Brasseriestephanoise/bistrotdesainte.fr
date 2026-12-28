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

const VERSION = 'v2.6.8';
const TZ = 'Europe/Paris';

const T = {
  RESA: 'Reservations', JOURS: 'Jours', APPAREILS: 'Appareils', ADMINS: 'Patrons', SESSIONS: 'Sessions',
  REGLAGES: 'Reglages', JOURNAL: 'Journal', EFFACEMENTS: 'Effacements', MESSAGES: 'Messages',
  MENUS: 'Menus', PLATS: 'Plats', DICO: 'Dico', CARTE: 'Carte', BOISSONS: 'Boissons', STORIES: 'Stories'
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
  Menus: ['date', 'statut', 'version', 'brouillon', 'publie', 'maj_le', 'maj_par', 'publie_le', 'publie_par', 'nb_publications', 'story'],
  Plats: ['cle', 'rubrique', 'nom', 'description', 'veggie', 'nb', 'dernier'],
  Dico: ['mot', 'ajoute_le', 'ajoute_par'],
  Carte: ['id', 'ordre', 'nom', 'description', 'prix', 'actif', 'rupture', 'maj_le', 'maj_par', 'jour'],
  Boissons: ['id', 'ordre', 'nom', 'detail', 'prix', 'actif', 'maj_le', 'maj_par'],
  // v2.6 : une ligne par story et par réseau ; cle = date|version du menu|réseau (unicité, B7). Aucun secret ici (photo_id et conteneur n'en sont pas).
  Stories: ['cle', 'date', 'version', 'reseau', 'etat', 'id_meta', 'conteneur', 'conteneur_le', 'photo_id', 'photo_le', 'debut', 'fin', 'qui', 'detail']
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
  boissons_note: ['Retrouvez la carte des boissons sous votre menu.', 'texte', 'Menu : note en bas de l\'encadré boissons (vide = pas de note)'],
  story_simulation: ['oui', 'ouinon', 'Story : simulation (« oui » = rien n\'est publié, journal « aurait publié »)'],
  instagram_actif: ['oui', 'ouinon', 'Story : Instagram actif (coupure d\'urgence : « non »)'],
  facebook_actif: ['non', 'ouinon', 'Story : Facebook actif (« non » par défaut en PROD ; en TEST, Facebook reste toujours en simulation)'],
  story_patrons_seuls: ['non', 'ouinon', 'Story : bouton réservé aux patrons'],
  story_rappel_actif: ['oui', 'ouinon', 'Story : rappel sur la tablette si le menu est publié mais pas la story'],
  story_rappel: ['11:30', 'heure', 'Story : heure du rappel'],
  story_debut: ['09:00', 'heure', 'Story : publication possible à partir de'],
  story_fin: ['15:00', 'heure', 'Story : publication possible jusqu\'à'],
  story_max_jour: ['3', 'entier', 'Story : nombre maximum par jour et par réseau'],
  story_ecart_min: ['10', 'entier', 'Story : minutes minimum entre deux stories sur un même réseau'],
  meta_utilisateur: ['', 'texte', 'Story : numéro de l\'utilisateur système Meta attendu pour cet environnement, tel que /me le renvoie avec sa clé (numéro propre à l\'application, relevé avec le débogueur de jetons de Meta ; ce n\'est PAS celui affiché dans les paramètres de l\'entreprise). Une clé d\'un autre utilisateur est refusée.'],
  meta_ig_id: ['', 'texte', 'Story : numéro du compte Instagram (en TEST : le compte de test)'],
  meta_page_id: ['', 'texte', 'Story : numéro de la page Facebook (PROD seulement ; ignoré en TEST)'],
  gcs_bucket: ['', 'texte', 'Story : nom du bucket Google Cloud des images (vide = pas de dépôt)'],
  gcs_compte_service: ['', 'texte', 'Story : adresse du compte de service qui dépose les images']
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
    ['messages du site', purgerMessages_],
    ['contrôles story (Meta, bucket, images)', controlesStoryNuit_]
  ];
  const echecs = [];
  etapes.forEach(function (et) {
    try { et[1](); } catch (err) { echecs.push(et[0] + ' : ' + masquer_(err && err.message ? err.message : err)); console.error(masquer_(err && err.stack ? err.stack : err)); }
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
    menuRenvoyerPdf: ['equipe', actMenuRenvoyerPdf_],
    menuHistorique: ['equipe', actMenuHistorique_],
    carteRupture: ['equipe', actCarteRupture_],
    dicoAjouter: ['equipe', actDicoAjouter_],
    carteListe: ['patron', actCarteListe_],
    carteEnregistrer: ['patron', actCarteEnregistrer_],
    boissonsListe: ['patron', actBoissonsListe_],
    boissonsEnregistrer: ['patron', actBoissonsEnregistrer_],
    storyApercu: ['equipe', actStoryApercu_],
    storyPublier: ['equipe', actStoryPublier_],
    storyVerifier: ['equipe', actStoryVerifier_],
    metaEtat: ['patron', actMetaEtat_],
    metaCle: ['patron', actMetaCle_],
    metaDeconnecter: ['patron', actMetaDeconnecter_],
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
    if (e && e.utilisateur) return { ok: false, m: masquer_(e.message), c: e.code || '' };
    console.error(masquer_(e && e.stack ? e.stack : e));
    alerte_('erreur_technique', 'Réservations du bistrot : erreur technique',
      'Bonjour,\n\nUne erreur technique est survenue sur le module de réservation (' + (prop_('ENV') || '') + ') pendant l\'action « ' +
      String(req && req.a) + ' » :\n\n' + masquer_(e && e.message ? e.message : e) +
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
    plats: platsConnus_(), dico: dicoMots_(), bo: boissonsDuMenu_(g), auj: aujourdhui_() };
  // v2.6.8 : la tablette vérifie si une publication restée sans réponse est bien arrivée (numéro tiré par la tablette)
  const pid = pidValide_(p.pid);
  if (pid) { const x = CacheService.getScriptCache().get('menupid:' + pid); res.pub = x ? JSON.parse(x) : null; }
  const ligne = ligneMenu_(d);
  if (ligne) {
    const r = lireLigne_(onglet_(T.MENUS), ligne);
    res.menu = { statut: r.statut, v: Number(r.version) || 0, m: JSON.parse(r.brouillon || r.publie || '{}'), publie: r.publie ? 1 : 0,
      publie_le: r.publie_le, publie_par: r.publie_par, maj_le: r.maj_le, maj_par: r.maj_par };
    if (r.publie) res.story = storyEtat_(d, g);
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
  const pv = pagesVersion_(p.pv), pid = pidValide_(p.pid);
  const pages = pv ? ' | pages ' + pv : ' | anciennes pages (avant v2.6.8)';
  const res = verrou_(function () {
    const sh = onglet_(T.MENUS);
    let ligne = ligneMenu_(d);
    const now = maintenant_();
    let deja = 0, version = 1;
    if (ligne) {
      const r = lireLigne_(sh, ligne);
      // v2.6.8 (4a) : même menu que celui déjà publié → ni nouvelle version, ni PDF, ni nouvelle story (rafales de « Republier »).
      if (r.publie && r.publie === JSON.stringify(m)) {
        if (r.statut !== 'publie') {
          ecrireCellules_(sh, ligne, COLS.Menus, { statut: 'publie', brouillon: r.publie, version: String((Number(r.version) || 0) + 1), maj_le: now, maj_par: ctx.qui });
          CacheService.getScriptCache().remove('mjour:' + d);
        }
        journal_(ctx.qui, 'menu_deja_publie', d, 'identique à la publication de ' + heureCourte_(r.publie_le) + ' : rien renvoyé' + pages);
        return { deja: 1, corrige: (Number(r.nb_publications) || 1) > 1, publie_le: r.publie_le, publie_par: r.publie_par, v: Number(r.version) || 0, nb: Number(r.nb_publications) || 1 };
      }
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
    journal_(ctx.qui, deja ? 'menu_republie' : 'menu_publie', d, resumeMenu_(m) + (p.bx ? ' | encadré boissons retiré faute de place' : '') + pages);
    return { corrige: deja > 0, publie_le: now, publie_par: ctx.qui, v: version, nb: deja + 1 };
  });
  const avert = [];
  res.sto = storyReseaux_(g).length ? 1 : 0;   // v2.6.8 : la tablette annonce « Prochaine étape : la story » seulement si un réseau est actif
  // v2.6 : image de la story (JPEG 1080 × 1920 fabriqué par la tablette), contrôlée et rangée avec cette version publiée (B5).
  // v2.6.8 : menu déjà publié → l'image n'est rangée que si elle manque pour la version publiée (sans PDF ni nouvelle version).
  const imgAvant = storyMenu_(d).img;
  res.story = res.deja && imgAvant ? 1 : 0;
  if (p.img && !(res.deja && imgAvant)) {
    try {
      const oct = imageStory_(p.img);
      const avant = lireLigne_(onglet_(T.MENUS), ligneMenu_(d)).story;
      const val = rangerImageStory_(d, res.nb, oct, avant);
      verrou_(function () { ecrireCellules_(onglet_(T.MENUS), ligneMenu_(d), COLS.Menus, { story: val }); });
      CacheService.getScriptCache().remove('mjour:' + d);
      res.story = 1;
      if (res.deja) { res.imgAjoutee = 1; journal_(ctx.qui, 'story_image_ajoutee', d + ' v' + res.nb, 'image de la story rangée pour le menu déjà publié' + pages); }
    } catch (e) {
      journal_(ctx.qui, 'story_image_refusee', d, e && e.utilisateur ? e.message : 'rangement impossible');
      res.avertStory = 'Image de la story refusée (' + (e && e.utilisateur ? e.message : 'rangement impossible') + ') : la story ne pourra pas être publiée pour cette version.';
    }
  }
  // v2.6.8 (point 1) : publication sans image alors qu'un réseau story est actif.
  // Pages d'avant la v2.6.8 (rien dans p.pv) : elles ne savent pas fabriquer l'image → message affiché par la tablette (avertissement).
  // Pages v2.6.8 et suivantes : elles affichent elles-mêmes la raison (image refusée ou impossible à fabriquer) → pas de second message.
  if (!p.img && !res.story && storyReseaux_(g).length) {
    res.sansImg = 1;
    journal_(ctx.qui, 'story_sans_image', d + ' v' + res.nb, pv ? 'image non fabriquée par la tablette (message affiché par la tablette)' + pages : 'appli pas à jour sur cet appareil : rechargez l\'appli' + pages);
    if (!pv) avert.push('Cette tablette n\'a pas envoyé l\'image de la story : rechargez l\'appli, puis republiez.');
  }
  // Menu déjà publié : rien d'autre, sauf si l'envoi du PDF de cette publication avait échoué (« Réessayez Publier » des anciennes pages).
  const cache = CacheService.getScriptCache();
  if (res.deja && !cache.get('menumailko:' + d)) {
    res.mail = false;
    if (!pv) avert.unshift('Ce menu était déjà publié à ' + heureCourte_(res.publie_le) + ', identique : rien n\'a été renvoyé (ni nouvelle version, ni PDF).');
    if (avert.length) res.avertissement = avert.join(' ');
    memoPid_(pid, d, res);
    return res;
  }
  memoPid_(pid, d, res);   // publié : la tablette peut le vérifier même si la réponse se perd pendant l'envoi du PDF
  // Envoi du PDF pour l'impression (après l'enregistrement : le site est à jour même si le mail échoue).
  res.mail = false;
  const dest = g.dest_menu || g.dest_autre;
  if (!dest) { cache.put('menumailko:' + d, '1', 86400); avert.unshift('Le PDF n\'a pas été envoyé : adresse « dest_menu » à régler par un patron.'); }
  else {
    try {
      if (res.deja) envoyerPdfMenu_(dest, d, pdf, g, ' (renvoi)', ', renvoyé (l\'envoi précédent avait échoué)');
      else envoyerPdfMenu_(dest, d, pdf, g, res.corrige ? ' (corrigé)' : '', res.corrige ? ', corrigé' : '');
      res.mail = true;
      cache.remove('menumailko:' + d);
      if (res.deja) journal_(ctx.qui, 'menu_pdf_renvoye', d, 'PDF renvoyé : l\'envoi de la publication de ' + heureCourte_(res.publie_le) + ' avait échoué' + pages);
    } catch (e) {
      console.error(masquer_(e && e.stack ? e.stack : e));
      cache.put('menumailko:' + d, '1', 86400);
      res.mailErr = 1;
      avert.unshift(pv ? 'Le menu est en ligne, mais le PDF n\'a pas pu être envoyé par mail : « Renvoyer le PDF » dans un moment.' : 'Le menu est en ligne, mais le PDF n\'a pas pu être envoyé par mail. Réessayez « Publier » dans un moment.');
    }
  }
  if (avert.length) res.avertissement = avert.join(' ');
  memoPid_(pid, d, res);
  return res;
}

/** v2.6.8 (4a) : renvoyer le PDF du menu publié pour le réimprimer (rien d'autre ne change : ni le site, ni la version, ni la story). */
function actMenuRenvoyerPdf_(p, ctx) {
  if (p.confirme !== true) throw err_('Confirmation manquante.');
  const d = dateValide_(p.d);
  const pdf = pdfMenu_(p.pdf);
  const ligne = ligneMenu_(d);
  const r = ligne ? lireLigne_(onglet_(T.MENUS), ligne) : null;
  if (!r || !r.publie) throw err_('Ce menu n\'est pas encore publié : utilisez « Publier ».');
  if (r.statut !== 'publie') throw err_('Le menu a été modifié depuis sa publication : republiez-le (le PDF corrigé partira avec).');
  limiteCle_('renvoipdf:' + d, 5, 3600, 'PDF déjà renvoyé 5 fois en une heure : regardez dans la boîte mail du bistrot.');
  const g = reglages_();
  const dest = g.dest_menu || g.dest_autre;
  if (!dest) throw err_('Adresse « dest_menu » à régler par un patron : le PDF ne peut pas partir.');
  try { envoyerPdfMenu_(dest, d, pdf, g, ' (renvoi)', ', renvoyé à votre demande (le menu publié n\'a pas changé)'); CacheService.getScriptCache().remove('menumailko:' + d); }
  catch (e) { console.error(masquer_(e && e.stack ? e.stack : e)); throw err_('Le PDF n\'a pas pu être envoyé par mail. Réessayez dans un moment.'); }
  journal_(ctx.qui, 'menu_pdf_renvoye', d, 'PDF renvoyé pour l\'impression (publication de ' + heureCourte_(r.publie_le) + ')' + (pagesVersion_(p.pv) ? ' | pages ' + pagesVersion_(p.pv) : ''));
  return { mail: true, le: maintenant_() };
}

function envoyerPdfMenu_(dest, d, pdf, g, suffixe, precision) {
  const jl = jourLong_(d);
  envoyerMail_(dest, 'Menu du jour – ' + jl.charAt(0).toUpperCase() + jl.slice(1) + suffixe,
    'Bonjour,\n\nVoici le menu du jour du ' + jl + precision + ', à imprimer (PDF en pièce jointe).\n\nIl est en ligne sur la page « Le midi » du site' + (d === aujourdhui_() ? '.' : ' à partir du ' + jl + '.') + '\n\nLe module de réservation',
    false, { nom: g.nom_menu, pj: { nom: 'menu-du-jour-' + d + '.pdf', b64: pdf } });
}

/** Numéro tiré par la tablette pour une publication (vérification après une réponse perdue) : 8 à 40 lettres ou chiffres. */
function pidValide_(v) { const s = String(v || ''); return /^[A-Za-z0-9]{8,40}$/.test(s) ? s : ''; }
function pagesVersion_(v) { const s = String(v || ''); return /^v\d+(\.\d+){1,3}$/.test(s) ? s : ''; }
function heureCourte_(h) { const x = String(h || '').match(/(\d{2}):(\d{2})/); return x ? x[1] + 'h' + x[2] : ''; }
function memoPid_(pid, d, res) {
  if (!pid) return;
  CacheService.getScriptCache().put('menupid:' + pid, JSON.stringify({ d: d, le: res.publie_le, nb: res.nb, deja: res.deja ? 1 : 0, story: res.story ? 1 : 0, sto: res.sto ? 1 : 0, corrige: res.corrige ? 1 : 0,
    mail: res.mail === undefined ? -1 : (res.mail ? 1 : 0) }), 21600);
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
      // v2.6 : rappel « story pas encore publiée » (heure réglable), seulement pour le menu publié du jour
      const g = reglages_();
      if (r.publie && d === aujourdhui_() && g.story_rappel_actif === 'oui' && storyReseaux_(g).length) {
        const nb = Number(r.nb_publications) || 0;
        res.sto = storyLignes_(d).some(function (l) { return Number(l.version) === nb && (l.etat === 'reussi' || l.etat === 'simule'); }) ? 1 : 0;
        res.rap = g.story_rappel;
      }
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

/* =============================== Story Instagram et Facebook (bloc 7, v2.6) =============================== */
/*
 * Consigne : claude/module-reservation/bloc-7-story-instagram.md (version du 22/12/2026, audits Sécurité acceptés).
 * - Image : JPEG 1080 × 1920 fabriqué par la tablette à la publication du menu, vérifié et rangé ici (Drive, dossier du module).
 *   La demande « publier en story » n'envoie que la date : on publie l'image rangée pour la dernière version publiée.
 * - Instagram : dépôt dans le bucket privé (compte de service sans clé, via IAM Credentials), lien signé V4 de 10 min,
 *   conteneur STORIES, image effacée dès que le conteneur est FINISHED ou en échec, puis publication.
 * - Facebook : JPEG envoyé directement (photo non publiée, sans texte) puis photo_stories ; jeton de page tiré à la volée.
 * - Clé Meta : propriétés UTILISATEUR du compte BBV, jamais ailleurs. Jetons (clé, jeton de page, jeton court du compte de
 *   service) : en-tête Authorization seulement, masqués dans tout journal, alerte, mail ou réponse (masquer_).
 * - Tous les appels Meta passent par metaAppel_, qui refuse toute adresse hors de la liste fermée B14.
 * - TEST : Facebook toujours en simulation, numéro de page ignoré ; une clé est refusée si /me n'est pas l'utilisateur attendu.
 */
const GRAPH_ = 'https://graph.facebook.com/v26.0';
/**
 * Liste fermée des autorisations Meta, propre à chaque environnement (B2 ; audit Sécurité du 22/12, constat 1).
 * TEST : Instagram seulement. Toute autorisation pages_* ou « tolérée » fait refuser la clé (et alerte la nuit) :
 * la clé PROD, qui a forcément pages_manage_posts, ne peut donc jamais entrer dans TEST, quels que soient les réglages.
 * PROD : tolérées = seulement si Meta refuse sans (B2) ; signalées au journal, pas d'alerte.
 * public_profile (TEST et PROD, décision de Benjamin du 23/12) : Meta l'ajoute d'office à toute clé d'utilisateur système et on ne peut pas la retirer.
 */
const META_LISTES_ = {
  test: { autorisees: ['public_profile', 'instagram_basic', 'instagram_content_publish'], tolerees: [] },
  prod: { autorisees: ['public_profile', 'instagram_basic', 'instagram_content_publish', 'pages_read_engagement', 'pages_show_list', 'pages_manage_posts'], tolerees: ['business_management', 'ads_read'] }
};
const STORY_NOMS_ = { ig: 'Instagram', fb: 'Facebook' };
const STORY_DUREE_LIEN_ = 600;          // lien signé : 10 minutes
const STORY_IMG_MAX_ = 8 * 1024 * 1024;

/* ---------- Secrets en mémoire : jamais écrits, masqués partout ---------- */
var SECRETS_ = [];
function secret_(s) { if (s && typeof s === 'string' && s.length >= 20 && SECRETS_.indexOf(s) < 0) SECRETS_.push(s); return s; }
/** Retire de tout texte les jetons connus de cette exécution et tout ce qui ressemble à un jeton Meta (EAA…) ou Google (ya29.…). */
function masquer_(t) {
  let s = String(t === null || t === undefined ? '' : t);
  SECRETS_.forEach(function (x) { if (x) s = s.split(x).join('[masqué]'); });
  return s.replace(/\bEAA[A-Za-z0-9]{10,}/g, '[masqué]').replace(/\bya29\.[A-Za-z0-9._\-]{10,}/g, '[masqué]');
}

function cleMeta_() { return secret_(PropertiesService.getUserProperties().getProperty('META_CLE') || ''); }
function envStory_() { return prop_('ENV') === 'prod' ? 'prod' : 'test'; }
function pageAttendue_(g) { return envStory_() === 'prod' ? String(g.meta_page_id || '').trim() : ''; }   // B12 : vide en TEST
function igAttendu_(g) { return String(g.meta_ig_id || '').trim(); }
function listeMeta_() { return META_LISTES_[envStory_()]; }
/** Seule adresse d'image acceptée pour un conteneur Instagram : lien signé de notre bucket, préfixe de l'environnement (constat 4). */
function lienImageAutorise_(g, url) {
  const bucket = String(g.gcs_bucket || '').trim();
  if (!/^[a-z0-9][a-z0-9._\-]{2,62}$/.test(bucket)) return false;
  const debut = 'https://storage.googleapis.com/' + bucket + '/' + envStory_() + '/';
  const u = String(url || '');
  return u.indexOf(debut) === 0 && /^[a-z0-9]{32}\.jpg\?X-Goog-Algorithm=GOOG4-RSA-SHA256&[A-Za-z0-9%&=._\-]+$/.test(u.slice(debut.length));
}

/* ---------- Liste fermée des appels Meta (B14) ---------- */
function metaAutorise_(methode, chemin, params) {
  const g = reglages_(), ig = igAttendu_(g), page = pageAttendue_(g);
  const p = params || {}, cles = Object.keys(p);
  const seulement = function (liste) { return cles.every(function (k) { return liste.indexOf(k) >= 0; }); };
  const lecture = methode === 'get' && seulement(['fields', 'limit', 'since']);
  let ok = false;
  if (methode === 'get' && chemin === '/me') ok = seulement(['fields']) && p.fields === 'id';
  else if (methode === 'get' && chemin === '/me/permissions') ok = cles.length === 0;
  else if (methode === 'get' && chemin === '/me/accounts') ok = seulement(['fields']) && p.fields === 'id,instagram_business_account';   // jamais access_token par cette voie
  else if (/^\d+$/.test(ig) && chemin === '/' + ig + '/media') ok = methode === 'post' && p.media_type === 'STORIES' && lienImageAutorise_(g, p.image_url) && seulement(['media_type', 'image_url']);
  else if (/^\d+$/.test(ig) && chemin === '/' + ig + '/media_publish') ok = methode === 'post' && /^\d+$/.test(String(p.creation_id || '')) && seulement(['creation_id']);
  else if (/^\d+$/.test(ig) && chemin === '/' + ig + '/content_publishing_limit') ok = lecture;
  else if (/^\d+$/.test(page) && chemin === '/' + page) ok = lecture && p.fields === 'access_token';
  else if (/^\d+$/.test(page) && chemin === '/' + page + '/photos') ok = methode === 'post' && p.published === 'false' && !!p.source && seulement(['published', 'source']);
  else if (/^\d+$/.test(page) && chemin === '/' + page + '/photo_stories') ok = methode === 'post' && /^\d+$/.test(String(p.photo_id || '')) && seulement(['photo_id']);
  else if (/^\d+$/.test(page) && chemin === '/' + page + '/stories') ok = lecture;
  else if (/^\/\d+$/.test(chemin) && chemin !== '/' + ig && chemin !== '/' + page) ok = lecture && p.fields === 'status_code';   // statut d'un conteneur Instagram
  if (!ok) throw new Error('appel Meta refusé (hors liste fermée) : ' + String(methode).toUpperCase() + ' ' + String(chemin).replace(/\d{5,}/g, '#'));
}

/** Seule porte vers Meta. Le jeton passe dans l'en-tête Authorization, jamais dans l'adresse. Aucun texte de Meta n'est recopié. */
function metaAppel_(methode, chemin, params, jeton) {
  metaAutorise_(methode, chemin, params);
  if (!jeton) throw err_('Pas de clé Meta enregistrée.');
  secret_(jeton);
  const o = { method: methode, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + jeton } };
  let url = GRAPH_ + chemin;
  if (methode === 'get') {
    const q = Object.keys(params || {}).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
    if (q) url += '?' + q;
  } else o.payload = params;   // formulaire (multipart quand il y a l'image)
  let r;
  try { r = UrlFetchApp.fetch(url, o); } catch (e) { const x = new Error('Meta injoignable'); x.incertain = true; throw x; }
  const code = r.getResponseCode();
  let corps = null;
  try { corps = JSON.parse(r.getContentText()); } catch (e) { corps = null; }
  if (code >= 200 && code < 300 && corps && !corps.error) return corps;
  const er = (corps && corps.error) || {};
  const x = new Error('Meta a refusé (HTTP ' + code + (er.code ? ', code ' + Number(er.code) : '') + (er.error_subcode ? '/' + Number(er.error_subcode) : '') + ')');
  x.meta = { http: code, code: Number(er.code) || 0, sous: Number(er.error_subcode) || 0 };
  x.incertain = code >= 500 || !corps;
  throw x;
}

/* ---------- Google Cloud Storage via le compte de service sans clé (B6) ---------- */
function gcsConfig_(g) {
  const bucket = String(g.gcs_bucket || '').trim(), sa = String(g.gcs_compte_service || '').trim();
  if (!bucket || !sa) return null;
  if (!/^[a-z0-9][a-z0-9._\-]{2,62}$/.test(bucket) || !/^[a-z0-9\-]+@[a-z0-9\-]+\.iam\.gserviceaccount\.com$/.test(sa)) throw err_('Réglages gcs_bucket / gcs_compte_service invalides.');
  return { bucket: bucket, sa: sa, prefixe: envStory_() + '/' };   // TEST n'écrit jamais dans prod/
}

function iamAppel_(sa, methode, corps) {
  const url = 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' + encodeURIComponent(sa) + ':' + methode;
  let r;
  try {
    r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(corps), muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + secret_(ScriptApp.getOAuthToken()) } });
  } catch (e) { throw new Error('Google Cloud injoignable (' + methode + ')'); }
  if (r.getResponseCode() !== 200) throw new Error('Google Cloud a refusé ' + methode + ' (HTTP ' + r.getResponseCode() + ')');
  return JSON.parse(r.getContentText());
}

/** Jeton court (10 min) du compte de service, portée stockage : traité comme une clé. */
function gcsJeton_(gcs) {
  const r = iamAppel_(gcs.sa, 'generateAccessToken', { scope: ['https://www.googleapis.com/auth/devstorage.read_write'], lifetime: STORY_DUREE_LIEN_ + 's' });
  gcs.jeton = secret_(r.accessToken);
  if (!gcs.jeton) throw new Error('jeton du compte de service absent');
  return gcs;
}

function gcsAppel_(gcs, methode, url, opt) {
  const o = Object.assign({ method: methode, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + gcs.jeton } }, opt || {});
  let r;
  try { r = UrlFetchApp.fetch(url, o); } catch (e) { throw new Error('Google Cloud Storage injoignable'); }
  return r;
}

function gcsDeposer_(gcs, nom, octets) {
  if (nom.indexOf(gcs.prefixe) !== 0) throw new Error('préfixe interdit');
  const r = gcsAppel_(gcs, 'post', 'https://storage.googleapis.com/upload/storage/v1/b/' + encodeURIComponent(gcs.bucket) + '/o?uploadType=media&name=' + encodeURIComponent(nom),
    { contentType: 'image/jpeg', payload: Utilities.newBlob(octets, 'image/jpeg', 'story.jpg') });
  if (r.getResponseCode() !== 200) throw new Error('dépôt de l\'image refusé (HTTP ' + r.getResponseCode() + ')');
}

function gcsSupprimer_(gcs, nom) {
  const r = gcsAppel_(gcs, 'delete', 'https://storage.googleapis.com/storage/v1/b/' + encodeURIComponent(gcs.bucket) + '/o/' + encodeURIComponent(nom));
  const c = r.getResponseCode();
  if (c !== 204 && c !== 200 && c !== 404) throw new Error('suppression de l\'image refusée (HTTP ' + c + ')');
}

function gcsNbObjets_(gcs) {
  const r = gcsAppel_(gcs, 'get', 'https://storage.googleapis.com/storage/v1/b/' + encodeURIComponent(gcs.bucket) + '/o?prefix=' + encodeURIComponent(gcs.prefixe) + '&maxResults=10&fields=items(name)');
  if (r.getResponseCode() !== 200) throw new Error('lecture du bucket refusée (HTTP ' + r.getResponseCode() + ')');
  return ((JSON.parse(r.getContentText() || '{}').items) || []).length;
}

function hex_(octets) { return octets.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join(''); }
function enc3986_(s) { return encodeURIComponent(s).replace(/[!'()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }); }

/** Lien signé V4 (GET, en-tête signé « host » seul), signé par signBlob du compte de service. Pas une clé, mais jamais journalisé. */
function gcsLienSigne_(gcs, nom, duree) {
  const now = new Date();
  const dt = Utilities.formatDate(now, 'UTC', 'yyyyMMdd') + 'T' + Utilities.formatDate(now, 'UTC', 'HHmmss') + 'Z';
  const portee = dt.slice(0, 8) + '/auto/storage/goog4_request';
  const chemin = '/' + gcs.bucket + '/' + nom.split('/').map(enc3986_).join('/');
  const q = { 'X-Goog-Algorithm': 'GOOG4-RSA-SHA256', 'X-Goog-Credential': gcs.sa + '/' + portee, 'X-Goog-Date': dt, 'X-Goog-Expires': String(duree), 'X-Goog-SignedHeaders': 'host' };
  const qs = Object.keys(q).sort().map(function (k) { return enc3986_(k) + '=' + enc3986_(q[k]); }).join('&');
  const canon = ['GET', chemin, qs, 'host:storage.googleapis.com', '', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const aSigner = ['GOOG4-RSA-SHA256', dt, portee, hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, canon, Utilities.Charset.UTF_8))].join('\n');
  const r = iamAppel_(gcs.sa, 'signBlob', { payload: Utilities.base64Encode(aSigner, Utilities.Charset.UTF_8) });
  const sig = hex_(Utilities.base64Decode(r.signedBlob));
  return { url: 'https://storage.googleapis.com' + chemin + '?' + qs + '&X-Goog-Signature=' + sig, expire: Utilities.formatDate(new Date(now.getTime() + duree * 1000), TZ, 'HH:mm:ss') };
}

function nomAleatoire_() {
  const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; let s = '';
  const h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8);
  for (let i = 0; i < 32; i++) s += a.charAt((h[i] & 0xff) % 36);
  return s;
}

/* ---------- Image de la story : contrôlée et rangée à la publication du menu (B5) ---------- */
function dimensionsJpeg_(o) {
  if (!((o[0] & 255) === 0xff && (o[1] & 255) === 0xd8 && (o[2] & 255) === 0xff)) return null;
  let i = 2;
  while (i + 9 < o.length) {
    if ((o[i] & 255) !== 0xff) return null;
    const m = o[i + 1] & 255, len = ((o[i + 2] & 255) << 8) + (o[i + 3] & 255);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: ((o[i + 5] & 255) << 8) + (o[i + 6] & 255), l: ((o[i + 7] & 255) << 8) + (o[i + 8] & 255) };
    i += 2 + len;
  }
  return null;
}

/** Vérifie l'image reçue avec le menu : vrai JPEG, exactement 1080 × 1920, 8 Mo maximum. Renvoie les octets ou lève une erreur. */
function imageStory_(b64) {
  let o;
  try { o = Utilities.base64Decode(String(b64)); } catch (e) { throw err_('image illisible'); }
  if (o.length > STORY_IMG_MAX_) throw err_('image trop lourde');
  const dim = dimensionsJpeg_(o);
  if (!dim) throw err_('pas un vrai JPEG');
  if (dim.l !== 1080 || dim.h !== 1920) throw err_('taille ' + dim.l + ' × ' + dim.h + ' au lieu de 1080 × 1920');
  return o;
}

function dossierStories_() {
  const id = prop_('DOSSIER_STORIES');
  if (id) { try { const f = Drive.Files.get(id, { fields: 'id,trashed' }); if (!f.trashed) return id; } catch (e) { /* recréé */ } }
  const d = Drive.Files.create({ name: 'Images story du menu – ' + envStory_().toUpperCase(), mimeType: 'application/vnd.google-apps.folder' });
  propSet_('DOSSIER_STORIES', d.id);
  return d.id;
}

/** Range l'image de la version publiée (une seule image gardée par date) ; renvoie « idFichier|version ». */
function rangerImageStory_(d, version, octets, ancien) {
  const nom = 'story-' + d + '-v' + version + '.jpg';
  const f = Drive.Files.create({ name: nom, parents: [dossierStories_()], mimeType: 'image/jpeg' }, Utilities.newBlob(octets, 'image/jpeg', nom));
  if (ancien) { try { Drive.Files.update({ trashed: true }, String(ancien).split('|')[0]); } catch (e) { /* déjà parti */ } }
  return f.id + '|' + version;
}

function lireOctets_(id) {
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media',
    { headers: { Authorization: 'Bearer ' + secret_(ScriptApp.getOAuthToken()) }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('image de la story illisible (' + r.getResponseCode() + ')');
  return r.getContent();
}

/** Menu publié du jour : version (= nombre de publications) et image rangée pour cette version. */
function storyMenu_(d) {
  const l = ligneMenu_(d);
  if (!l) return { v: 0 };
  const r = lireLigne_(onglet_(T.MENUS), l);
  const v = r.publie ? Number(r.nb_publications) || 0 : 0;
  const s = String(r.story || '').split('|');
  return { v: v, img: s[0] && Number(s[1]) === v ? s[0] : '', modifie: r.statut === 'modifie' };
}

/* ---------- État par réseau (onglet Stories) ---------- */
function storyLignes_(d) {
  const sh = onglet_(T.STORIES);
  const n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 2, n - 1, 1).createTextFinder(d).matchEntireCell(true).findAll().map(function (c) { return lireLigne_(sh, c.getRow()); });
}

function storyLigne_(cle) {
  const sh = onglet_(T.STORIES);
  const n = sh.getLastRow();
  if (n < 2) return null;
  const f = sh.getRange(2, 1, n - 1, 1).createTextFinder(cle).matchEntireCell(true).findNext();
  return f ? lireLigne_(sh, f.getRow()) : null;
}

function storyEcrire_(ligne, valeurs) { ecrireCellules_(onglet_(T.STORIES), ligne, COLS.Stories, valeurs); }

function minutesDepuis_(horodatage) {
  if (!horodatage) return 1e9;
  const p = horodatage.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!p) return 1e9;
  const ici = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  const t = function (x) { return Date.UTC(+x[1], +x[2] - 1, +x[3], +x[4], +x[5], +x[6]); };
  return (t(ici) - t(p)) / 60000;
}

/** Réseaux concernés : Instagram si actif ; Facebook si actif, et toujours en simulation en TEST (B12). */
function storyReseaux_(g) {
  const sim = g.story_simulation !== 'non', out = [];
  if (g.instagram_actif === 'oui') out.push({ r: 'ig', sim: sim });
  if (g.facebook_actif === 'oui') out.push({ r: 'fb', sim: sim || envStory_() !== 'prod', force: envStory_() !== 'prod' });
  return out;
}

function storyEtatLigne_(x) {
  if (!x) return null;
  const o = { e: x.etat === 'en_cours' && minutesDepuis_(x.debut) >= 5 ? 'incertain' : x.etat, le: x.fin || x.debut, par: x.qui };
  if (x.id_meta) o.id = x.id_meta;
  if (x.detail) o.m = x.detail;
  return o;
}

/** Ce que l'écran Menu affiche pour la story du jour (menuLire). */
function storyEtat_(d, g) {
  const info = storyMenu_(d);
  if (!info.v) return null;
  const lignes = storyLignes_(d);
  const res = {}, reseaux = storyReseaux_(g);
  reseaux.forEach(function (x) { res[x.r] = storyEtatLigne_(lignes.filter(function (l) { return Number(l.version) === info.v && l.reseau === x.r; })[0]); });
  const anc = lignes.some(function (l) { return Number(l.version) < info.v && (l.etat === 'reussi' || l.etat === 'simule'); });
  return { v: info.v, img: info.img ? 1 : 0, mod: info.modifie ? 1 : 0, res: res, anc: anc ? 1 : 0, pat: g.story_patrons_seuls === 'oui' ? 1 : 0,
    rx: reseaux.map(function (x) { return { r: x.r, sim: x.sim ? 1 : 0, force: x.force ? 1 : 0 }; }), fen: [g.story_debut, g.story_fin] };
}

/* ---------- Actions ---------- */

/** Aperçu avant confirmation : l'image rangée côté serveur, celle qui sera vraiment publiée (A2). */
function actStoryApercu_(p, ctx) {
  const g = reglages_();
  const d = dateValide_(p.d);
  if (g.story_patrons_seuls === 'oui' && !ctx.patron) throw err_('La story est réservée aux patrons (réglage).');
  const info = storyMenu_(d);
  if (!info.v) throw err_('Publiez d\'abord le menu du jour.');
  if (!info.img) throw err_('L\'image de la story n\'a pas été rangée avec ce menu : republiez le menu depuis la tablette.');
  return { v: info.v, img: Utilities.base64Encode(lireOctets_(info.img)), rx: storyReseaux_(g).map(function (x) { return { r: x.r, sim: x.sim ? 1 : 0, force: x.force ? 1 : 0 }; }) };
}

/**
 * Publication de la story (A1-A7, B5-B9, B12). p = { d, confirme: true, r?: ['fb'] (réessai explicite d'un réseau en échec) }.
 * Pas de verrou pendant les appels Meta : on réserve l'état « en cours » sous verrou court, on appelle, on écrit le résultat.
 */
function actStoryPublier_(p, ctx) {
  if (p.confirme !== true) throw err_('Confirmation manquante.');
  const g = reglages_();
  if (g.story_patrons_seuls === 'oui' && !ctx.patron) throw err_('La story est réservée aux patrons (réglage).');
  const d = dateValide_(p.d);
  if (d !== aujourdhui_()) throw err_('La story ne se publie que pour le menu du jour.');
  const info = storyMenu_(d);
  if (!info.v) throw err_('Publiez d\'abord le menu du jour.');
  if (info.modifie) throw err_('Le menu a été modifié depuis sa publication : republiez-le avant la story.');
  if (!info.img) throw err_('L\'image de la story n\'a pas été rangée avec ce menu : republiez le menu depuis la tablette.');
  const heure = Utilities.formatDate(new Date(), TZ, 'HH:mm');
  if (heure < g.story_debut || heure >= g.story_fin) {
    alerte_('story_limites', 'Story du menu : tentative hors horaires', 'Bonjour,\n\nUne publication de story a été tentée à ' + heure + ' par « ' + ctx.qui + ' », en dehors de la plage autorisée (' + g.story_debut + '–' + g.story_fin + '). Rien n\'a été publié.\n\nLe module de réservation (' + envStory_() + ')');
    throw err_('La story se publie entre ' + g.story_debut + ' et ' + g.story_fin + '.');
  }
  const reseaux = storyReseaux_(g);
  if (!reseaux.length) throw err_('Instagram et Facebook sont tous les deux désactivés (réglages).');
  const reessai = Array.isArray(p.r) ? p.r.filter(function (r) { return r === 'ig' || r === 'fb'; }) : [];
  if (reseaux.some(function (x) { return !x.sim; }) && !cleMeta_()) throw err_('Aucune clé Meta enregistrée : un patron doit la coller dans l\'écran Instagram.');
  const out = {}, traites = [];
  let octets = null;
  const refus = [];
  reseaux.forEach(function (x) {
    if (reessai.length && reessai.indexOf(x.r) < 0) { out[x.r] = storyEtatLigne_(storyLigne_(d + '|' + info.v + '|' + x.r)); return; }
    let r;
    try { r = storyReseau_(d, info, x, ctx, g, reessai.indexOf(x.r) >= 0, function () { return octets || (octets = lireOctets_(info.img)); }); }
    catch (e) { if (!e.utilisateur) throw e; refus.push(e.message); out[x.r] = { e: 'refuse', m: e.message }; return; }   // garde-fou : l'autre réseau continue
    out[x.r] = r.etat;
    if (r.traite) traites.push(x.r);
  });
  // Tous les réseaux demandés refusés par un garde-fou : message clair à l'écran (rien n'a été tenté).
  if (refus.length && refus.length === reseaux.filter(function (x) { return !reessai.length || reessai.indexOf(x.r) >= 0; }).length) throw err_(refus[0]);
  if (traites.length) {
    CacheService.getScriptCache().remove('mjour:' + d);
    mailStory_(d, info, out, traites, ctx, octets || lireOctets_(info.img));
  }
  return { v: info.v, res: out };
}

function storyReseau_(d, info, x, ctx, g, reessai, octets) {
  const cle = d + '|' + info.v + '|' + x.r;
  // 1. Réservation sous verrou court : unicité (date + version + réseau), garde-fous, état « en cours ».
  const prep = verrou_(function () {
    let ex = storyLigne_(cle);
    if (ex) {
      if (ex.etat === 'reussi' || ex.etat === 'simule') return { fini: ex };
      if (ex.etat === 'en_cours' && minutesDepuis_(ex.debut) < 5) return { fini: ex };
      if (!reessai) return { fini: ex };            // échec ou incertain : jamais de nouvel essai automatique
    }
    if (!ex || ex.etat === 'echec') storyGardeFous_(d, x, g, ctx);
    const now = maintenant_(), avant = ex ? (ex.etat === 'en_cours' ? 'incertain' : ex.etat) : '';
    if (ex) { storyEcrire_(ex._ligne, { etat: 'en_cours', debut: now, qui: ctx.qui, detail: '' }); ex = storyLigne_(cle); ex.avant = avant; }
    else {
      ajouterLigne_(T.STORIES, { cle: cle, date: d, version: String(info.v), reseau: x.r, etat: 'en_cours', debut: now, qui: ctx.qui });
      ex = storyLigne_(cle);
    }
    return { ligne: ex };
  });
  if (prep.fini) return { etat: storyEtatLigne_(prep.fini), traite: false };
  const row = prep.ligne;
  // 2. Appels (hors verrou).
  let res;
  try {
    if (x.sim) res = storySimuler_(d, info, x, g, octets);
    else if (x.r === 'ig') res = storyInstagram_(row, g, octets);
    else res = storyFacebook_(row, g, octets);
  } catch (e) {
    res = { etat: e.incertain ? 'incertain' : 'echec', detail: messageStory_(e) };
    if (e.meta && e.meta.code === 190) alerte_('meta_cle', 'Story du menu : la clé Meta ne fonctionne plus', 'Bonjour,\n\nMeta refuse la clé enregistrée (clé révoquée ou expirée). Les stories ne peuvent plus être publiées.\n\nUn patron doit coller une nouvelle clé dans l\'écran Instagram (connexion patron).\n\nLe module de réservation (' + envStory_() + ')');
    else if (!e.incertain) alerte_('story_refus', 'Story du menu : publication refusée sur ' + STORY_NOMS_[x.r], 'Bonjour,\n\nLa story du menu du ' + jourLong_(d) + ' n\'a pas été publiée sur ' + STORY_NOMS_[x.r] + ' : ' + res.detail + '.\n\nL\'équipe peut réessayer depuis l\'écran Menu du jour. Si ça recommence, demandez à Claude (conversation Moteur) de regarder.\n\nLe module de réservation (' + envStory_() + ')');
  }
  // 3. Résultat.
  verrou_(function () {
    const v = { etat: res.etat, fin: maintenant_(), detail: res.detail || '' };
    if (res.id) v.id_meta = res.id;
    storyEcrire_(row._ligne, v);
  });
  journal_(ctx.qui, 'story_' + x.r, d + ' v' + info.v, res.etat === 'simule' ? 'SIMULATION : ' + res.detail : (x.sim ? 'SIMULATION : ' : '') + libelleEtat_(res) + (res.id ? ' (id ' + res.id + ')' : '') + (res.detail ? ' – ' + res.detail : ''));
  return { etat: storyEtatLigne_(storyLigne_(cle)), traite: true };
}

function libelleEtat_(r) { return { reussi: 'publiée', simule: 'aurait publié', echec: 'échec', incertain: 'résultat incertain' }[r.etat] || r.etat; }

/** Message court pour l'écran et le journal, sans aucun texte brut de Meta ni jeton. */
function messageStory_(e) {
  if (e && e.utilisateur) return e.message;
  if (e && e.detail) return e.detail;
  if (e && e.meta) return (e.incertain ? 'réponse de Meta incomplète' : 'refus de Meta') + ' (code ' + (e.meta.code || e.meta.http) + (e.meta.sous ? '/' + e.meta.sous : '') + ')';
  return masquer_(e && e.message ? e.message : String(e)).slice(0, 140);
}

/** B8 : 3 stories par jour au plus par réseau, 10 min minimum entre deux (réglables). Quota Instagram lu au moment de publier. */
function storyGardeFous_(d, x, g, ctx) {
  const faites = storyLignes_(d).filter(function (l) { return l.reseau === x.r && (l.etat === (x.sim ? 'simule' : 'reussi') || l.etat === 'en_cours' || l.etat === 'incertain'); });
  const max = Number(g.story_max_jour) || 3, ecart = Number(g.story_ecart_min) || 10;
  let motif = '';
  if (faites.length >= max) motif = max + ' stories par jour au maximum sur ' + STORY_NOMS_[x.r];
  else if (faites.some(function (l) { return minutesDepuis_(l.fin || l.debut) < ecart; })) motif = ecart + ' minutes minimum entre deux stories sur ' + STORY_NOMS_[x.r];
  if (motif) {
    alerte_('story_limites', 'Story du menu : tentative hors limites', 'Bonjour,\n\nUne publication de story a été refusée (' + motif + '), demandée par « ' + ctx.qui + ' ». Rien n\'a été publié.\n\nLe module de réservation (' + envStory_() + ')');
    throw err_('Refusé : ' + motif + '.');
  }
}

/** Simulation (TEST, ou PROD avant la mise en service) : aucun appel Meta. Dépôt réel dans le bucket seulement si le bucket est réglé. */
function storySimuler_(d, info, x, g, octets) {
  let detail = 'aurait publié la story sur ' + (x.r === 'ig' ? 'Instagram (compte ' + (igAttendu_(g) || 'non réglé') + ')' : 'Facebook (page ' + (pageAttendue_(g) || (x.force ? 'aucune en TEST' : 'non réglée')) + ')');
  if (x.r === 'ig') {
    const gcs = gcsConfig_(g);
    if (gcs) {
      gcsJeton_(gcs);
      const nom = gcs.prefixe + nomAleatoire_() + '.jpg';
      gcsDeposer_(gcs, nom, octets());
      try { const l = gcsLienSigne_(gcs, nom, STORY_DUREE_LIEN_); detail += ' ; image déposée (' + nom + ', lien valable jusqu\'à ' + l.expire + ') puis effacée'; }
      finally { supprimerOuAlerter_(gcs, nom); }
    } else detail += ' ; pas de dépôt (bucket non réglé)';
  }
  return { etat: 'simule', detail: detail };
}

function supprimerOuAlerter_(gcs, nom) {
  try { gcsSupprimer_(gcs, nom); }
  catch (e) {
    alerte_('bucket', 'Story du menu : image restée dans le bucket', 'Bonjour,\n\nL\'image ' + nom + ' n\'a pas pu être effacée du bucket après la story. La règle du bucket l\'effacera au bout d\'1 jour.\n\nLe module de réservation (' + envStory_() + ')');
  }
}

/** Instagram (B6, B7) : conteneur STORIES depuis le lien signé ; image effacée dès FINISHED ou échec ; conteneur réutilisé au réessai. */
function storyInstagram_(row, g, octets) {
  const ig = igAttendu_(g), cle = cleMeta_();
  if (!/^\d+$/.test(ig)) throw err_('Réglage meta_ig_id manquant.');
  let cont = row.conteneur && minutesDepuis_(row.conteneur_le) < 23 * 60 ? row.conteneur : '';
  if (cont) {
    // Réessai : où en est le conteneur déjà créé ?
    const st = statutConteneur_(cont, cle);
    if (st === 'PUBLISHED') return { etat: 'reussi', id: 'conteneur ' + cont, detail: 'publication confirmée par Meta' };
    if (st !== 'FINISHED') cont = '';
  }
  const lim = metaAppel_('get', '/' + ig + '/content_publishing_limit', { fields: 'quota_usage,config' }, cle);
  const q = (lim.data || [])[0] || {};
  if (q.config && Number(q.quota_usage) >= Number(q.config.quota_total)) throw err_('quota de publication Instagram atteint');
  if (!cont) {
    const gcs = gcsConfig_(g);
    if (!gcs) throw err_('bucket non réglé (gcs_bucket, gcs_compte_service)');
    gcsJeton_(gcs);
    const nom = gcs.prefixe + nomAleatoire_() + '.jpg';
    gcsDeposer_(gcs, nom, octets());
    let statut = '';
    try {
      const lien = gcsLienSigne_(gcs, nom, STORY_DUREE_LIEN_);
      journal_('story', 'story_image', nom, 'lien signé valable jusqu\'à ' + lien.expire);
      const c = metaAppel_('post', '/' + ig + '/media', { media_type: 'STORIES', image_url: lien.url }, cle);
      cont = String(c.id || '');
      if (!/^\d+$/.test(cont)) throw err_('Instagram n\'a pas renvoyé de conteneur');
      verrou_(function () { storyEcrire_(row._ligne, { conteneur: cont, conteneur_le: maintenant_() }); });
      statut = attendreConteneur_(cont, cle);
    } finally { supprimerOuAlerter_(gcs, nom); }   // dès FINISHED ou en échec, avant la publication
    if (statut !== 'FINISHED') throw err_('Instagram n\'a pas pu préparer l\'image (' + (statut || 'délai dépassé') + ')');
  }
  const r = metaAppel_('post', '/' + ig + '/media_publish', { creation_id: cont }, cle);
  return { etat: 'reussi', id: String(r.id || '') };
}

function statutConteneur_(cont, cle) { return String((metaAppel_('get', '/' + cont, { fields: 'status_code' }, cle) || {}).status_code || ''); }

function attendreConteneur_(cont, cle) {
  for (let i = 0; i < 15; i++) {
    const st = statutConteneur_(cont, cle);
    if (st === 'FINISHED' || st === 'ERROR' || st === 'EXPIRED' || st === 'PUBLISHED') return st;
    Utilities.sleep(2000);
  }
  return '';
}

/** Facebook (C, B3, B7) : jeton de la seule page attendue ; photo non publiée réutilisée (< 23 h) ; incertain si pas de réponse claire. */
function storyFacebook_(row, g, octets) {
  const page = pageAttendue_(g), cle = cleMeta_();
  if (!/^\d+$/.test(page)) throw err_('Réglage meta_page_id manquant (PROD seulement).');
  let jp = secret_(String((metaAppel_('get', '/' + page, { fields: 'access_token' }, cle) || {}).access_token || ''));
  if (!jp) throw err_('Meta n\'a pas donné l\'accès à la page');
  try {
    let photo = row.photo_id && minutesDepuis_(row.photo_le) < 23 * 60 ? row.photo_id : '';
    const reprise = !!photo;   // photo d'un essai précédent : Meta la refuse si elle a déjà servi à une story
    if (photo && row.avant === 'incertain') {
      const vu = storyFacebookVue_(page, jp, photo);
      if (vu) return { etat: 'reussi', id: vu, detail: 'story retrouvée sur la page (vérification)' };
    }
    if (!photo) {
      const ph = metaAppel_('post', '/' + page + '/photos', { published: 'false', source: Utilities.newBlob(octets(), 'image/jpeg', 'menu-du-jour.jpg') }, jp);
      photo = String(ph.id || '');
      if (!/^\d+$/.test(photo)) throw err_('Facebook n\'a pas renvoyé de photo');
      verrou_(function () { storyEcrire_(row._ligne, { photo_id: photo, photo_le: maintenant_() }); });
    }
    let r;
    try { r = metaAppel_('post', '/' + page + '/photo_stories', { photo_id: photo }, jp); }
    catch (e) {
      if (e.incertain) e.message = 'réponse incomplète';
      else if (reprise && e.meta && !codeAccesMeta_(e.meta.code)) {
        // Constat 3 : photo réutilisée refusée = très probablement déjà publiée (Meta refuse une photo déjà utilisée).
        const x = new Error('photo déjà utilisée');
        x.incertain = true;
        x.detail = 'incertain — probablement déjà publiée (Meta refuse la photo déjà utilisée, code ' + (e.meta.code || e.meta.http) + (e.meta.sous ? '/' + e.meta.sous : '') + ') : vérifiez sur la page Facebook';
        journal_('story', 'story_fb_photo_deja_utilisee', String(photo), 'code d\'erreur exact de Meta : HTTP ' + e.meta.http + ', code ' + (e.meta.code || '-') + ', sous-code ' + (e.meta.sous || '-'));
        throw x;
      }
      throw e;
    }
    if (!r || r.success !== true) { const x = new Error('réponse de Facebook incomplète'); x.incertain = true; throw x; }
    return { etat: 'reussi', id: String(r.post_id || '') };
  } finally { jp = null; }
}

/** Codes Meta d'accès ou de limite (clé, autorisation, cadence) : ceux-là restent un « échec », jamais « déjà publiée ». */
function codeAccesMeta_(c) { return c === 190 || c === 102 || c === 10 || c === 4 || c === 17 || c === 32 || c === 368 || c === 613 || (c >= 200 && c < 300); }

/** Vérification d'un statut « incertain » : la story est-elle apparue sur la page depuis l'essai ? */
function storyFacebookVue_(page, jp, photo) {
  // La story de l'essai est celle faite avec notre photo non publiée (media_id = photo_id) : pas de confusion avec une story plus ancienne.
  const r = metaAppel_('get', '/' + page + '/stories', { fields: 'post_id,media_id,creation_time,status' }, jp);
  const s = (r.data || []).filter(function (x) { return String(x.media_id) === String(photo); })[0];
  return s ? String(s.post_id || 'vérifiée') : '';
}

/** Vérification sur demande (bouton « Vérifier » d'un réseau incertain) : ne publie rien. */
function actStoryVerifier_(p, ctx) {
  const g = reglages_(), d = dateValide_(p.d), info = storyMenu_(d);
  const r = p.r === 'fb' ? 'fb' : 'ig';
  const row = storyLigne_(d + '|' + info.v + '|' + r);
  if (!row || (row.etat !== 'incertain' && !(row.etat === 'en_cours' && minutesDepuis_(row.debut) >= 5))) return storyEtatLigne_(row);
  const x = storyReseaux_(g).filter(function (y) { return y.r === r; })[0];
  if (!x || x.sim) return storyEtatLigne_(row);
  const cle = cleMeta_();
  let vu = '';
  if (r === 'fb' && row.photo_id) {
    let jp = secret_(String((metaAppel_('get', '/' + pageAttendue_(g), { fields: 'access_token' }, cle) || {}).access_token || ''));
    try { vu = storyFacebookVue_(pageAttendue_(g), jp, row.photo_id); } finally { jp = null; }
  } else if (r === 'ig' && row.conteneur && statutConteneur_(row.conteneur, cle) === 'PUBLISHED') vu = 'conteneur ' + row.conteneur;
  if (vu) {
    verrou_(function () { storyEcrire_(row._ligne, { etat: 'reussi', id_meta: vu, fin: maintenant_(), detail: 'retrouvée à la vérification' }); });
    journal_(ctx.qui, 'story_' + r, d + ' v' + info.v, 'vérification : story bien publiée (id ' + vu + ')');
    CacheService.getScriptCache().remove('mjour:' + d);
  } else journal_(ctx.qui, 'story_' + r, d + ' v' + info.v, 'vérification : aucune story trouvée, réessai possible');
  return storyEtatLigne_(storyLigne_(row.cle));
}

/** A7 : mail immédiat aux patrons, avec l'image, qui l'a publiée, et le résultat par réseau. */
function mailStory_(d, info, out, traites, ctx, octets) {
  try {
    const dest = lireTout_(T.ADMINS).filter(function (a) { return a.actif === 'oui'; }).map(function (a) { return a.email; }).join(', ');
    if (!dest) return;
    const sim = traites.every(function (r) { return out[r] && out[r].e === 'simule'; });
    const lignes = Object.keys(out).map(function (r) {
      const e = out[r];
      return '- ' + STORY_NOMS_[r] + ' : ' + (e ? libelleEtat_({ etat: e.e }) + (e.id ? ' (id ' + e.id + ')' : '') + (e.m ? ' – ' + e.m : '') : 'pas encore');
    });
    envoyerMail_(dest, (sim ? '[SIMULATION] ' : '') + 'Story du menu du ' + jourLong_(d) + (info.v > 1 ? ' (corrigé)' : ''),
      'Bonjour,\n\nStory du menu du ' + jourLong_(d) + ' (version ' + info.v + '), demandée par « ' + ctx.qui + ' » :\n\n' + lignes.join('\n') +
      '\n\nL\'image publiée est en pièce jointe.' + (sim ? '\n\nSIMULATION : rien n\'a été publié sur Instagram ni sur Facebook.' : '\n\nPour retirer une story : à la main dans l\'app Instagram et dans Facebook (ou Meta Business Suite).') + '\n\nLe module de réservation (' + envStory_() + ')',
      false, { nom: reglages_().nom_menu, pj: { nom: 'story-' + d + '.jpg', b64: Utilities.base64Encode(octets), type: 'image/jpeg' } });
  } catch (e) { console.error('Mail story : ' + masquer_(e && e.message)); }
}

/* ---------- Écran patron « Instagram » : clé en écriture seule, état, déconnexion (B3, B10, B12) ---------- */
function actMetaEtat_() {
  const g = reglages_(), up = PropertiesService.getUserProperties();
  const le = up.getProperty('META_CLE_LE') || '';
  const sh = onglet_(T.STORIES), n = sh.getLastRow();
  const hist = n < 2 ? [] : sh.getRange(Math.max(2, n - 19), 1, Math.min(20, n - 1), COLS.Stories.length).getDisplayValues().map(function (l) {
    const o = {}; COLS.Stories.forEach(function (c, i) { o[c] = lireCellule_(l[i]); });
    return { d: o.date, v: Number(o.version), r: o.reseau, e: o.etat, le: o.fin || o.debut, par: o.qui, id: o.id_meta, m: o.detail };
  }).reverse();
  return { env: envStory_(), cle: !!up.getProperty('META_CLE'), le: le, attendu: /^\d+$/.test(String(g.meta_utilisateur || '')) ? 1 : 0,
    ig: /^\d+$/.test(igAttendu_(g)) ? 1 : 0, page: /^\d+$/.test(pageAttendue_(g)) ? 1 : 0, gcs: gcsConfig_(g) ? 1 : 0,
    rx: storyReseaux_(g).map(function (x) { return { r: x.r, sim: x.sim ? 1 : 0, force: x.force ? 1 : 0 }; }), sim: g.story_simulation !== 'non' ? 1 : 0, hist: hist };
}

/** Enregistre la clé collée par un patron : refusée si /me n'est pas l'utilisateur système attendu, ou si elle voit trop (B12, B2). */
function actMetaCle_(p, ctx) {
  const cle = String(p.cle || '').trim();
  if (!/^[A-Za-z0-9_\-.|]{40,800}$/.test(cle)) throw err_('Ce texte ne ressemble pas à une clé Meta : copiez-la en entier depuis « Générer un token ».');
  secret_(cle);
  const g = reglages_(), attendu = String(g.meta_utilisateur || '').trim();
  if (!/^\d+$/.test(attendu)) throw err_('Réglage « meta_utilisateur » manquant (numéro de l\'utilisateur système attendu pour ' + envStory_().toUpperCase() + ') : rien n\'est enregistré.');
  let moi;
  try { moi = metaAppel_('get', '/me', { fields: 'id' }, cle); }
  catch (e) { journal_(ctx.qui, 'meta_cle_refusee', '', 'Meta ne reconnaît pas la clé'); throw err_('Meta ne reconnaît pas cette clé : rien n\'est enregistré.'); }
  if (String(moi.id) !== attendu) {
    journal_(ctx.qui, 'meta_cle_refusee', '', 'clé d\'un autre utilisateur que celui attendu pour ' + envStory_());
    throw err_('Cette clé n\'est pas celle de l\'utilisateur système attendu pour ' + envStory_().toUpperCase() + ' : rien n\'est enregistré. (Le réglage meta_utilisateur doit contenir le numéro renvoyé par Meta pour cette clé, visible dans le débogueur de jetons de Meta, et non celui des paramètres de l\'entreprise.)');
  }
  const c = controleMeta_(cle, g);
  if (c.hors.length || c.perimetre) {
    journal_(ctx.qui, 'meta_cle_refusee', '', (c.hors.length ? 'autorisations hors liste : ' + c.hors.join(', ') : '') + (c.perimetre ? ' ' + c.perimetre : ''));
    throw err_('Clé refusée : ' + (c.hors.length ? 'elle a des autorisations hors de la liste fermée de ' + envStory_().toUpperCase() + ' (' + c.hors.join(', ') + ')' : c.perimetre) + '. Rien n\'est enregistré.');
  }
  const up = PropertiesService.getUserProperties();
  up.setProperty('META_CLE', cle);
  up.setProperty('META_CLE_LE', maintenant_());
  journal_(ctx.qui, 'meta_cle', '', 'clé enregistrée (utilisateur système attendu ; autorisations : ' + c.accordees.join(', ') + (c.tolerees.length ? ' ; tolérées : ' + c.tolerees.join(', ') : '') + ')');
  return actMetaEtat_();
}

function actMetaDeconnecter_(p, ctx) {
  if (p.confirme !== true) throw err_('Confirmation manquante.');
  const up = PropertiesService.getUserProperties();
  up.deleteProperty('META_CLE');
  up.deleteProperty('META_CLE_LE');
  journal_(ctx.qui, 'meta_deconnexion', '', 'clé Meta effacée (Instagram et Facebook déconnectés)');
  return actMetaEtat_();
}

/** C1 + périmètre (B2) : autorisations dans la liste fermée de l'environnement ; la clé ne voit que la page attendue (aucune en TEST) et le compte Instagram attendu. */
function controleMeta_(cle, g) {
  const perms = metaAppel_('get', '/me/permissions', {}, cle);
  const accordees = (perms.data || []).filter(function (x) { return x.status === 'granted'; }).map(function (x) { return String(x.permission); });
  const L = listeMeta_();
  const hors = accordees.filter(function (x) { return L.autorisees.indexOf(x) < 0 && L.tolerees.indexOf(x) < 0; });
  const tolerees = accordees.filter(function (x) { return L.tolerees.indexOf(x) >= 0; });
  const page = pageAttendue_(g), ig = igAttendu_(g);
  // Sans pages_show_list la clé ne peut pas lister de page : rien à compter (noté au journal).
  const listable = accordees.indexOf('pages_show_list') >= 0;
  const pages = listable ? (metaAppel_('get', '/me/accounts', { fields: 'id,instagram_business_account' }, cle).data || []) : [];
  const autres = pages.filter(function (x) { return String(x.id) !== page; }).length;
  const igAutres = pages.filter(function (x) { return x.instagram_business_account && String(x.instagram_business_account.id) !== ig; }).length;
  let perimetre = '';
  if (autres) perimetre = 'elle voit ' + autres + ' page(s) Facebook en plus de celle attendue' + (envStory_() === 'test' ? ' (aucune page attendue en TEST)' : '');
  if (igAutres) perimetre += (perimetre ? ' ; ' : '') + 'elle voit un autre compte Instagram que celui attendu';
  return { accordees: accordees, hors: hors, tolerees: tolerees, perimetre: perimetre, listable: listable };
}

/** Nuit : C1 (autorisations), périmètre, C2 (clé à changer), bucket vide, images anciennes. */
function controlesStoryNuit_() {
  const g = reglages_(), cle = cleMeta_(), env = envStory_();
  // Constat 5 : clé absente alors qu'un réseau publierait pour de vrai (souvent : tâche de nuit ou autoriser() lancés avec un autre compte que contact@bbvpro.fr).
  if (!cle && storyReseaux_(g).some(function (x) { return !x.sim; })) {
    journal_('nuit', 'meta_controle', '', 'contrôle Meta impossible : pas de clé');
    alerte_('meta_pas_de_cle', 'Story du menu : contrôle Meta impossible (pas de clé)', 'Bonjour,\n\nLe contrôle de cette nuit n\'a pas trouvé de clé Meta, alors qu\'un réseau est actif hors simulation. Les contrôles des autorisations, du périmètre et de l\'âge de la clé n\'ont pas pu se faire, et les stories ne peuvent pas être publiées.\n\nCauses possibles : la tâche de nuit tourne sous un autre compte que contact@bbvpro.fr (autoriser() relancé avec un autre compte : le relancer avec contact@bbvpro.fr), ou la clé a été déconnectée.\nCompte qui exécute la tâche : ' + Session.getEffectiveUser().getEmail() + '.\n\nLe module de réservation (' + env + ')');
  }
  if (cle) {
    let c = null;
    try {
      // Constat 1 : la clé est-elle toujours celle de l'utilisateur système attendu ?
      const moi = metaAppel_('get', '/me', { fields: 'id' }, cle);
      if (String(moi.id) !== String(g.meta_utilisateur || '').trim()) {
        alerte_('meta_utilisateur', 'Story du menu : la clé Meta n\'est pas celle de l\'utilisateur attendu', 'Bonjour,\n\nLe contrôle de cette nuit montre que la clé enregistrée n\'appartient pas à l\'utilisateur système attendu pour ' + env.toUpperCase() + ' (réglage meta_utilisateur).\n\nÀ faire : « Déconnecter » dans l\'écran Instagram, vérifier le réglage meta_utilisateur, coller la bonne clé, et prévenir Sécurité.\n\nLe module de réservation (' + env + ')');
        journal_('nuit', 'meta_controle', '', 'ANOMALIE : /me ne renvoie pas meta_utilisateur');
      }
      c = controleMeta_(cle, g);
    }
    catch (e) {
      if (e.meta && (e.meta.code === 190 || e.meta.http === 401)) alerte_('meta_cle', 'Story du menu : la clé Meta ne fonctionne plus', 'Bonjour,\n\nLe contrôle de cette nuit montre que Meta refuse la clé enregistrée (révoquée ou expirée). Un patron doit coller une nouvelle clé dans l\'écran Instagram.\n\nLe module de réservation (' + env + ')');
      else throw new Error('contrôle Meta impossible : ' + messageStory_(e));
    }
    if (c) {
      if (c.hors.length) alerte_('meta_autorisations', 'Story du menu : autorisation Meta inattendue', 'Bonjour,\n\nLa clé Meta a des autorisations hors de la liste fermée : ' + c.hors.join(', ') + '.\n\nÀ faire : révoquer la clé chez Meta (Utilisateurs système), puis « Déconnecter » dans l\'écran Instagram, et prévenir Sécurité.\n\nLe module de réservation (' + env + ')');
      if (c.perimetre) alerte_('meta_perimetre', 'Story du menu : la clé Meta voit trop de choses', 'Bonjour,\n\nContrôle de périmètre de cette nuit : ' + c.perimetre + '.\n\nÀ faire : retirer les éléments en trop à l\'utilisateur système chez Meta, ou révoquer la clé et « Déconnecter ».\n\nLe module de réservation (' + env + ')');
      journal_('nuit', 'meta_controle', '', (c.hors.length || c.perimetre ? 'ANOMALIE' : 'ok') + (c.tolerees.length ? ' (tolérées : ' + c.tolerees.join(', ') + ')' : ''));
    }
    const le = PropertiesService.getUserProperties().getProperty('META_CLE_LE') || '';
    if (le && ajouterJours_(le.slice(0, 10), 182 - 14) <= aujourdhui_()) {
      alerte_('meta_cle_age', 'Story du menu : clé Meta à changer', 'Bonjour,\n\nLa clé Meta a été posée le ' + le.slice(0, 10) + '. Elle doit être changée tous les 6 mois, donc avant le ' + ajouterJours_(le.slice(0, 10), 182) + '.\n\nÀ faire par Benjamin : générer une nouvelle clé chez Meta (même liste d\'autorisations), la coller dans l\'écran Instagram, puis révoquer l\'ancienne.\n\nLe module de réservation (' + env + ')');
    }
  }
  const gcs = gcsConfig_(g);
  if (gcs) {
    gcsJeton_(gcs);
    const n = gcsNbObjets_(gcs);
    if (n) alerte_('bucket', 'Story du menu : image restée dans le bucket', 'Bonjour,\n\nLe contrôle de cette nuit trouve ' + n + ' image(s) dans le bucket (' + gcs.prefixe + '). Elles auraient dû être effacées après la story ; la règle du bucket les effacera au bout d\'1 jour.\n\nLe module de réservation (' + env + ')');
  }
  // Images de story gardées 14 jours sur le Drive du module.
  const id = prop_('DOSSIER_STORIES');
  if (id) {
    const limite = Date.now() - 14 * 86400000;
    (Drive.Files.list({ q: "'" + id + "' in parents and trashed = false", fields: 'files(id,createdTime)', pageSize: 200 }).files || []).forEach(function (f) {
      if (new Date(f.createdTime).getTime() < limite) Drive.Files.update({ trashed: true }, f.id);
    });
  }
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
    envoyerMail_(dest, masquer_(sujet), masquer_(corps), false);
  } catch (e) { console.error('Alerte impossible : ' + masquer_(e)); }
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
    { headers: { Authorization: 'Bearer ' + secret_(ScriptApp.getOAuthToken()) }, muteHttpExceptions: true });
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
    lignes.push('--' + b, 'Content-Type: ' + (opt.pj.type || 'application/pdf') + '; name="' + opt.pj.nom + '"', 'Content-Disposition: attachment; filename="' + opt.pj.nom + '"',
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
  Object.keys(REGLAGES).forEach(function (k) { if (!(k in existants)) ajouterLigne_(T.REGLAGES, { cle: k, valeur: defautReglage_(k), description: REGLAGES[k][2] }); });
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
  try { ajouterLigne_(T.JOURNAL, { horodatage: maintenant_(), qui: masquer_(qui || ''), action: action, id: masquer_(id || ''), detail: masquer_(detail || '') }); }
  catch (e) { console.error('Journal : ' + masquer_(e)); }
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
  Object.keys(REGLAGES).forEach(function (k) { o[k] = defautReglage_(k); });
  const bruts = lireReglagesBruts_();
  Object.keys(REGLAGES).forEach(function (k) {
    if (k in bruts) { try { o[k] = valeurReglage_(REGLAGES[k][1], bruts[k]); } catch (e) { /* valeur invalide : défaut gardé */ } }
  });
  cache.put('reglages', JSON.stringify(o), 600);
  return o;
}

/** Valeur par défaut d'un réglage. « Facebook actif » : non en PROD (B13) ; oui en TEST, où Facebook est de toute façon forcé en simulation (B12). */
function defautReglage_(k) {
  if (k === 'facebook_actif') return prop_('ENV') === 'prod' ? 'non' : 'oui';
  return REGLAGES[k][0];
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
