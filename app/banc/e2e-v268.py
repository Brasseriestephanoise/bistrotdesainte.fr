# Essais dans Chrome de la v2.6.8 : version affichée, bandeau « Nouvelle version », mise à jour par le service worker,
# date du jour et bandeau de date, fenêtre d'attente (normale, serveur lent, réponse perdue, Google injoignable, hors ligne),
# « Renvoyer le PDF », publication identique, fenêtre de la story.
import json, subprocess, time, os, re, shutil, threading, datetime, http.server, socketserver
from playwright.sync_api import sync_playwright

ICI = os.path.dirname(os.path.abspath(__file__))
TEST = os.path.join(ICI, '..', 'test')
res = {}

def serveur(**env):
    srv = subprocess.Popen(['node', 'serveur.js'], cwd=ICI, stdout=subprocess.PIPE, text=True,
                           env=dict(os.environ, LAT='300', FROID='300', MENU='oui', STORY='oui', CONTACT='oui', **env))
    while 'prêt' not in srv.stdout.readline(): pass
    return srv, json.load(open(os.path.join(ICI, 'jetons.json')))

def contexte(b, jet, **o):
    c = b.new_context(viewport={'width': 1180, 'height': 820}, **o); pg = c.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("try{localStorage.setItem('bdr:test:appareil','%s')}catch(e){}" % jet['J'])
    return c, pg, errs

def menu(pg, hash_='#/menu'):
    pg.goto('http://127.0.0.1:8090/' + hash_); pg.wait_for_selector('#menu-statut:has-text("Publié")', timeout=15000)

def modifier(pg, texte):
    pg.fill('input[placeholder="Nom du plat"] >> nth=0', texte); time.sleep(0.2)

def publier(pg):
    pg.click('.btn.principal:text-is("Republier")'); pg.click('.voile.modale .btn.principal:text-is("Republier")')

def fin(pg, delai=120000):
    pg.wait_for_selector('.voile.attente .btn:text-is("OK")', timeout=delai)
    t = pg.inner_text('.voile.attente .boite'); cl = pg.get_attribute('.voile.attente .jauge', 'class'); return t, cl

