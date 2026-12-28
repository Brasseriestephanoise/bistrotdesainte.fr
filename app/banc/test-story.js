// Banc d'essai du bloc 7 (v2.6, v2.6.1) : story Instagram + Facebook. Faux Meta, faux IAM Credentials, faux Cloud Storage.
// Vérifie en priorité les points de Sécurité : B4 (aucun jeton nulle part), B7 (unicité, photo_id réutilisé, incertain),
// B12 (TEST : Facebook forcé en simulation, clé d'un autre utilisateur refusée), B14 (liste fermée des appels Meta), B2 (périmètre).
const assert = require('assert');
const { creer, stats } = require('./gas');
let nbOk = 0;
function ok(cond, msg) { assert.ok(cond, msg); nbOk++; }

const CLE_TEST = 'EAAT' + 'k'.repeat(60) + 'TESTKEY';
const CLE_PROD = 'EAAP' + 'q'.repeat(60) + 'PRODKEY';
const JETON_PAGE = 'EAAG' + 'p'.repeat(60) + 'PAGETOKEN';
const JETON_SA = 'ya29.' + 's'.repeat(60) + 'SATOKEN';
const SECRETS = [CLE_TEST, CLE_PROD, JETON_PAGE, JETON_SA];
// Numéros fictifs : les vrais identifiants Meta sont des réglages serveur, jamais dans le dépôt (B12).
const USER_TEST = '70000000000001', USER_PROD = '70000000000002', IG_TEST = '17840000000000011', IG_PROD = '17840000000000022', PAGE = '1000000000000001';
const BUCKET = 'bucket-banc-essai', SA = 'stories-menu@projet-banc.iam.gserviceaccount.com';

// JPEG minimal avec un en-tête SOF0 (hauteur, largeur)
function jpeg(l, h) {
  const b = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0,
    0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, l >> 8, l & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9];
  return Buffer.from(b).toString('base64');
}
const IMG = jpeg(1080, 1920);
const pdf = Buffer.from('%PDF-1.4 menu').toString('base64');
const menu = { e: [{ n: 'Velouté', d: 'courge' }], p: [{ n: 'Steak de céleri', v: 1 }], s: [{ n: 'Tarte' }], fr: [] };
// v2.6.8 : une publication identique à la dernière ne crée plus de version ; chaque republication voulue change donc une description.
let nVar = 0;
const varie = () => Object.assign({}, menu, { e: [{ n: 'Velouté', d: 'courge, version ' + (++nVar) }] });

// Faux Internet : chaque test règle « scenario »
let scenario = {};
const vus = [];   // toutes les réponses de l'API du moteur, pour le contrôle de fuite
function reseau(u, o) {
  const m = (o.method || 'get').toLowerCase();
  if (u.startsWith('https://iamcredentials.googleapis.com/')) {
    if (u.endsWith(':generateAccessToken')) return { corps: { accessToken: JETON_SA, expireTime: '2026-12-23T10:10:00Z' } };
    if (u.endsWith(':signBlob')) return { corps: { keyId: 'k', signedBlob: Buffer.from('signature-du-banc').toString('base64') } };
  }
  if (u.startsWith('https://storage.googleapis.com/upload/')) return scenario.depot || { corps: { name: 'x' } };
  if (u.startsWith('https://storage.googleapis.com/storage/v1/') && m === 'delete') return { code: 204, corps: '' };
  if (u.startsWith('https://storage.googleapis.com/storage/v1/') && m === 'get') return { corps: { items: scenario.bucket || [] } };
  const g = u.match(/^https:\/\/graph\.facebook\.com\/v26\.0(\/[^?]*)(\?.*)?$/);
  if (!g) return { code: 404, corps: { error: { code: 1 } } };
  const chemin = g[1], q = g[2] || '';
  const f = scenario[m + ' ' + chemin.replace(/\d{10,}/g, (x) => (x === PAGE ? 'PAGE' : x.startsWith('1784') ? 'IG' : 'ID'))];
  if (f) return typeof f === 'function' ? f(u, o) : f;
  if (chemin === '/me') return { corps: { id: scenario.moi || USER_TEST } };
  if (chemin === '/me/permissions') return { corps: { data: (scenario.perms || ['public_profile', 'instagram_basic', 'instagram_content_publish']).map(p => ({ permission: p, status: 'granted' })) } };
  if (chemin === '/me/accounts') return { corps: { data: scenario.pages || [] } };
  return { code: 400, corps: { error: { code: 100, message: 'banc : appel non prévu ' + chemin + q } } };
}
const IG_OK = {
  'get /IG/content_publishing_limit': { corps: { data: [{ quota_usage: 1, config: { quota_total: 100 } }] } },
  'post /IG/media': { corps: { id: '17900000000000001' } },
  'get /ID': { corps: { status_code: 'FINISHED' } },
  'post /IG/media_publish': { corps: { id: '17900000000000099' } }
};

function monter(env) {
  const B = creer(env);
  B.G.reseau = reseau;
  const call = (a, p, j, s) => { const r = B.ctx.api_({ a, p, j, s, e: env }); vus.push(JSON.stringify(r)); return r; };
  B.ctx.autoriser();
  call('demanderCode', { email: 'proprietaire@exemple.fr' });
  const c = Buffer.from(stats.mails[stats.mails.length - 1].split('\r\n\r\n')[1], 'base64').toString().match(/(\d{6})/)[1];
  const S = call('connexion', { email: 'proprietaire@exemple.fr', code: c }).r.s;
  const J = call('autoriserAppareil', { nom: 'Tablette bar' }, null, S).r.j;
  const regl = (k, v) => { const r = call('reglage', { k, v }, null, S); assert.ok(r.ok, 'réglage ' + k + ' : ' + r.m); };
  const journal = (action) => B.sheets.Journal.rows.filter(l => l[2] === action);
  const alertes = () => stats.mails.filter(m => /^Subject: =\?UTF-8\?B\?/m.test(m)).map(m => Buffer.from(m.match(/^Subject: =\?UTF-8\?B\?([^?]+)\?=/m)[1], 'base64').toString());
  const oublierAlertes = () => Object.keys(B.props).filter(k => k.startsWith('ALERTE_')).forEach(k => delete B.props[k]);
  return { B, call, S, J, regl, journal, alertes, oublierAlertes };
}
// Heure de Paris simulée (aujourd'hui à HH:MM)
function aHeure(B, hhmm, jours = 0) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [h, m] = hhmm.split(':').map(Number);
  const base = new Date(p + 'T00:00:00Z');
  const decal = new Date(base.getTime() + jours * 86400000);
  const s = decal.toISOString().slice(0, 10);
  const off = new Date(s + 'T12:00:00Z').toLocaleString('en-US', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }) - 12;
  B.regler(new Date(Date.parse(s + 'T00:00:00Z') + ((h - off) * 60 + m) * 60000));
}

