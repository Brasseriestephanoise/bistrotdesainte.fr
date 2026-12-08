/**
 * Déployeur Réservations Bistrot – compte Google Workspace de BBV
 *
 * À coller UNE fois dans un projet Apps Script créé dans le dossier « Bistrot de Sainté – Module réservation » du Drive BBV.
 * Ensuite tout est automatique :
 *  - installer() : crée les classeurs et moteurs TEST et PROD dans le dossier, les publie, pose la surveillance (toutes les 15 min).
 *  - surveiller() : lit app/moteur/PUBLIER.json sur GitHub ; si la version demandée pour TEST ou PROD a changé, la publie
 *    (code épinglé sur un commit précis), contrôle le moteur publié, revient en arrière si le contrôle échoue.
 * Mails : seulement en cas d'échec ou quand d'anciennes versions sont à supprimer (Google bloque à 200 versions).
 */

const DEPOT = 'Brasseriestephanoise/bistrotdesainte.fr';
const CHEMIN = 'app/moteur/'; // le moteur vit dans /app/ du dépôt du site
const DOSSIER_ID = '1cT7n82OkdseL92yAGEbIIMxvo2fNRcUf';
const ENVS = ['test', 'prod'];
const VERS_GARDER = 40, VERS_SEUIL = 150;
const API = 'https://script.googleapis.com/v1/projects/';

/* ---------------- Fonctions à lancer depuis l'éditeur ---------------- */

/** 1re fonction du fichier : installation complète (une seule fois). */
function installer() {
  ENVS.forEach(function (env) { creerEnv_(env); });
  ENVS.forEach(function (env) { publier_(env, true); });
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'surveiller'; })) {
    ScriptApp.newTrigger('surveiller').timeBased().everyMinutes(15).create();
  }
  ecrireAdresses_();
  console.log('Installation terminée. Ouvrez maintenant chaque moteur (liens dans « Adresses et liens ») et lancez autoriser().');
}

/** Lancée toutes les 15 minutes : publie ce que PUBLIER.json demande, partage le dossier avec les patrons. */
function surveiller() {
  const echecs = [];
  ENVS.forEach(function (env) {
    try { publier_(env, false); } catch (e) { echecs.push(env.toUpperCase() + ' : ' + e.message); }
  });
  try { partagerAvecPatrons_(); } catch (e) { echecs.push('partage : ' + e.message); }
  if (echecs.length) alerte_('Réservations du bistrot : publication en échec',
    'Bonjour,\n\nLe Déployeur n\'a pas pu terminer :\n\n- ' + echecs.join('\n- ') +
    '\n\nLa version en ligne n\'a pas changé (ou a été remise comme avant). Demandez à Claude (conversation Moteur) de regarder.\n\nLe Déployeur');
}

/** Contrôle sans rien changer : versions publiées, adresses, nombre de versions. */
function verifier() {
  const P = PropertiesService.getScriptProperties();
  ENVS.forEach(function (env) {
    console.log(env.toUpperCase() + ' · moteur ' + P.getProperty('SCRIPT_' + env) + ' · publié : ' + P.getProperty('REF_' + env) +
      ' · version ' + P.getProperty('VERSION_' + env) + ' · ' + execUrl_(env));
  });
}

/* ---------------- Création ---------------- */

function creerEnv_(env) {
  const P = PropertiesService.getScriptProperties();
  if (P.getProperty('SCRIPT_' + env)) return;
  const dossier = DriveApp.getFolderById(DOSSIER_ID);
  let ssId = P.getProperty('SS_' + env);
  if (!ssId) {
    const ss = SpreadsheetApp.create('Réservations Bistrot – DONNÉES ' + env.toUpperCase() + (env === 'test' ? ' (copie de test, données fictives)' : ''));
    ssId = ss.getId();
    DriveApp.getFileById(ssId).moveTo(dossier);
    P.setProperty('SS_' + env, ssId);
  }
  const p = api_('post', '', { title: 'Réservations Bistrot – MOTEUR ' + env.toUpperCase(), parentId: ssId });
  P.setProperty('SCRIPT_' + env, p.scriptId);
}

