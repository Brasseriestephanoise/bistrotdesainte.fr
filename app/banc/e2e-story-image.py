# Banc de l'image story (v2.6.4, bloc 7 B5 bis) dans Chrome : maquette, menu au maximum de choix avec noms longs, zones libres.
import json, subprocess, os, base64
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node','serveur.js'], stdout=subprocess.PIPE, text=True, env=dict(os.environ, LAT='0', FROID='0'))
while 'prêt' not in srv.stdout.readline(): pass
P = {'complete': '20', 'deux': '17', 'plat': '14'}
FRO = {'nb': 3, 'fa': {'n': 'Faisselle', 'd': 'nature, crème ou coulis de fruits'}, 'inc': 'Fromage ET dessert ? +3€ seulement'}
def it(n, v=False, d='Une longue description qui ne doit pas apparaître sur la story'): return {'n': n, 'd': d, 'v': v}
LONG = ['Filet de lieu jaune rôti, beurre blanc aux agrumes et poireaux fondants',
        'Velouté de potimarron, châtaignes grillées et crème fouettée au cumin',
        'Pavé de bœuf de la Loire, sauce au poivre vert et pommes grenaille rôties',
        'Tarte fine aux pommes caramélisées, glace vanille et éclats de nougatine',
        'Risotto crémeux aux champignons des bois, parmesan affiné et roquette']
cas = {
 'maquette 3/3/3': {'date': '2026-12-09', 'prix': P, 'fro': FRO, 'fr': ['Fourme', 'Saint-nectaire', 'Chèvre'],
   'e': [it('Velouté de potimarron', True), it('Poireaux vinaigrette'), it('Terrine de campagne maison')],
   'p': [it('Risotto aux champignons', True), it("Canard laqué à l'orange"), it('Dos de lieu, beurre blanc')],
   's': [it('Moelleux au chocolat'), it('Tarte fine aux pommes')],
   'carte': [{'n': 'Huîtres', 'p': '12'}], 'boissons': {'t': 'SUGGESTIONS', 'l': [{'n': 'Vin', 'p': '5'}]}},
 'maximum 5/5/5 noms longs': {'date': '2026-12-23', 'prix': P, 'fro': FRO,
   'e': [it(LONG[(i) % 5][:70], i % 2 == 0) for i in range(5)],
   'p': [it(LONG[(i + 1) % 5][:70], i == 4) for i in range(5)],
   's': [it(LONG[(i + 3) % 5][:70], i == 1) for i in range(5)]},
 'maximum 5/5/5 dont 5 noms longs': {'date': '2026-12-25', 'prix': P, 'fro': FRO,
   'e': [it(LONG[0], False), it('Poireaux vinaigrette'), it('Terrine de campagne'), it(LONG[1], True), it('Œuf mimosa')],
   'p': [it(LONG[2]), it("Canard à l'orange"), it(LONG[4], True), it('Pièce du boucher'), it('Gratin de crozets')],
   's': [it('Moelleux au chocolat'), it(LONG[3]), it('Riz au lait'), it('Crème brûlée'), it('Salade de fruits')]},
 'maximum 5/5/5 noms moyens': {'date': '2026-12-24', 'prix': P, 'fro': FRO,
   'e': [it('Velouté de potimarron', True), it('Poireaux vinaigrette'), it('Terrine de campagne'), it('Œuf mimosa'), it('Salade de lentilles', True)],
   'p': [it('Risotto aux champignons', True), it("Canard à l'orange"), it('Dos de lieu, beurre blanc'), it('Pièce du boucher'), it('Gratin de crozets')],
   's': [it('Moelleux au chocolat'), it('Tarte aux pommes'), it('Riz au lait'), it('Crème brûlée'), it('Salade de fruits')]},
 '4/4/4 avec un nom long': {'date': '2026-12-26', 'prix': P, 'fro': {'nb': 0, 'fa': {'n': 'Faisselle'}},
   'e': [it('Velouté de potimarron', True), it(LONG[2][:70]), it('Terrine de campagne'), it('Œuf mimosa')],
   'p': [it('Risotto aux champignons', True), it("Canard à l'orange"), it('Dos de lieu, beurre blanc'), it('Pièce du boucher')],
   's': [it('Moelleux au chocolat'), it('Tarte aux pommes'), it('Riz au lait')]},
 '3/3/3 noms courts, sans fromages': {'date': '2026-12-29', 'prix': P, 'fro': {'nb': 0},
   'e': [it('Œuf mimosa'), it('Velouté', True), it('Rillettes')],
   'p': [it('Bœuf bourguignon'), it('Risotto', True), it('Dos de lieu')],
   's': [it('Tarte Tatin'), it('Riz au lait'), it('Mousse au chocolat')]},
 '2/2/2 (menu de démonstration)': {'date': '2026-12-30', 'prix': P, 'fro': FRO,
   'e': [it('Velouté de potimarron', True), it('Œuf mimosa')],
   'p': [it('Bœuf bourguignon'), it('Risotto aux champignons', True)],
   's': [it('Tarte Tatin')]},
 'peu de choix, sans prix ni fromages': {'date': '2026-12-28', 'prix': {}, 'fro': {'nb': 0},
   'e': [], 'p': [it('Plat unique du jour')], 's': [it('Dessert du jour')]},
}
# Attendu : la story tient (noms ≥ 36 px, zones libres vides, rien ne déborde), sauf le cas extrême (15 noms de 70 caractères) : image refusée proprement
attendu = {k: k != 'maximum 5/5/5 noms longs' for k in cas}
# Menus courts (v2.6.6) : le bloc des plats remplit la hauteur (vide au-dessus du bandeau ≤ 80 px, sauf plafond des espaces) ; noms ≤ 52 px
courts = ['3/3/3 noms courts, sans fromages', '2/2/2 (menu de démonstration)', 'maquette 3/3/3']
res = {}
try:
  with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8090/app/banc/story-banc.html'); pg.wait_for_function('!!window.BDSMenu')
    for nom, menu in cas.items():
        r = pg.evaluate('m => verifierStory(m)', menu)
        b64 = pg.evaluate('m => imageStory(m)', menu)
        if not b64.startswith('ERREUR'):
            open('story-image-' + str(list(cas).index(nom) + 1) + '.jpg', 'wb').write(base64.b64decode(b64))
            r['jpeg Ko'] = round(len(base64.b64decode(b64)) / 1024)
        else: r['image'] = b64
        res[nom] = r
    res['erreurs'] = errs
    ko = [k for k in cas if res[k]['tient'] != attendu[k] or (attendu[k] and (res[k]['problemes'] or res[k]['nomMin'] < 36)) or (not attendu[k] and not res[k].get('image', '').startswith('ERREUR Trop de plats ou noms trop longs pour la story : raccourcissez quelques noms (les détails vont dans la description), puis republiez.'))]
    ko += [k + ' (vide %s px)' % res[k].get('vide') for k in courts if res[k].get('vide') is None or (res[k]['vide'] > 80 and res[k]['g'] < 3) or res[k]['nomMax'] > 52]
    ko += [k + ' (chargé modifié)' for k in ['maximum 5/5/5 dont 5 noms longs', 'maximum 5/5/5 noms moyens'] if res[k]['z'] != 36 or res[k].get('g', 1) != 1]
    if errs: ko.append('erreurs JS')
    res['BILAN'] = 'STORY IMAGE : %d cas OK' % len(cas) if not ko else 'ÉCHEC : ' + ', '.join(ko)
    b.close()
finally:
    srv.kill()
print(json.dumps(res, ensure_ascii=False, indent=1))