/* ======================= TEST (ENV = test) ======================= */
let T = monter('test');
const { B, call, S, J, regl, journal, alertes, oublierAlertes } = T;
aHeure(B, '11:00');
const auj = B.ctx.aujourdhui_();

// --- Image de la story rangée à la publication (B5)
let r = call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: Buffer.from('\x89PNG\r\n').toString('base64') }, J);
ok(r.ok && r.r.story === 0 && /pas un vrai JPEG/.test(r.r.avertStory), 'B5 : image qui n\'est pas un JPEG refusée (le menu est quand même publié)');
r = call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: jpeg(1080, 1350) }, J);
ok(r.ok && r.r.story === 0 && /1080 × 1350/.test(r.r.avertStory), 'B5 : JPEG qui n\'est pas 1080 × 1920 refusé');
ok(/trop lourde/.test(B.ctx.api_({ a: 'menuPublier', p: { d: auj, m: varie(), pdf, confirme: true, img: Buffer.alloc(8 * 1024 * 1024 + 10, 1).toString('base64') }, j: J, e: 'test' }).r.avertStory), 'B5 : image de plus de 8 Mo refusée');
ok(!call('storyPublier', { d: auj, confirme: true }, J).ok, 'pas d\'image rangée pour la version publiée : story refusée');
r = call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: IMG }, J);
ok(r.ok && r.r.story === 1 && /\|4$/.test(B.sheets.Menus.rows[1][10]), 'B5 : image rangée avec la version publiée (4e publication)');
ok(Object.values(B.fichiers).filter(f => /^story-/.test(f.name) && !f.trashed).length === 1, 'une seule image gardée par date (les anciennes à la corbeille)');

// --- Écran Menu : état ; aperçu = l'image du serveur
let st = call('menuLire', { d: auj }, J).r.story;
ok(st && st.v === 4 && st.img === 1 && st.rx.length === 2 && st.rx[0].sim === 1 && st.rx[1].r === 'fb' && st.rx[1].force === 1 && !st.res.ig && !st.res.fb, 'menuLire : story à publier, Instagram et Facebook en simulation (Facebook forcé en TEST)');
let ap = call('storyApercu', { d: auj }, J);
ok(ap.ok && ap.r.img === IMG, 'A2 : la confirmation montre l\'image rangée côté serveur');

// --- Garde-fous de base
ok(!call('storyPublier', { d: auj }, J).ok, 'confirmation obligatoire');
ok(/menu du jour/.test(call('storyPublier', { d: B.ctx.ajouterJours_(auj, 1), confirme: true }, J).m), 'story seulement pour le menu du jour');
aHeure(B, '08:30');
oublierAlertes(); const nbm0 = stats.mails.length;
ok(/entre 09:00 et 15:00/.test(call('storyPublier', { d: auj, confirme: true }, J).m) && stats.mails.length === nbm0 + 1 && /hors horaires/.test(alertes().pop()), 'B8 : hors horaires refusé, avec une alerte');
aHeure(B, '11:00');

// --- Simulation (défaut) : aucun appel réseau sans bucket, journal « aurait publié », mail aux patrons avec l'image
stats.appels.length = 0;
const nbm1 = stats.mails.length;
r = call('storyPublier', { d: auj, confirme: true }, J);
ok(r.ok && r.r.res.ig.e === 'simule' && r.r.res.fb.e === 'simule', 'simulation : « aurait publié » sur les deux réseaux');
ok(stats.appels.length === 0, 'simulation sans bucket : aucun appel à Meta ni à Google Cloud');
ok(journal('story_ig').length === 1 && /^SIMULATION : aurait publié.*pas de dépôt/.test(journal('story_ig')[0][4]) && /^SIMULATION : aurait publié la story sur Facebook \(page aucune en TEST\)/.test(journal('story_fb')[0][4]), 'A6 : journal par réseau (qui, quand, quel menu)');
ok(journal('story_ig')[0][1] === 'Tablette bar' && journal('story_ig')[0][3] === auj + ' v4', 'journal : appareil et version du menu');
const mailStory = stats.mails.slice(nbm1).find(m => /Content-Type: image\/jpeg; name="story-/.test(m));
ok(mailStory && /^To: proprietaire@exemple\.fr/m.test(mailStory) && /W1NJTVVMQVRJT05d/.test(mailStory), 'A7 : mail aux patrons avec l\'image ([SIMULATION] dans l\'objet)');
// Unicité (B7) : une 2e demande reçoit le résultat de la 1re, sans rien refaire
const lignes1 = B.sheets.Stories.rows.length, nbm2 = stats.mails.length;
r = call('storyPublier', { d: auj, confirme: true }, J);
ok(r.ok && r.r.res.ig.e === 'simule' && B.sheets.Stories.rows.length === lignes1 && stats.mails.length === nbm2, 'B7 : 2e demande = résultat de la 1re (pas de doublon, pas de mail)');
ok(call('jour', { d: auj }, J).r.mj.sto === 1, 'écran du jour : story faite, plus de rappel');

// --- Rappel (A4) et story corrigée (A5)
r = call('menuPublier', { d: auj, m: Object.assign({}, menu, { s: [{ n: 'Crumble' }] }), pdf, confirme: true, img: IMG }, J);
let mj = call('jour', { d: auj }, J).r.mj;
ok(mj.sto === 0 && mj.rap === '11:30', 'A4 : rappel 11h30 renvoyé à la tablette tant que la story de la version publiée n\'est pas faite');
st = call('menuLire', { d: auj }, J).r.story;
ok(st.v === 5 && st.anc === 1 && !st.res.ig, 'A5 : menu corrigé après la story : « story corrigée » proposée');
oublierAlertes();
ok(/10 minutes minimum/.test(call('storyPublier', { d: auj, confirme: true }, J).m), 'B8 : 10 minutes minimum entre deux stories');
aHeure(B, '11:12');
ok(call('storyPublier', { d: auj, confirme: true }, J).r.res.ig.e === 'simule', 'story corrigée publiée (simulation) après 10 min');
aHeure(B, '11:24'); call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: IMG }, J);
ok(call('storyPublier', { d: auj, confirme: true }, J).ok, '3e story du jour');
aHeure(B, '11:36'); call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: IMG }, J);
ok(/3 stories par jour/.test(call('storyPublier', { d: auj, confirme: true }, J).m), 'B8 : 3 stories par jour au maximum par réseau');
regl('story_max_jour', '9');

