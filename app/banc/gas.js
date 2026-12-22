// Simulation des services Google utilisés par moteur/Code.gs (banc d'essai hors ligne).
const crypto = require('crypto');
const fs = require('fs');
const vm = require('vm');

function store(v) {
  const s = v == null ? '' : String(v);
  if (s.startsWith("'")) return s.slice(1);
  if (/^[=+\-@]/.test(s)) return '#FORMULE#' + s;
  return s;
}
function feuille(name) {
  const rows = [];
  const sh = {
    rows, getName: () => name,
    getLastRow: () => rows.length, getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
    appendRow(r) { rows.push(r.map(store)); },
    deleteRow(i) { rows.splice(i - 1, 1); },
    deleteRows(i, n) { rows.splice(i - 1, n); },
    setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) {
      const cell = (i, j) => { const row = rows[r - 1 + i] || []; const v = row[c - 1 + j]; return v == null ? '' : String(v); };
      const rg = {
        getRow: () => r,
        setValues(v) { for (let i = 0; i < nr; i++) { rows[r - 1 + i] = rows[r - 1 + i] || []; for (let j = 0; j < nc; j++) rows[r - 1 + i][c - 1 + j] = store(v[i][j]); } return rg; },
        setValue(v) { for (let i = 0; i < nr; i++) { rows[r - 1 + i] = rows[r - 1 + i] || []; rows[r - 1 + i][c - 1] = store(v); } return rg; },
        setFontWeight() { return rg; },
        clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (rows[r - 1 + i]) rows[r - 1 + i][c - 1 + j] = ''; return rg; },
        getDisplayValues() { const o = []; for (let i = 0; i < nr; i++) { const l = []; for (let j = 0; j < nc; j++) l.push(cell(i, j)); o.push(l); } return o; },
        getDisplayValue() { return cell(0, 0); },
        getValue() { return cell(0, 0); },
        createTextFinder(q) {
          let entier = false, casse = false;
          const tf = {
            matchEntireCell(b) { entier = b; return tf; }, matchCase(b) { casse = b; return tf; },
            findAll() {
              const out = [];
              for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
                const v = cell(i, j); const a = casse ? v : v.toLowerCase(), b = casse ? q : String(q).toLowerCase();
                if (entier ? a === b : (b && a.includes(b))) out.push({ getRow: () => r + i });
              }
              stats.textFinder++;
              return out;
            },
            findNext() { return tf.findAll()[0] || null; }
          };
          return tf;
        }
      };
      stats.lectures++;
      return rg;
    }
  };
  return sh;
}
const stats = { lectures: 0, textFinder: 0, mails: [], appels: [] };

function creer(env) {
  const sheets = {};
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = feuille(n)), deleteSheet() {}, setSpreadsheetTimeZone() {} };
  const props = {}; const userProps = {}; const cache = {}; const fichiers = {}; const triggers = [];
  const G = { reseau: null };   // faux Internet (Meta, IAM, Storage) réglé par le test
  let horloge = null; // Date simulée
  const ctx = {
    console, Object, JSON, Number, String, Math, Array, Error, isFinite, Date: class extends Date { constructor(...a) { if (!a.length && horloge) super(horloge.getTime()); else super(...a); } static now() { return horloge ? horloge.getTime() : Date.now(); } },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, setProperties() { throw new Error('INTERDIT'); }, deleteAllProperties() { throw new Error('INTERDIT'); } }),
      getUserProperties: () => ({ getProperty: k => (k in userProps ? userProps[k] : null), setProperty: (k, v) => { userProps[k] = String(v); }, deleteProperty: k => { delete userProps[k]; }, setProperties() { throw new Error('INTERDIT'); }, deleteAllProperties() { throw new Error('INTERDIT'); } })
    },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { if (String(v).length > 100000) throw new Error('cache > 100 Ko'); cache[k] = String(v); }, remove: k => { delete cache[k]; }, removeAll: ks => ks.forEach(k => delete cache[k]) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType() { return { contenu: t }; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'proprietaire@exemple.fr' }) },
    ScriptApp: { getProjectTriggers: () => triggers, getOAuthToken: () => 'tok', newTrigger: f => { const t = { getHandlerFunction: () => f }; const b = { timeBased: () => b, atHour: () => b, everyDays: () => b, inTimezone: () => b, create: () => triggers.push(t) }; return b; } },
    Gmail: { Users: { Messages: { send: (m) => { const brut = Buffer.from(m.raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); stats.mails.push(brut); } } } },
    Drive: { Files: {
      create: (res, blob) => { const id = 'F' + crypto.randomUUID().slice(0, 8); fichiers[id] = { id, name: res.name, parents: res.parents || [], createdTime: (horloge || new Date()).toISOString(), contenu: blob ? blob.data : '', size: blob ? blob.data.length : 0, trashed: false }; return { id }; },
      get: (id) => { if (!fichiers[id]) throw new Error('absent'); return fichiers[id]; },
      list: (o) => { const m = o.q.match(/'([^']+)' in parents/); return { files: Object.values(fichiers).filter(f => !f.trashed && f.parents.includes(m[1])) }; },
      update: (r, id) => { Object.assign(fichiers[id], r); return fichiers[id]; }
    } },
    UrlFetchApp: { fetch: (u, o) => {
      const dr = u.match(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)/);
      if (dr) { const f = fichiers[decodeURIComponent(dr[1])]; return { getResponseCode: () => (f ? 200 : 404), getContentText: () => (f ? f.contenu : ''), getContent: () => (f ? f.contenu : []) }; }
      stats.appels.push({ u, o: o || {} });
      if (!G.reseau) throw new Error('réseau coupé (banc) : ' + u);
      const r = G.reseau(u, o || {});
      if (r && r.exception) throw new Error(r.exception);
      const corps = typeof r.corps === 'string' ? r.corps : JSON.stringify(r.corps === undefined ? {} : r.corps);
      return { getResponseCode: () => r.code || 200, getContentText: () => corps };
    } },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (a, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map(b => b > 127 ? b - 256 : b),
      base64Encode: (s) => (Array.isArray(s) ? Buffer.from(s.map(b => b & 255)) : Buffer.from(s, 'utf8')).toString('base64'),
      base64Decode: (s) => Array.from(Buffer.from(s, 'base64')).map(b => b > 127 ? b - 256 : b),
      base64EncodeWebSafe: (s) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      newBlob: (data, type, nom) => ({ data, type, nom, getBytes: () => data, getContentType: () => type }),
      sleep: () => {},
      formatDate(d, tz, f) {
        const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz === 'UTC' ? 'UTC' : 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).reduce((o, x) => (o[x.type] = x.value, o), {});
        return f.replace('yyyy', p.year).replace('yy', p.year.slice(2)).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../moteur/Code.gs', 'utf8'), ctx);
  vm.runInContext("function envFixe_() { return '" + (env === 'prod' ? 'prod' : 'test') + "'; }", ctx);
  return { ctx, sheets, props, userProps, cache, fichiers, stats, triggers, G, regler: d => { horloge = d; } };
}
module.exports = { creer, stats };