/* ---------------- Publication ---------------- */

function publier_(env, force) {
  const P = PropertiesService.getScriptProperties();
  const demande = JSON.parse(github_('main', CHEMIN + 'PUBLIER.json'));
  const ref = demande[env] && demande[env].ref;
  if (!/^[0-9a-f]{40}$/.test(ref || '')) throw new Error('PUBLIER.json : commit invalide pour ' + env);
  if (!force && P.getProperty('REF_' + env) === ref) return;
  const scriptId = P.getProperty('SCRIPT_' + env);
  if (!scriptId) throw new Error('moteur ' + env + ' absent : lancer installer()');

  const code = github_(ref, CHEMIN + 'Code.gs');
  const manifeste = github_(ref, CHEMIN + 'appsscript.json');
  garde_(code);
  JSON.parse(manifeste);
  const fichiers = [
    { name: 'appsscript', type: 'JSON', source: manifeste },
    { name: 'Code', type: 'SERVER_JS', source: code },
    { name: 'Env', type: 'SERVER_JS', source: '/** Généré par le Déployeur : environnement de ce moteur. */\nfunction envFixe_() { return \'' + env + '\'; }\n' }
  ];
  plein_(scriptId);
  const avantContenu = api_('get', scriptId + '/content');
  api_('put', scriptId + '/content', { files: fichiers });
  const quand = Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm');
  const v = api_('post', scriptId + '/versions', { description: (demande[env].version || '') + ' · ' + ref.slice(0, 7) + ' · ' + quand });
  let depId = P.getProperty('DEPLOY_' + env);
  let avantVersion = null;
  const cfg = { versionNumber: v.versionNumber, manifestFileName: 'appsscript', description: env.toUpperCase() + ' ' + (demande[env].version || '') };
  if (depId) {
    avantVersion = (api_('get', scriptId + '/deployments/' + depId).deploymentConfig || {}).versionNumber;
    api_('put', scriptId + '/deployments/' + depId, { deploymentConfig: Object.assign({ scriptId: scriptId }, cfg) });
  } else {
    depId = api_('post', scriptId + '/deployments', cfg).deploymentId;
    P.setProperty('DEPLOY_' + env, depId);
  }
  // Contrôle après publication : le moteur répond avec la bonne version et le bon environnement.
  const ok = controle_(env, demande[env].version);
  if (!ok.ok && !force && avantVersion) {
    api_('put', scriptId + '/deployments/' + depId, { deploymentConfig: { scriptId: scriptId, versionNumber: avantVersion, manifestFileName: 'appsscript', description: cfg.description + ' (retour arrière)' } });
    api_('put', scriptId + '/content', { files: avantContenu.files });
    throw new Error('contrôle échoué (' + ok.m + ') : retour à la version ' + avantVersion);
  }
  P.setProperty('REF_' + env, ref);
  P.setProperty('VERSION_' + env, String(v.versionNumber));
  sauverCode_(env, demande[env].version, ref, fichiers);
  journal_(env.toUpperCase() + ' ' + (demande[env].version || '') + ' publié (commit ' + ref.slice(0, 7) + ', version Apps Script ' + v.versionNumber + ')' + (ok.ok ? '' : ' · contrôle : ' + ok.m));
  versions_(scriptId, env);
}