// --- Réservée aux patrons (A3)
regl('story_patrons_seuls', 'oui');
ok(/réservée aux patrons/.test(call('storyApercu', { d: auj }, J).m) && call('storyApercu', { d: auj }, null, S).ok, 'A3 : réglage « réservée aux patrons »');
regl('story_patrons_seuls', 'non');

// --- Clé Meta (B3, B12 couche 3, B2)
ok(call('metaEtat', {}, J).c === 'SESSION', 'écran Instagram réservé aux patrons');
ok(/meta_utilisateur/.test(call('metaCle', { cle: CLE_TEST }, null, S).m), 'clé refusée tant que l\'utilisateur attendu n\'est pas réglé');
regl('meta_utilisateur', USER_TEST); regl('meta_ig_id', IG_TEST); regl('meta_page_id', PAGE);
ok(/ressemble pas/.test(call('metaCle', { cle: 'abc' }, null, S).m), 'texte qui n\'est pas une clé refusé');
scenario = { moi: USER_PROD };
ok(/pas celle de l'utilisateur système attendu pour TEST/.test(call('metaCle', { cle: CLE_PROD }, null, S).m) && !B.userProps.META_CLE, 'B12 : clé d\'un autre utilisateur système (PROD) refusée en TEST');
scenario = { moi: USER_TEST, perms: ['instagram_basic', 'instagram_content_publish', 'pages_manage_metadata'] };
ok(/hors de la liste fermée de TEST \(pages_manage_metadata\)/.test(call('metaCle', { cle: CLE_TEST }, null, S).m) && !B.userProps.META_CLE, 'B2 : clé avec une autorisation hors liste refusée');
scenario = { moi: USER_TEST, perms: ['instagram_basic', 'instagram_content_publish', 'pages_show_list'], pages: [{ id: PAGE }] };
ok(/liste fermée de TEST \(pages_show_list\)/.test(call('metaCle', { cle: CLE_TEST }, null, S).m) && !B.userProps.META_CLE, 'B2/B12 : en TEST, une clé avec pages_show_list (qui voit une page) est refusée');
// v2.6.1, constat 1 : en TEST, seulement instagram_basic et instagram_content_publish
for (const extra of ['pages_read_engagement', 'pages_manage_posts', 'business_management', 'ads_read']) {
  scenario = { moi: USER_TEST, perms: ['instagram_basic', 'instagram_content_publish', extra] };
  ok(new RegExp('liste fermée de TEST \\(' + extra + '\\)').test(call('metaCle', { cle: CLE_TEST }, null, S).m) && !B.userProps.META_CLE, 'constat 1 : en TEST, clé avec ' + extra + ' refusée à la saisie');
}
// La clé PROD (pages_manage_posts) ne peut pas entrer dans TEST même si les réglages TEST pointent par erreur sur l'utilisateur PROD
regl('meta_utilisateur', USER_PROD);
scenario = { moi: USER_PROD, perms: ['instagram_basic', 'instagram_content_publish', 'pages_read_engagement', 'pages_manage_posts'] };
ok(/liste fermée de TEST/.test(call('metaCle', { cle: CLE_PROD }, null, S).m) && !B.userProps.META_CLE, 'constat 1 : clé PROD refusée en TEST même avec les numéros PROD réglés par erreur (sans pages_show_list)');
regl('meta_utilisateur', USER_TEST);
// v2.6.3 : public_profile acceptée (ajoutée d'office par Meta) ; rien d'autre n'entre dans la liste
scenario = { moi: USER_TEST, perms: ['public_profile', 'email', 'instagram_basic', 'instagram_content_publish'] };
ok(/liste fermée de TEST \(email\)/.test(call('metaCle', { cle: CLE_TEST }, null, S).m) && !B.userProps.META_CLE, 'v2.6.3 : email reste hors de la liste de TEST');
ok(/numéro renvoyé par Meta pour cette clé/.test((() => { regl('meta_utilisateur', '61500000000000'); scenario = { moi: USER_TEST }; const m = call('metaCle', { cle: CLE_TEST }, null, S).m; regl('meta_utilisateur', USER_TEST); return m; })()) && !B.userProps.META_CLE, 'v2.6.3 : refus /me ≠ meta_utilisateur explique quel numéro mettre');
scenario = { moi: USER_TEST };
r = call('metaCle', { cle: CLE_TEST }, null, S);
ok(r.ok, 'v2.6.3 : clé TEST avec public_profile (ajoutée d\'office par Meta) acceptée en TEST');
ok(r.ok && r.r.cle && B.userProps.META_CLE === CLE_TEST && !Object.values(B.props).includes(CLE_TEST), 'B3 : clé rangée dans les propriétés utilisateur seulement');
ok(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(r.r.le) && !JSON.stringify(r).includes(CLE_TEST), 'B3 : jamais réaffichée, seulement la date');
const appelMe = stats.appels.filter(a => a.u.includes('/me')).pop();
ok(appelMe && appelMe.o.headers.Authorization === 'Bearer ' + CLE_TEST && !/access_token/.test(appelMe.u), 'B4 : clé dans l\'en-tête Authorization, jamais dans l\'adresse');