with sync_playwright() as p:
    b = p.chromium.launch()

    # ---------- A. Cas normal ----------
    srv, jet = serveur(PUBLIER_LAT='9000')
    try:
        c, pg, errs = contexte(b, jet, service_workers='block')
        menu(pg)
        res['A version affichée'] = pg.inner_text('#version')
        # Bandeau « Nouvelle version »
        pg.route(re.compile(r'config\.js\?verif='), lambda r: r.fulfill(status=200, content_type='text/javascript', body="window.CONFIG = { env: 'test', version: 'v2.6.9', api: '' };\n"))
        pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        pg.wait_for_selector('#maj-appli:not(.cache)', timeout=10000); res['A bandeau nouvelle version'] = pg.inner_text('#maj-appli')
        pg.screenshot(path='v268-bandeau-version.png', clip={'x': 0, 'y': 0, 'width': 1180, 'height': 180})
        pg.unroute(re.compile(r'config\.js\?verif='))
        # Fenêtre d'attente en cours (serveur à 9 s pour la publication)
        modifier(pg, 'Velouté de potimarron A'); publier(pg)
        pg.wait_for_selector('.voile.attente'); time.sleep(3.5)
        res['A fenêtre en cours'] = pg.inner_text('.voile.attente .boite'); pg.screenshot(path='v268-attente-en-cours.png')
        res['A clic dehors bloqué'] = pg.evaluate("(() => { const v = document.querySelector('.voile.attente'); v.click(); return !!document.querySelector('.voile.attente'); })()")
        t, cl = fin(pg); res['A fin'] = t; res['A jauge'] = cl; pg.screenshot(path='v268-attente-fin.png'); pg.click('.voile.attente .btn:text-is("OK")')
        # Renvoyer le PDF
        pg.wait_for_selector('button:text-is("Renvoyer le PDF")'); pg.click('button:text-is("Renvoyer le PDF")')
        res['A confirmation renvoi'] = pg.inner_text('.voile.modale .boite'); pg.click('.voile.modale .btn.principal:text-is("Renvoyer le PDF")')
        t, cl = fin(pg); res['A renvoi'] = t; pg.click('.voile.attente .btn:text-is("OK")')
        # Republier à l'identique
        publier(pg); t, cl = fin(pg); res['A identique'] = t; pg.click('.voile.attente .btn:text-is("OK")')
        # Bandeau de date : un jour passé, puis « Aller à aujourd'hui »
        hier = pg.evaluate("(() => { const d = new Date(Date.now() - 86400000); return d.toISOString().slice(0, 10); })()")
        pg.goto('http://127.0.0.1:8090/#/menu/' + hier); pg.wait_for_selector('.avert-date.passe'); res['A bandeau jour passé'] = pg.inner_text('.avert-date')
        pg.screenshot(path='v268-bandeau-date.png', clip={'x': 0, 'y': 0, 'width': 1180, 'height': 260})
        modifier(pg, 'Plat du ' + hier); pg.click('.btn.principal:text-is("Publier")'); res['A confirmation jour passé'] = pg.inner_text('.voile.modale .avert >> nth=0'); pg.click('.voile.modale .btn:text-is("Retour")')
        pg.click('.avert-date button'); pg.wait_for_function("location.hash === '#/menu' && !document.querySelector('.avert-date')"); res['A aller à aujourd\'hui'] = pg.inner_text('#menu-date')
        res['A erreurs'] = errs
        c.close()
        # Date figée : tablette laissée sur l'écran Menu, deux jours passent (horloge simulée)
        c, pg, errs = contexte(b, jet, service_workers='block')
        pg.clock.install(time=datetime.datetime.now())
        menu(pg); avant = pg.inner_text('#menu-date')
        pg.clock.fast_forward('48:00:00'); pg.clock.run_for(61000)
        pg.wait_for_selector('.avert-date.passe', timeout=10000)
        res['B date figée : avant'] = avant; res['B date figée : bandeau'] = pg.inner_text('.avert-date'); res['B date figée : en-tête'] = pg.inner_text('#menu-date')
        pg.click('.avert-date button'); pg.wait_for_function("!document.querySelector('.avert-date')", timeout=10000); res['B après « Aller à aujourd\'hui »'] = pg.inner_text('#menu-date')
        res['B erreurs'] = errs
        c.close()
    finally:
        srv.kill()

    # ---------- C. Serveur lent (45 s) : orange à 30 s, puis la réponse arrive ; story lente (45 s) ----------
    srv, jet = serveur(PUBLIER_LAT='45000', STORY_LAT='45000')
    try:
        c, pg, errs = contexte(b, jet, service_workers='block')
        menu(pg); modifier(pg, 'Velouté de potimarron C'); t0 = time.time(); publier(pg)
        pg.wait_for_selector('.voile.attente .jauge.orange', timeout=40000); res['C orange après (s)'] = round(time.time() - t0, 1)
        res['C orange'] = pg.inner_text('.voile.attente .boite'); pg.screenshot(path='v268-attente-lente.png')
        t, cl = fin(pg); res['C fin après (s)'] = round(time.time() - t0, 1); res['C fin'] = t; res['C jauge'] = cl; pg.click('.voile.attente .btn:text-is("OK")')
        pg.click('button:has-text("en story")'); pg.wait_for_selector('.voile.modale img[alt="Image de la story"]')
        t0 = time.time(); pg.click('.voile.modale .btn.principal:text-is("Publier la story")')
        time.sleep(6); res['C story en cours'] = pg.inner_text('.voile.attente .boite'); pg.screenshot(path='v268-story-en-cours.png')
        pg.wait_for_selector('.voile.attente .jauge.orange', timeout=50000); res['C story orange après (s)'] = round(time.time() - t0, 1); res['C story orange'] = pg.inner_text('.voile.attente .j-etape')
        t, cl = fin(pg); res['C story fin après (s)'] = round(time.time() - t0, 1); res['C story fin'] = t
        res['C erreurs'] = errs
        c.close()
    finally:
        srv.kill()

    # ---------- D. Réponse perdue : la publication est faite, la réponse n'arrive jamais ----------
    srv, jet = serveur(PUBLIER_PERDU='1')
    try:
        c, pg, errs = contexte(b, jet, service_workers='block')
        menu(pg); modifier(pg, 'Velouté de potimarron D'); t0 = time.time(); publier(pg)
        t, cl = fin(pg, 60000); res['D fin après (s)'] = round(time.time() - t0, 1); res['D fin'] = t; res['D jauge'] = cl
        res['D erreurs'] = errs
        c.close()
    finally:
        srv.kill()

    # ---------- E. Serveur Google injoignable (Internet marche), puis Internet coupé ----------
    srv, jet = serveur()
    try:
        c, pg, errs = contexte(b, jet, service_workers='block')
        menu(pg); modifier(pg, 'Velouté de potimarron E')
        pg.route('http://127.0.0.1:8091/**', lambda r: r.abort())
        t0 = time.time(); publier(pg)
        t, cl = fin(pg, 60000); res['E fin après (s)'] = round(time.time() - t0, 1); res['E fin'] = t; res['E jauge'] = cl; pg.screenshot(path='v268-google-injoignable.png')
        pg.click('.voile.attente .btn:text-is("OK")')
        pg.wait_for_selector('#bandeau:not(.cache)'); time.sleep(1); res['E bandeau'] = pg.inner_text('#bandeau')
        c.set_offline(True); pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        pg.evaluate("window.dispatchEvent(new Event('offline'))"); time.sleep(0.5)
        modifier(pg, 'Velouté hors ligne'); time.sleep(4.5)
        res['E bandeau hors ligne'] = pg.inner_text('#bandeau')
        res['E erreurs'] = errs
        c.close()
    finally:
        srv.kill()

    # ---------- F. Service worker : nouvelle version en un seul rechargement ; ouverture hors ligne ----------
    srv, jet = serveur()
    racine = {'dir': TEST}
    class H(http.server.SimpleHTTPRequestHandler):
        def translate_path(self, path):
            return os.path.join(racine['dir'], path.split('?')[0].lstrip('/') or 'index.html')
        def end_headers(self):
            self.send_header('Cache-Control', 'max-age=600'); super().end_headers()   # comme GitHub Pages
        def log_message(self, *a): pass
    class Srv(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True
    httpd = Srv(('127.0.0.1', 8095), H); threading.Thread(target=httpd.serve_forever, daemon=True).start()
    nouv = '/tmp/v268-nouvelle'; shutil.rmtree(nouv, ignore_errors=True); shutil.copytree(TEST, nouv)
    for f in os.listdir(nouv):
        q = os.path.join(nouv, f)
        if f.endswith(('.js', '.html', '.css')):
            s = open(q, encoding='utf-8').read().replace('v2.6.8', 'v2.6.9'); open(q, 'w', encoding='utf-8').write(s)
    try:
        c, pg, errs = contexte(b, jet)
        pg.goto('http://127.0.0.1:8095/'); pg.wait_for_selector('.carte', timeout=15000)
        pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller", timeout=15000)
        res['F version au départ'] = pg.evaluate("window.CONFIG.version")
        racine['dir'] = nouv                     # mise en ligne d'une nouvelle version
        pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        pg.wait_for_selector('#maj-appli:not(.cache)', timeout=15000); res['F bandeau'] = pg.inner_text('#maj-appli')
        with pg.expect_navigation(): pg.click('#maj-appli button')
        pg.wait_for_selector('.carte', timeout=15000)
        res['F après un seul rechargement'] = pg.evaluate("[window.CONFIG.version, [...document.scripts].map(s => s.src).filter(s => /app\\.js/.test(s))[0].split('?')[1], document.getElementById('version').textContent]")
        time.sleep(1.5)
        res['F caches'] = pg.evaluate("caches.keys()")
        c.set_offline(True); t0 = time.time(); pg.reload(); pg.wait_for_selector('#version', timeout=15000)
        res['F ouverture hors ligne (s)'] = round(time.time() - t0, 2); res['F hors ligne : version'] = pg.inner_text('#version')
        res['F erreurs'] = errs
        c.close()
    finally:
        httpd.shutdown(); srv.kill()
    b.close()

print(json.dumps(res, ensure_ascii=False, indent=1))