/** Refuse un code qui effacerait tous les réglages / toutes les clés, ou qui contiendrait une clé en clair. */
function garde_(code) {
  if (/deleteAllProperties\s*\(/.test(code) || /\.setProperties\s*\(/.test(code)) throw new Error('code refusé : écriture ou effacement de toutes les propriétés d\'un coup');
  if (/AIza[0-9A-Za-z_\-]{30}|xkeysib-[0-9a-f]{20,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}/.test(code)) throw new Error('code refusé : clé d\'API trouvée dans le code');
}

function controle_(env, version) {
  try {
    const r = UrlFetchApp.fetch(execUrl_(env), { muteHttpExceptions: true, followRedirects: true });
    const j = JSON.parse(r.getContentText());
    if (!j.ok) return { ok: false, m: 'réponse invalide' };
    if (j.r.env !== env) return { ok: false, m: 'environnement ' + j.r.env };
    if (version && j.r.version !== version) return { ok: false, m: 'version ' + j.r.version + ' au lieu de ' + version };
    return { ok: true };
  } catch (e) {
    // Avant la 1re autorisation (autoriser() pas encore lancé), le moteur ne peut pas répondre : pas un échec de publication.
    return { ok: false, m: 'pas de réponse (autoriser() lancé ?)' };
  }
}

/* ---------------- Versions (Google bloque à 200) ---------------- */

function plein_(scriptId) {
  const n = liste_(scriptId + '/versions', 'versions').length;
  if (n >= 199) throw new Error('publication impossible : ' + n + ' versions sur 200 ; supprimer les anciennes (voir le mail du Déployeur)');
}

function versions_(scriptId, env) {
  const V = liste_(scriptId + '/versions', 'versions').map(function (v) { return v.versionNumber; }).sort(function (a, b) { return b - a; });
  if (V.length <= VERS_SEUIL) return;
  const utilisees = {};
  liste_(scriptId + '/deployments', 'deployments').forEach(function (d) { const n = (d.deploymentConfig || {}).versionNumber; if (n) utilisees[n] = 1; });
  const aSupprimer = V.slice(VERS_GARDER).filter(function (n) { return !utilisees[n]; }).sort(function (a, b) { return a - b; });
  const P = PropertiesService.getScriptProperties(), jour = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
  if (!aSupprimer.length || P.getProperty('VERS_MAIL_' + env) === jour) return;
  alerte_('Réservations du bistrot : anciennes versions du moteur ' + env.toUpperCase() + ' à supprimer',
    'Bonjour,\n\nLe moteur ' + env.toUpperCase() + ' compte ' + V.length + ' versions. Google en accepte 200 au maximum ; au-delà, plus aucune publication n\'est possible.\n\n' +
    'Le code de chaque version publiée est gardé dans le dossier « Code publié » du Drive. Ces versions peuvent être supprimées : v' + aSupprimer[0] + ' à v' + aSupprimer[aSupprimer.length - 1] +
    ' (sauf celles en ligne).\n\nPour les supprimer : ouvrir https://script.google.com/home/projects/' + scriptId + '/projecthistory , cliquer la corbeille « Supprimer les versions », cocher ces versions puis « Supprimer ». Ou demander à Claude de le faire.\n\nLe Déployeur');
  P.setProperty('VERS_MAIL_' + env, jour);
}

/* ---------------- Partage limité aux patrons ---------------- */

/** Partage le dossier du module avec les patrons actifs de PROD (adresses perso), et retire ceux qui ne le sont plus. */
function partagerAvecPatrons_() {
  const ssId = PropertiesService.getScriptProperties().getProperty('SS_prod');
  if (!ssId) return;
  const sh = SpreadsheetApp.openById(ssId).getSheetByName('Patrons');
  if (!sh || sh.getLastRow() < 2) return;
  const moi = Session.getEffectiveUser().getEmail().toLowerCase();
  const actifs = {};
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getDisplayValues().forEach(function (l) {
    const e = String(l[0]).replace(/^'/, '').trim().toLowerCase();
    if (e && String(l[2]).replace(/^'/, '') === 'oui' && e !== moi) actifs[e] = 1;
  });
  const dossier = DriveApp.getFolderById(DOSSIER_ID);
  const deja = {};
  dossier.getEditors().forEach(function (u) { deja[u.getEmail().toLowerCase()] = 1; });
  Object.keys(actifs).forEach(function (e) { if (!deja[e]) { dossier.addEditor(e); journal_('Partage du dossier avec ' + e); } });
  Object.keys(deja).forEach(function (e) { if (!actifs[e] && e !== moi) { dossier.removeEditor(e); journal_('Partage retiré : ' + e); } });
}

/* ---------------- Traces dans le dossier ---------------- */

function sauverCode_(env, version, ref, fichiers) {
  const racine = sousDossier_(DriveApp.getFolderById(DOSSIER_ID), 'Code publié');
  const nom = env.toUpperCase() + ' ' + (version || '') + ' – ' + ref.slice(0, 7) + ' – ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd HHmm');
  const d = racine.createFolder(nom);
  fichiers.forEach(function (f) { d.createFile(f.name + (f.type === 'JSON' ? '.json' : '.gs'), f.source, MimeType.PLAIN_TEXT); });
}

function journal_(texte) {
  const dossier = DriveApp.getFolderById(DOSSIER_ID);
  const it = dossier.getFilesByName('Journal du Déployeur.txt');
  const ligne = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd HH:mm') + ' · ' + texte + '\n';
  if (it.hasNext()) { const f = it.next(); f.setContent(ligne + f.getBlob().getDataAsString()); }
  else dossier.createFile('Journal du Déployeur.txt', ligne, MimeType.PLAIN_TEXT);
}

/** Fichier lisible des adresses (pour Claude et pour Benjamin) : URL d'API de chaque moteur, liens vers classeurs et éditeurs. */
function ecrireAdresses_() {
  const P = PropertiesService.getScriptProperties();
  let t = 'Adresses et liens du module de réservation (écrit par le Déployeur)\n\n';
  ENVS.forEach(function (env) {
    t += env.toUpperCase() + '\n  API : ' + execUrl_(env) + '\n  Classeur : https://docs.google.com/spreadsheets/d/' + P.getProperty('SS_' + env) +
      '\n  Moteur (éditeur, pour autoriser()) : https://script.google.com/d/' + P.getProperty('SCRIPT_' + env) + '/edit\n\n';
  });
  const dossier = DriveApp.getFolderById(DOSSIER_ID);
  const it = dossier.getFilesByName('Adresses et liens.txt');
  if (it.hasNext()) it.next().setContent(t); else dossier.createFile('Adresses et liens.txt', t, MimeType.PLAIN_TEXT);
}

/* ---------------- Outils ---------------- */

function execUrl_(env) { return 'https://script.google.com/macros/s/' + PropertiesService.getScriptProperties().getProperty('DEPLOY_' + env) + '/exec'; }

function sousDossier_(parent, nom) { const it = parent.getFoldersByName(nom); return it.hasNext() ? it.next() : parent.createFolder(nom); }

function github_(ref, chemin) {
  const r = UrlFetchApp.fetch('https://raw.githubusercontent.com/' + DEPOT + '/' + ref + '/' + chemin, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('GitHub ' + r.getResponseCode() + ' pour ' + chemin + '@' + ref.slice(0, 7));
  return r.getContentText('UTF-8');
}

function api_(method, path, body) {
  const o = { method: method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch(API + path, o);
  const t = r.getContentText();
  if (r.getResponseCode() >= 300) throw new Error('API Apps Script ' + r.getResponseCode() + ' : ' + t.slice(0, 300));
  return JSON.parse(t || '{}');
}

function liste_(path, cle) {
  let t = '', out = [];
  do {
    const L = api_('get', path + '?pageSize=50' + (t ? '&pageToken=' + encodeURIComponent(t) : ''));
    out = out.concat(L[cle] || []); t = L.nextPageToken || '';
  } while (t);
  return out;
}

function alerte_(sujet, corps) {
  try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), sujet, corps); } catch (e) { console.error(e); }
}