// --- Vrai envoi Instagram sur le compte de test (5.4), Facebook toujours simulé en TEST
regl('story_simulation', 'non'); regl('facebook_actif', 'oui');
regl('gcs_bucket', BUCKET); regl('gcs_compte_service', SA);
aHeure(B, '12:00'); call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: IMG }, J);
scenario = Object.assign({}, IG_OK);
stats.appels.length = 0;
r = call('storyPublier', { d: auj, confirme: true }, J);
ok(r.ok && r.r.res.ig.e === 'reussi' && r.r.res.ig.id === '17900000000000099', 'Instagram : story publiée sur le compte de test');
ok(r.r.res.fb.e === 'simule' && !stats.appels.some(a => a.u.includes(PAGE)), 'B12 : en TEST, Facebook reste en simulation même avec « Facebook actif » et sans simulation');
const U = stats.appels.map(a => (a.o.method || 'get').toUpperCase() + ' ' + a.u);
const iDepot = U.findIndex(x => x.startsWith('POST https://storage.googleapis.com/upload/'));
const iMedia = U.findIndex(x => /\/media$/.test(x.split('?')[0]) && x.startsWith('POST'));
const iEfface = U.findIndex(x => x.startsWith('DELETE https://storage.googleapis.com/'));
const iPub = U.findIndex(x => /\/media_publish$/.test(x));
ok(iDepot >= 0 && iDepot < iMedia && iMedia < iEfface && iEfface < iPub, 'B6 : dépôt → conteneur → image effacée dès FINISHED → publication');
ok(/name=test%2F[a-z0-9]{32}\.jpg$/.test(U[iDepot]) && !U.some(x => /prod%2F|\/prod\//.test(x)), 'B6 : préfixe test/ et nom aléatoire de 32 caractères ; jamais prod/ depuis TEST');
const lien = stats.appels[iMedia].o.payload.image_url;
ok(/^https:\/\/storage\.googleapis\.com\/bucket-banc-essai\/test\/[a-z0-9]{32}\.jpg\?X-Goog-Algorithm=GOOG4-RSA-SHA256&X-Goog-Credential=stories-menu%40projet-banc\.iam\.gserviceaccount\.com%2F\d{8}%2Fauto%2Fstorage%2Fgoog4_request&X-Goog-Date=\d{8}T\d{6}Z&X-Goog-Expires=600&X-Goog-SignedHeaders=host&X-Goog-Signature=[0-9a-f]+$/.test(lien), 'B6 : lien signé V4, 10 minutes, en-tête host seul');
ok(stats.appels[iMedia].o.payload.media_type === 'STORIES' && Object.keys(stats.appels[iMedia].o.payload).length === 2, 'conteneur STORIES sans texte');
const jIm = journal('story_image').pop();
ok(jIm && /^test\/[a-z0-9]{32}\.jpg$/.test(jIm[3]) && /valable jusqu'à \d{2}:\d{2}:\d{2}$/.test(jIm[4]) && !B.sheets.Journal.rows.flat().some(c => /X-Goog-Signature/.test(c)), 'B6 : journal = nom de l\'objet et heure d\'expiration, jamais le lien');
const gat = stats.appels.find(a => a.u.endsWith(':generateAccessToken'));
ok(JSON.parse(gat.o.payload).lifetime === '600s' && JSON.parse(gat.o.payload).scope[0] === 'https://www.googleapis.com/auth/devstorage.read_write', 'B6 : jeton court du compte de service, 10 minutes, portée stockage');
ok(stats.appels.filter(a => a.u.startsWith('https://storage.googleapis.com/')).every(a => a.o.headers.Authorization === 'Bearer ' + JETON_SA), 'B6 : tout le travail sur le bucket fait par le compte de service');

// Conteneur en échec : image effacée quand même, échec, alerte, jamais de nouvel essai automatique
aHeure(B, '12:15'); call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: IMG }, J);
scenario = Object.assign({}, IG_OK, { 'get /ID': { corps: { status_code: 'ERROR' } } });
oublierAlertes(); stats.appels.length = 0;
r = call('storyPublier', { d: auj, confirme: true }, J);
ok(r.r.res.ig.e === 'echec' && stats.appels.some(a => (a.o.method || '') === 'delete') && !stats.appels.some(a => a.u.endsWith('/media_publish')), 'B6 : conteneur en échec → image effacée, rien publié');
ok(alertes().some(t => /refusée sur Instagram/.test(t)), 'B9 : alerte « publication refusée »');
stats.appels.length = 0;
r = call('storyPublier', { d: auj, confirme: true }, J);
ok(r.r.res.ig.e === 'echec' && stats.appels.length === 0, 'B7 : pas de nouvel essai sans demande explicite');
scenario = Object.assign({}, IG_OK);
aHeure(B, '12:30');
r = call('storyPublier', { d: auj, confirme: true, r: ['ig'] }, J);
ok(r.r.res.ig.e === 'reussi' && r.r.res.fb.e === 'simule', 'B7 : « réessayer » sur le seul réseau en échec');

// Publication sans réponse claire → « incertain » ; le réessai vérifie le conteneur et ne republie pas
aHeure(B, '12:45'); call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: IMG }, J);
scenario = Object.assign({}, IG_OK, { 'post /IG/media_publish': { exception: 'Timeout' } });
r = call('storyPublier', { d: auj, confirme: true }, J);
ok(r.r.res.ig.e === 'incertain', 'B7 : pas de réponse claire → « incertain », pas « échec »');
scenario = Object.assign({}, IG_OK, { 'get /ID': { corps: { status_code: 'PUBLISHED' } } });
stats.appels.length = 0;
r = call('storyPublier', { d: auj, confirme: true, r: ['ig'] }, J);
ok(r.r.res.ig.e === 'reussi' && !stats.appels.some(a => a.u.endsWith('/media_publish') || a.u.includes('storage')), 'B7 : réessai d\'un incertain = vérification du conteneur, aucune 2e publication');

// Quota Instagram atteint
aHeure(B, '13:00'); call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: IMG }, J);
scenario = Object.assign({}, IG_OK, { 'get /IG/content_publishing_limit': { corps: { data: [{ quota_usage: 100, config: { quota_total: 100 } }] } } });
r = call('storyPublier', { d: auj, confirme: true }, J);
ok(r.r.res.ig.e === 'echec' && /quota/.test(r.r.res.ig.m) && !stats.appels.some(a => a.u.endsWith('/media')), 'B8 : quota Instagram lu avant de publier');

