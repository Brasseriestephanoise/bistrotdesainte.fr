// Serveur local : pages (port 8090) + moteur simulé avec latence Apps Script (port 8091, autre origine comme en vrai).
const http = require('http'), fs = require('fs'), path = require('path');
const { creer } = require('./gas');
const G = creer(); G.ctx.autoriser();
const LAT = Number(process.env.LAT || 2500), FROID = Number(process.env.FROID || 6000);
let premier = true;
// Données de départ : 1 patron connecté, 1 appareil, une journée chargée.
const call = (a, p, j, s) => G.ctx.api_({ a, p, j, s, e: 'test' });
call('demanderCode', { email: 'proprietaire@exemple.fr' });
const code = Buffer.from(G.stats.mails[0].split('\r\n\r\n')[1], 'base64').toString().match(/(\d{6})/)[1];
const S = call('connexion', { email: 'proprietaire@exemple.fr', code }).r.s;
const J = call('autoriserAppareil', { nom: 'Tablette bar' }, null, S).r.j;
const auj = G.ctx.aujourdhui_();
const noms = ['Dupont','Martin','Bernard','Thomas','Petit','Robert','Richard','Durand','Dubois','Moreau','Laurent','Simon','Michel','Lefebvre','Leroy','Roux','David','Bertrand','Morel','Fournier','Girard','Bonnet','Dupuis','Lambert','Fontaine','Rousseau','Vincent','Muller','Lefevre','Faure'];
noms.forEach((n, k) => {
  const midi = k < 14;
  call('enregistrer', { i: 'RX' + String(k).padStart(10, '0'), nouveau: true, d: auj, h: midi ? ['12:00','12:15','12:30','12:45','13:00','13:15'][k % 6] : ['18:00','19:00','19:30','20:00','20:30','21:00'][k % 6],
    n: n, t: '06 ' + String(10 + k) + ' 22 33 44', c: 2 + (k % 5), z: k % 7 === 0 ? 'x' : 'i', v: midi ? 'r' : ['b','m','d'][k % 3], o: k % 3 ? 't' : 'c', no: k % 4 === 0 ? 'Anniversaire' : '' }, J);
});
if (process.env.CONTACT === 'oui') [['alias_ok', 'oui'], ['expediteur', 'resa@exemple.fr'], ['dest_autre', 'contact@exemple.fr'], ['contact_ouvert', 'oui']].forEach(([k, v]) => call('reglage', { k, v }, null, S));
if (process.env.MENU === 'oui') {
  [['Burger du Bistrot', 'steak haché, cheddar, frites maison', '16'], ['Planche mixte', 'charcuterie et fromages', '11€ ou 20€'], ['Salade du moment', 'selon le marché', '13', true]]
    .forEach(([n, d, p, j], k) => call('carteEnregistrer', { n, d, p, o: k + 1, a: true, j: !!j }, null, S));
  call('menuPublier', { d: G.ctx.aujourdhui_(), confirme: true, pdf: Buffer.from('%PDF-1.4 essai').toString('base64'),
    m: { e: [{ n: 'Velouté de potimarron', d: 'crème de châtaigne', v: 1 }, { n: 'Œuf mimosa' }], p: [{ n: 'Bœuf bourguignon', d: 'purée maison' }, { n: 'Risotto aux champignons', v: 1 }], s: [{ n: 'Tarte Tatin' }], fr: ['Fourme de Montbrison', 'Saint-nectaire', 'Chèvre frais'] } }, J);
}
// v2.6 : story à toute heure pour les essais (en vrai : 9h–15h), rappel immédiat
if (process.env.STORY === 'oui') [['story_debut', '00:00'], ['story_fin', '23:59'], ['story_rappel', '00:00']].forEach(([k, v]) => call('reglage', { k, v }, null, S));
fs.writeFileSync(__dirname + '/jetons.json', JSON.stringify({ J, S }));
const typ = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff': 'font/woff', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  let f = /^\/(assets|app|le-midi)\//.test(u) ? path.join(__dirname, '..', '..', u) : path.join(__dirname, '..', 'test', u);
  if (u.endsWith('/')) f = path.join(f, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typ[path.extname(f)] || 'text/plain' }); r.end(d); });
}).listen(8090);
http.createServer((q, r) => {
  if (q.method === 'OPTIONS') { r.writeHead(405); return r.end(); } // Apps Script ne répond pas aux pré-vérifications CORS
  let b = ''; q.on('data', c => b += c); q.on('end', () => {
    let attente = premier ? FROID : LAT; premier = false;
    let a = ''; try { a = JSON.parse(b).a; } catch (e) { /* corps illisible */ }
    const traiter = () => { try { return G.ctx.api_(JSON.parse(b)); } catch (e) { return { ok: false, m: String(e) }; } };
    const repondre = res => { r.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); r.end(JSON.stringify(res)); };
    // v2.6.8 : essais de la fenêtre d'attente. PUBLIER_LAT = serveur Google lent pour la publication du menu ;
    // PUBLIER_PERDU = publication faite tout de suite, mais réponse perdue (elle n'arrive qu'après 95 s, la tablette a abandonné).
    if (a === 'menuPublier' && process.env.PUBLIER_PERDU) { const res = traiter(); setTimeout(() => repondre(res), 95000); return; }
    if (a === 'menuPublier' && process.env.PUBLIER_LAT) attente = Number(process.env.PUBLIER_LAT);
    if (a === 'storyPublier' && process.env.STORY_LAT) attente = Number(process.env.STORY_LAT);
    setTimeout(() => repondre(traiter()), attente);
  });
}).listen(8091, () => console.log('prêt'));