// --- Liste fermée des appels Meta (B14)
const refuse = (m, c, p) => { try { B.ctx.metaAppel_(m, c, p, CLE_TEST); return false; } catch (e) { return /hors liste fermée/.test(e.message); } };
ok(refuse('post', '/' + IG_TEST + '/feed', {}) && refuse('post', '/me/feed', { message: 'x' }) && refuse('delete', '/' + IG_TEST + '/media', {}), 'B14 : /feed et DELETE refusés');
ok(refuse('post', '/' + IG_TEST + '/media', { media_type: 'STORIES', image_url: 'https://x/y.jpg', caption: 'texte' }) && refuse('post', '/' + IG_TEST + '/media', { image_url: 'https://x/y.jpg' }), 'B14 : conteneur avec texte ou sans STORIES refusé');
ok(refuse('post', '/17841400000000999/media', { media_type: 'STORIES', image_url: 'https://x/y.jpg' }), 'B14 : autre compte Instagram que celui réglé refusé');
ok(refuse('get', '/' + PAGE, { fields: 'access_token' }) && refuse('post', '/' + PAGE + '/photos', { published: 'false', source: 'x' }), 'B12/B14 : en TEST, aucun appel à la page (numéro de page ignoré)');
ok(refuse('get', '/me', { fields: 'id', access_token: 'x' }) && refuse('get', '/123456789', { fields: 'access_token' }), 'B14 : paramètres hors liste refusés');
// v2.6.1, constat 4
const passe = (m, c, p) => { try { B.ctx.metaAutorise_(m, c, p); return true; } catch (e) { return false; } };
ok(refuse('get', '/me/accounts', { fields: 'id,access_token' }) && refuse('get', '/me/accounts', { fields: 'access_token' }) && refuse('get', '/me/accounts', {}) && passe('get', '/me/accounts', { fields: 'id,instagram_business_account' }), 'constat 4 : /me/accounts seulement avec fields=id,instagram_business_account');
ok(refuse('get', '/me', { fields: 'id,name' }) && refuse('get', '/me/permissions', { fields: 'permission' }) && passe('get', '/me', { fields: 'id' }) && passe('get', '/me/permissions', {}), 'constat 4 : /me (fields=id) et /me/permissions (sans paramètre) resserrés');
const lienOk = 'https://storage.googleapis.com/' + BUCKET + '/test/' + 'a1'.repeat(16) + '.jpg?X-Goog-Algorithm=GOOG4-RSA-SHA256&X-Goog-Credential=x%2Fy&X-Goog-Signature=00ff';
const media = (u) => ({ media_type: 'STORIES', image_url: u });
ok(passe('post', '/' + IG_TEST + '/media', media(lienOk)), 'constat 4 : lien signé de notre bucket (préfixe test/) accepté');
ok(refuse('post', '/' + IG_TEST + '/media', media(lienOk.replace(BUCKET, 'autre-bucket'))) && refuse('post', '/' + IG_TEST + '/media', media(lienOk.replace('/test/', '/prod/')))
  && refuse('post', '/' + IG_TEST + '/media', media('https://exemple.fr/image.jpg')) && refuse('post', '/' + IG_TEST + '/media', media(lienOk.replace('/test/', '/test/../prod/')))
  && refuse('post', '/' + IG_TEST + '/media', media('https://storage.googleapis.com/' + BUCKET + '/test/' + 'a1'.repeat(16) + '.jpg')), 'constat 4 : image_url d\'un autre bucket, de prod/, d\'ailleurs, avec « .. » ou sans signature refusée');
regl('gcs_bucket', '');
ok(refuse('post', '/' + IG_TEST + '/media', media(lienOk)), 'constat 4 : bucket non réglé → aucun conteneur possible');
regl('gcs_bucket', BUCKET);

// --- Contrôles de nuit (C1, C2, périmètre, bucket)
oublierAlertes();
scenario = { perms: ['instagram_basic', 'instagram_content_publish', 'business_management'] };
B.ctx.controlesStoryNuit_();
ok(alertes().some(t => /autorisation Meta inattendue/.test(t)) && /ANOMALIE/.test(journal('meta_controle').pop()[4]), 'constat 1 : en TEST, business_management n\'est pas tolérée → alerte la nuit');
oublierAlertes();
scenario = { perms: ['instagram_basic', 'instagram_content_publish', 'pages_read_engagement'] };
B.ctx.controlesStoryNuit_();
ok(alertes().some(t => /autorisation Meta inattendue/.test(t)), 'constat 1 : en TEST, une autorisation pages_* apparue → alerte la nuit');
oublierAlertes();
scenario = {}; let nbA = alertes().length;
B.ctx.controlesStoryNuit_();
ok(alertes().length === nbA && journal('meta_controle').pop()[4] === 'ok' && stats.appels.some(a => /\/me\?fields=id$/.test(a.u)), 'nuit : clé TEST conforme → aucun signal ; /me relu');
oublierAlertes();
scenario = { moi: USER_PROD };
B.ctx.controlesStoryNuit_();
ok(alertes().some(t => /pas celle de l'utilisateur attendu/.test(t)) && journal('meta_controle').some(l => /\/me ne renvoie pas meta_utilisateur/.test(l[4])), 'constat 1 : la nuit, /me relu : autre utilisateur que meta_utilisateur → alerte');
oublierAlertes();
scenario = { perms: ['instagram_basic', 'instagram_content_publish', 'instagram_manage_messages'] };
B.ctx.controlesStoryNuit_();
ok(alertes().some(t => /autorisation Meta inattendue/.test(t)), 'C1 : autorisation hors liste → alerte');
oublierAlertes();
scenario = { perms: ['instagram_basic', 'instagram_content_publish', 'pages_show_list'], pages: [{ id: PAGE }] };
B.ctx.controlesStoryNuit_();
ok(alertes().some(t => /voit trop de choses/.test(t)), 'B2 : contrôle de périmètre de nuit (une page vue en TEST) → alerte');
oublierAlertes();
scenario = { 'get /me': { code: 400, corps: { error: { code: 190, message: 'jeton ' + CLE_TEST + ' invalide' } } } };
B.ctx.controlesStoryNuit_();
ok(alertes().some(t => /ne fonctionne plus/.test(t)), 'C1 : clé invalide → alerte');
oublierAlertes(); scenario = {};
B.userProps.META_CLE_LE = B.ctx.ajouterJours_(auj, -170) + ' 10:00:00';
B.ctx.controlesStoryNuit_();
ok(alertes().some(t => /clé Meta à changer/.test(t)), 'C2 : alerte « clé à changer » 2 semaines avant 6 mois');
oublierAlertes(); scenario = { bucket: [{ name: 'test/reste.jpg' }] };
B.ctx.controlesStoryNuit_();
ok(alertes().some(t => /restée dans le bucket/.test(t)), 'nuit : image restée dans le bucket → alerte');
scenario = {};

// --- Coupure d'urgence (B10)
ok(!call('metaDeconnecter', {}, null, S).ok, 'déconnexion : confirmation obligatoire');
r = call('metaDeconnecter', { confirme: true }, null, S);
ok(r.ok && !r.r.cle && !B.userProps.META_CLE && journal('meta_deconnexion').length === 1, 'B10 : « Déconnecter » efface la clé');
// v2.6.1, constat 5 : pas de clé alors qu'Instagram publierait pour de vrai → journal + alerte
oublierAlertes(); stats.appels.length = 0;
B.ctx.controlesStoryNuit_();
ok(journal('meta_controle').pop()[4] === 'contrôle Meta impossible : pas de clé' && alertes().some(t => /contrôle Meta impossible \(pas de clé\)/.test(t)) && !stats.appels.some(a => a.u.includes('graph.facebook.com')), 'constat 5 : nuit sans clé, réseau actif hors simulation → « contrôle Meta impossible : pas de clé » + alerte');
oublierAlertes(); regl('story_simulation', 'oui'); const nbJ = journal('meta_controle').length; nbA = alertes().length;
B.ctx.controlesStoryNuit_();
ok(alertes().length === nbA && journal('meta_controle').length === nbJ, 'constat 5 : sans clé mais en simulation → rien à signaler');
regl('story_simulation', 'non');
aHeure(B, '13:15'); call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: IMG }, J);
ok(/Aucune clé Meta/.test(call('storyPublier', { d: auj, confirme: true }, J).m), 'sans clé : publication réelle refusée');
regl('instagram_actif', 'non'); regl('facebook_actif', 'non');
ok(/désactivés/.test(call('storyPublier', { d: auj, confirme: true }, J).m), 'B10 : réseaux coupés un par un');

/* ======================= PROD (ENV = prod) : Facebook ======================= */
stats.mails.length = 0; stats.appels.length = 0;
const P = monter('prod');
aHeure(P.B, '11:00');
const aujP = P.B.ctx.aujourdhui_();
ok(P.B.ctx.reglages_().facebook_actif === 'non', 'B13 : « Facebook actif » = non par défaut en PROD');
P.regl('meta_utilisateur', USER_PROD); P.regl('meta_ig_id', IG_PROD); P.regl('meta_page_id', PAGE);
scenario = { moi: USER_TEST };
ok(/pas celle de l'utilisateur système attendu pour PROD/.test(P.call('metaCle', { cle: CLE_TEST }, null, P.S).m), 'B12 : clé TEST refusée en PROD');
scenario = { moi: USER_PROD, perms: ['instagram_basic', 'instagram_content_publish', 'pages_show_list', 'pages_read_engagement', 'pages_manage_posts'], pages: [{ id: PAGE, instagram_business_account: { id: IG_PROD } }, { id: '999999999999' }] };
ok(/voit 1 page/.test(P.call('metaCle', { cle: CLE_PROD }, null, P.S).m), 'B2 : en PROD, une clé qui voit une autre page est refusée');
scenario.pages = [{ id: PAGE, instagram_business_account: { id: IG_PROD } }];
ok(P.call('metaCle', { cle: CLE_PROD }, null, P.S).ok, 'PROD : clé de l\'utilisateur « Menu du jour » acceptée');
P.regl('story_simulation', 'non'); P.regl('facebook_actif', 'oui'); P.regl('instagram_actif', 'non'); P.regl('story_max_jour', '9');
P.call('menuPublier', { d: aujP, m: varie(), pdf, confirme: true, img: IMG }, P.J);
const FB_OK = {
  'get /PAGE': { corps: { access_token: JETON_PAGE, id: PAGE } },
  'post /PAGE/photos': { corps: { id: '5550000000001' } },
  'post /PAGE/photo_stories': { corps: { success: true, post_id: '5550000000002' } }
};
scenario = Object.assign({}, FB_OK);
stats.appels.length = 0;
r = P.call('storyPublier', { d: aujP, confirme: true }, P.J);
ok(r.ok && r.r.res.fb.e === 'reussi' && r.r.res.fb.id === '5550000000002', 'Facebook : story de page publiée');
const ph = stats.appels.find(a => a.u.endsWith('/' + PAGE + '/photos'));
ok(ph && ph.o.payload.published === 'false' && ph.o.payload.source && ph.o.payload.source.type === 'image/jpeg' && Object.keys(ph.o.payload).length === 2, 'C : JPEG envoyé directement, photo non publiée, sans texte');
ok(!stats.appels.some(a => a.u.includes('storage.googleapis.com') || a.u.includes('iamcredentials')), 'C : Facebook ne passe pas par le bucket ni par un lien');
ok(ph.o.headers.Authorization === 'Bearer ' + JETON_PAGE && stats.appels.find(a => a.u.includes('fields=access_token')).o.headers.Authorization === 'Bearer ' + CLE_PROD, 'B3 : jeton de la seule page attendue, en en-tête');
// photo_stories sans réponse claire → incertain ; réessai : vérification /stories, photo réutilisée, rien republié
aHeure(P.B, '11:15'); P.call('menuPublier', { d: aujP, m: varie(), pdf, confirme: true, img: IMG }, P.J);
scenario = Object.assign({}, FB_OK, { 'post /PAGE/photos': { corps: { id: '5550000000011' } }, 'post /PAGE/photo_stories': { code: 503, corps: 'Service Unavailable' } });
r = P.call('storyPublier', { d: aujP, confirme: true }, P.J);
ok(r.r.res.fb.e === 'incertain', 'B7 : Facebook sans réponse claire → « incertain »');
scenario = Object.assign({}, FB_OK, { 'get /PAGE/stories': { corps: { data: [{ post_id: '5550000000012', media_id: '5550000000011', creation_time: Math.floor(Date.now() / 1000) }] } } });
stats.appels.length = 0;
r = P.call('storyPublier', { d: aujP, confirme: true, r: ['fb'] }, P.J);
ok(r.r.res.fb.e === 'reussi' && r.r.res.fb.id === '5550000000012' && !stats.appels.some(a => /\/photos$|\/photo_stories$/.test(a.u)), 'B7 : « incertain » vérifié par GET /stories : rien republié');
// Échec clair → réessai explicite qui réutilise le photo_id
aHeure(P.B, '11:30'); P.call('menuPublier', { d: aujP, m: varie(), pdf, confirme: true, img: IMG }, P.J);
scenario = Object.assign({}, FB_OK, { 'post /PAGE/photos': { corps: { id: '5550000000021' } }, 'post /PAGE/photo_stories': { code: 400, corps: { error: { code: 100, message: 'refus ' + JETON_PAGE } } } });
r = P.call('storyPublier', { d: aujP, confirme: true }, P.J);
ok(r.r.res.fb.e === 'echec' && r.r.res.fb.m === 'refus de Meta (code 100)', 'B4 : message d\'erreur sans texte brut de Meta');
scenario = Object.assign({}, FB_OK);
stats.appels.length = 0;
r = P.call('storyPublier', { d: aujP, confirme: true, r: ['fb'] }, P.J);
const ps = stats.appels.find(a => a.u.endsWith('/photo_stories'));
ok(r.r.res.fb.e === 'reussi' && !stats.appels.some(a => a.u.endsWith('/photos')) && ps.o.payload.photo_id === '5550000000021', 'B7 : le réessai réutilise le photo_id (pas de nouvelle photo)');
// Réponse Meta contenant un faux jeton de page : jamais recopiée
scenario = Object.assign({}, FB_OK, { 'get /PAGE': { code: 500, corps: '{"access_token":"' + JETON_PAGE + '"' } });
aHeure(P.B, '11:45'); P.call('menuPublier', { d: aujP, m: varie(), pdf, confirme: true, img: IMG }, P.J);
r = P.call('storyPublier', { d: aujP, confirme: true }, P.J);
ok(r.ok && /incomplète|refus/.test(r.r.res.fb.m), 'B4 : réponse illisible contenant un jeton : message neutre');

// « En cours » resté bloqué (exécution coupée) : affiché « incertain », réessai qui vérifie d'abord
aHeure(P.B, '12:00'); P.call('menuPublier', { d: aujP, m: varie(), pdf, confirme: true, img: IMG }, P.J);
const vP = P.call('menuLire', { d: aujP }, P.J).r.story.v;
P.B.sheets.Stories.rows.push([aujP + '|' + vP + '|fb', aujP, String(vP), 'fb', 'en_cours', '', '', '', '5550000000031', P.B.ctx.maintenant_(), P.B.ctx.maintenant_(), '', 'Tablette bar', '']);
ok(P.call('menuLire', { d: aujP }, P.J).r.story.res.fb.e === 'en_cours', 'en cours depuis moins de 5 min : affiché « en cours »');
aHeure(P.B, '12:06');
ok(P.call('menuLire', { d: aujP }, P.J).r.story.res.fb.e === 'incertain', 'en cours depuis plus de 5 min : affiché « incertain »');
scenario = Object.assign({}, FB_OK, { 'get /PAGE/stories': { corps: { data: [{ post_id: '5550000000032', media_id: '5550000000031' }] } } });
stats.appels.length = 0;
r = P.call('storyVerifier', { d: aujP, r: 'fb' }, P.J);
ok(r.ok && r.r.e === 'reussi' && !stats.appels.some(a => /\/photos$|\/photo_stories$/.test(a.u)), 'bouton « Vérifier » : story retrouvée, rien republié');
// Un réseau refusé par un garde-fou n'efface pas le résultat de l'autre
P.regl('instagram_actif', 'oui'); P.regl('story_simulation', 'oui');
aHeure(P.B, '12:20'); P.call('menuPublier', { d: aujP, m: varie(), pdf, confirme: true, img: IMG }, P.J);
P.regl('story_max_jour', '1');
r = P.call('storyPublier', { d: aujP, confirme: true }, P.J);
ok(r.ok && r.r.res.ig.e === 'simule' && r.r.res.fb.e === 'refuse' && /1 stories par jour/.test(r.r.res.fb.m), 'garde-fou sur un réseau : l\'autre réseau est publié quand même');
P.regl('story_max_jour', '9'); P.regl('instagram_actif', 'non'); P.regl('story_simulation', 'non');

// v2.6.1, constat 3 : photo réutilisée refusée par Meta → « incertain — probablement déjà publiée », code exact noté
aHeure(P.B, '12:40'); P.call('menuPublier', { d: aujP, m: varie(), pdf, confirme: true, img: IMG }, P.J);
scenario = Object.assign({}, FB_OK, { 'post /PAGE/photos': { corps: { id: '5550000000041' } }, 'post /PAGE/photo_stories': { code: 400, corps: { error: { code: 100, message: 'x' } } } });
r = P.call('storyPublier', { d: aujP, confirme: true }, P.J);
ok(r.r.res.fb.e === 'echec', 'constat 3 : photo neuve refusée → « échec » (elle n\'a jamais pu servir)');
aHeure(P.B, '12:41'); P.oublierAlertes(); const nbAP = P.alertes().length;
scenario = Object.assign({}, FB_OK, { 'post /PAGE/photo_stories': { code: 400, corps: { error: { code: 100, error_subcode: 2069999, message: 'photo déjà utilisée ' + JETON_PAGE } } } });
stats.appels.length = 0;
r = P.call('storyPublier', { d: aujP, confirme: true, r: ['fb'] }, P.J);
ok(r.r.res.fb.e === 'incertain' && /^incertain — probablement déjà publiée .*code 100\/2069999\) : vérifiez sur la page Facebook$/.test(r.r.res.fb.m) && !stats.appels.some(a => a.u.endsWith('/photos')), 'constat 3 : photo réutilisée refusée → « incertain — probablement déjà publiée », code exact, aucune nouvelle photo');
ok(/HTTP 400, code 100, sous-code 2069999/.test((P.journal('story_fb_photo_deja_utilisee').pop() || [])[4] || '') && !P.alertes().slice(nbAP).some(t => /refusée sur Facebook/.test(t)), 'constat 3 : code d\'erreur exact au journal ; pas d\'alerte « refusée »');
aHeure(P.B, '12:42');
scenario = Object.assign({}, FB_OK, { 'get /PAGE/stories': { corps: { data: [] } }, 'post /PAGE/photo_stories': { code: 400, corps: { error: { code: 190 } } } });
r = P.call('storyPublier', { d: aujP, confirme: true, r: ['fb'] }, P.J);
ok(r.r.res.fb.e === 'echec' && /code 190/.test(r.r.res.fb.m) && P.alertes().some(t => /ne fonctionne plus/.test(t)), 'constat 3 : photo réutilisée refusée pour une raison d\'accès (clé) → reste « échec »');
scenario = {};

// Nuit en PROD : business_management tolérée (signalée, pas d'alerte)
P.oublierAlertes(); const nbAP2 = P.alertes().length;
scenario = { moi: USER_PROD, perms: ['public_profile', 'instagram_basic', 'instagram_content_publish', 'pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'business_management'], pages: [{ id: PAGE, instagram_business_account: { id: IG_PROD } }] };
P.B.ctx.controlesStoryNuit_();
ok(P.alertes().length === nbAP2 && !/ANOMALIE/.test(P.journal('meta_controle').slice(-1)[0][4]) && /tolérées : business_management/.test(P.journal('meta_controle').pop()[4]), 'C1 : en PROD, business_management tolérée (signalée au journal, pas d\'alerte)');
scenario = {};

// v2.6.1, constat 6 : jeton du script enregistré comme secret ; traces de la nuit masquées
const JETON_SCRIPT = 'jetonDuScript' + 'z'.repeat(40);
P.B.ctx.ScriptApp.getOAuthToken = () => JETON_SCRIPT;
const imgId = Object.keys(P.B.fichiers).find(k => /^story-/.test(P.B.fichiers[k].name) && !P.B.fichiers[k].trashed);
P.B.ctx.lireOctets_(imgId);
ok(P.B.ctx.masquer_('Bearer ' + JETON_SCRIPT) === 'Bearer [masqué]', 'constat 6 : le jeton de lireOctets_ passe par secret_');
const traces = []; const consoleAvant = P.B.ctx.console;
P.B.ctx.console = { log: () => {}, error: (...a) => traces.push(a.map(String).join(' ')) };
const purgeAvant = P.B.ctx.purgerMessages_;
P.B.ctx.purgerMessages_ = () => { throw new Error('panne simulée ' + JETON_SCRIPT + ' ' + JETON_PAGE); };
P.oublierAlertes();
P.B.ctx.nuit();
P.B.ctx.purgerMessages_ = purgeAvant; P.B.ctx.console = consoleAvant;
const lnuit = P.journal('tache_nuit').pop()[4];
ok(traces.length && traces.every(t => !t.includes(JETON_SCRIPT) && !t.includes(JETON_PAGE)) && /panne simulée \[masqué\] \[masqué\]/.test(lnuit), 'constat 6 : console.error et journal de nuit passent par masquer_');
SECRETS.push(JETON_SCRIPT);

/* ======================= v2.6.8 : image de la story et publication identique ======================= */
regl('instagram_actif', 'oui'); regl('facebook_actif', 'non'); regl('dest_menu', 'boite@exemple.fr');
aHeure(B, '14:00');
const mv = varie();
let nbMails = stats.mails.length;
r = call('menuPublier', { d: auj, m: mv, pdf, confirme: true }, J);     // anciennes pages : pas de pv, pas d'image
ok(r.ok && r.r.sansImg === 1 && r.r.story === 0 && /Cette tablette n'a pas envoyé l'image de la story : rechargez l'appli, puis republiez\./.test(r.r.avertissement) && r.r.mail === true, 'v2.6.8 : anciennes pages sans image, Instagram actif → avertissement « rechargez l\'appli, puis republiez » (affiché par les anciennes pages)');
ok(/appli pas à jour sur cet appareil.*anciennes pages/.test(journal('story_sans_image').pop()[4]) && journal('story_sans_image').length === 1, 'v2.6.8 : journal « story_sans_image » (appareil, anciennes pages)');
const nbAvant = Number(B.sheets.Menus.rows.find(l => l[0] === auj)[9]);
nbMails = stats.mails.length;
const fichiersAvant = Object.keys(B.fichiers).length;
r = call('menuPublier', { d: auj, m: mv, pdf, confirme: true, img: IMG, pv: 'v2.6.8' }, J);   // même menu, depuis une tablette à jour
ok(r.ok && r.r.deja === 1 && r.r.imgAjoutee === 1 && r.r.story === 1 && r.r.mail === false && !r.r.avertissement && stats.mails.length === nbMails, 'v2.6.8 (4a) : menu identique, image manquante → image rangée, sans PDF');
ok(Number(B.sheets.Menus.rows.find(l => l[0] === auj)[9]) === nbAvant && new RegExp('\\|' + nbAvant + '$').test(B.sheets.Menus.rows.find(l => l[0] === auj)[10]) && Object.keys(B.fichiers).length === fichiersAvant + 1, 'v2.6.8 (4a) : ni nouvelle version ni nouveau PDF ; image rangée pour la version publiée');
ok(journal('story_image_ajoutee').length === 1 && journal('menu_deja_publie').length === 1 && call('storyApercu', { d: auj }, J).ok, 'v2.6.8 : journal (déjà publié, image ajoutée) ; la story peut être publiée');
r = call('menuPublier', { d: auj, m: mv, pdf, confirme: true, img: IMG, pv: 'v2.6.8' }, J);
ok(r.r.deja === 1 && r.r.story === 1 && !r.r.imgAjoutee && Object.keys(B.fichiers).length === fichiersAvant + 1 && stats.mails.length === nbMails, 'v2.6.8 : 3e envoi identique : rien (image déjà là)');
r = call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, pv: 'v2.6.8' }, J);   // tablette à jour qui n'a pas pu fabriquer l'image
ok(r.r.sansImg === 1 && !r.r.avertissement && /message affiché par la tablette.*pages v2\.6\.8/.test(journal('story_sans_image').pop()[4]), 'v2.6.8 : pages à jour sans image → pas de second message (la tablette affiche le sien), noté au journal');
regl('instagram_actif', 'non');
r = call('menuPublier', { d: auj, m: varie(), pdf, confirme: true }, J);
ok(!r.r.sansImg && !r.r.avertissement && r.r.sto === 0, 'v2.6.8 : aucun réseau story actif → pas d\'avertissement d\'image');
regl('instagram_actif', 'oui');
ok(call('menuPublier', { d: auj, m: varie(), pdf, confirme: true, img: IMG, pv: 'v2.6.8' }, J).r.sto === 1, 'v2.6.8 : la réponse dit si un réseau story est actif (« Prochaine étape : la story »)');

/* ======================= Aucun secret nulle part (B4) ======================= */
const partout = [];
[B, P.B].forEach(X => {
  Object.values(X.sheets).forEach(sh => sh.rows.forEach(l => partout.push(l.join('\t'))));
  partout.push(JSON.stringify(X.props), JSON.stringify(X.cache));
});
stats.mails.forEach(m => { partout.push(m); m.split(/\r\n/).forEach(l => { if (/^[A-Za-z0-9+/=]{20,}$/.test(l)) partout.push(Buffer.from(l, 'base64').toString('utf8')); }); });
vus.forEach(v => partout.push(v));
const fuite = SECRETS.filter(sec => partout.some(t => t.includes(sec)));
ok(fuite.length === 0, 'B4 : clé, jeton de page et jeton du compte de service absents des onglets, propriétés du script, cache, mails, alertes et réponses (' + fuite.join(',') + ')');
ok(stats.appels.every(a => !/access_token=/.test(a.u)) , 'B4 : aucun jeton dans une adresse');
ok(B.ctx.masquer_('x ' + JETON_PAGE + ' y') === 'x [masqué] y' && B.ctx.masquer_('Bearer ' + JETON_SA) === 'Bearer [masqué]', 'masquage des jetons (EAA…, ya29.…)');

console.log('STORY : ' + nbOk + ' contrôles OK');
