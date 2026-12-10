(function(){
  var b=document.getElementById('burger'),m=document.getElementById('menu');
  if(b&&m){b.addEventListener('click',function(){var o=m.classList.toggle('ouvert');b.setAttribute('aria-expanded',o?'true':'false');});}
  // horaires en minutes depuis minuit ; fermeture après minuit = +1440
  var H={0:[960,1380],1:[450,1440],2:[450,1440],3:[450,1500],4:[450,1500],5:[450,1500],6:[480,1500]};
  var T={0:'16h – 23h',1:'7h30 – 0h',2:'7h30 – 0h',3:'7h30 – 1h',4:'7h30 – 1h',5:'7h30 – 1h',6:'8h – 1h'};
  // Fêtes de fin d'année (bloc S16) : null = fermé. À retirer après le 1er janvier 2027.
  var F={'2026-12-24':[450,1080],'2026-12-25':null,'2026-12-31':[450,1080],'2027-01-01':null};
  var FT={'2026-12-24':'7h30 – 18h','2026-12-25':'Fermé','2026-12-31':'7h30 – 18h','2027-01-01':'Fermé'};
  var cle=function(x){return x.getFullYear()+'-'+('0'+(x.getMonth()+1)).slice(-2)+'-'+('0'+x.getDate()).slice(-2);};
  var plage=function(x){var k=cle(x);return k in F?F[k]:H[x.getDay()];};
  var d=new Date(),j=d.getDay(),mn=d.getHours()*60+d.getMinutes(),veille=new Date(d.getFullYear(),d.getMonth(),d.getDate()-1);
  var pa=plage(d),pv=plage(veille),ouvert=(!!pa&&mn>=pa[0]&&mn<pa[1])||(!!pv&&mn+1440<pv[1]);
  document.querySelectorAll('.h-auj').forEach(function(e){e.textContent=FT[cle(d)]||T[j];});
  document.querySelectorAll('.etat').forEach(function(e){e.textContent=ouvert?'Ouvert maintenant':'Fermé pour le moment';if(!ouvert)e.parentNode.classList.add('ferme');});
  // Adresse e-mail protégée (bloc S3) : jamais en clair dans le HTML
  var r=function(s){return s.split('').reverse().join('');};
  document.querySelectorAll('a.mel').forEach(function(a){var m=r(a.getAttribute('data-u'))+'@'+r(a.getAttribute('data-d'));a.href='mailto:'+m;a.textContent=m;});
  var li=document.querySelector('#horaires li[data-j="'+j+'"]'); if(li) li.classList.add('auj');
})();
/* Crédits sous les photos (bloc S12) : la ligne .credit d'un .cr-grp liste les auteurs (data-cr)
   des photos visibles du groupe ; dans un diaporama, seule la photo affichée compte. */
window.majCredits=function(depuis){
  var g=depuis&&depuis.closest?depuis.closest('.cr-grp'):null;
  (g?[g]:[].slice.call(document.querySelectorAll('.cr-grp'))).forEach(function(grp){
    var c=grp.lastElementChild;if(!c||!c.classList.contains('credit'))return;
    var a=[],n=0;
    grp.querySelectorAll('img[data-cr]').forEach(function(im){
      var sl=im.closest('.d-slide');if(sl&&!sl.classList.contains('on')&&sl.parentNode.querySelector('.d-slide.on'))return;
      if(sl&&!sl.parentNode.querySelector('.d-slide.on')&&sl!==sl.parentNode.querySelector('.d-slide'))return;
      n++;var x=im.getAttribute('data-cr');
      if(x==='?')x=window.CR_INCONNU||'';
      if(x&&a.indexOf(x)<0)a.push(x);});
    if(!a.length){c.hidden=true;c.textContent='';return;}
    c.hidden=false;c.textContent=(n>1?'Photos':'Photo')+' : '+a.join(', ');
  });
};
/* Diaporamas (bloc S6) : <div class="diapo"> contenant des .d-slide ; seules les images
   suivantes portent data-src/data-srcset et ne se chargent qu'après l'affichage. */
(function(){
  var reduit=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function charger(sl){sl.querySelectorAll('[data-srcset]').forEach(function(s){s.srcset=s.getAttribute('data-srcset');s.removeAttribute('data-srcset');});
    sl.querySelectorAll('img[data-src]').forEach(function(i){i.src=i.getAttribute('data-src');i.removeAttribute('data-src');});}
  function init(d){
    var sl=[].slice.call(d.querySelectorAll('.d-slide'));if(sl.length<2)return;
    sl[0].classList.add('on');if(reduit)return;
    var nav=document.createElement('div');nav.className='d-points';var bt=[];
    sl.forEach(function(s,i){var b=document.createElement('button');b.type='button';b.setAttribute('aria-label','Photo '+(i+1)+' sur '+sl.length);
      b.addEventListener('click',function(){aller(i);repartir();});nav.appendChild(b);bt.push(b);});
    d.appendChild(nav);
    var k=0,t=null,survol=false;
    function aller(i){charger(sl[i]);sl[k].classList.remove('on');bt[k].removeAttribute('aria-current');k=i;sl[k].classList.add('on');bt[k].setAttribute('aria-current','true');
      charger(sl[(k+1)%sl.length]);if(window.majCredits)majCredits(d);}
    function tic(){if(!survol&&!document.hidden)aller((k+1)%sl.length);}
    function repartir(){clearInterval(t);t=setInterval(tic,+(d.getAttribute('data-intervalle')||5000));}
    bt[0].setAttribute('aria-current','true');
    d.addEventListener('mouseenter',function(){survol=true;});d.addEventListener('mouseleave',function(){survol=false;});
    d.addEventListener('focusin',function(){survol=true;});d.addEventListener('focusout',function(){survol=false;});
    var go=function(){charger(sl[1]);repartir();};
    if(document.readyState==='complete')go();else window.addEventListener('load',go);
  }
  document.querySelectorAll('.diapo').forEach(init);
})();

/* Bandeau cookies + Google Analytics 4 après accord seulement (bloc S11) */
(function () {
  var GA = 'G-1NY06GE3SP', CLE = 'bds-cookies', DUREE = 182 * 24 * 3600 * 1000;
  if (location.pathname.indexOf('/app/') === 0) return;
  function lire() {
    try { var v = JSON.parse(localStorage.getItem(CLE)); if (v && v.t && Date.now() - v.t < DUREE) return v.c; } catch (e) {}
    return null;
  }
  function ecrire(c) { try { localStorage.setItem(CLE, JSON.stringify({ c: c, t: Date.now() })); } catch (e) {} }
  var charge = false;
  function chargerGA() {
    if (charge) return; charge = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date()); gtag('config', GA);
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA;
    document.head.appendChild(s);
  }
  function effacerGA() {
    var dom = location.hostname.replace(/^www\./, '');
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (n === '_ga' || n.indexOf('_ga_') === 0) {
        ['', '; domain=' + dom, '; domain=.' + dom].forEach(function (d) {
          document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
        });
      }
    });
    if (window[ 'ga-disable-' + GA ] === undefined) window['ga-disable-' + GA] = true;
  }
  var ban = null;
  function fermer() { if (ban) { ban.remove(); ban = null; } }
  function choisir(c) {
    ecrire(c); fermer();
    if (c === 'oui') { window['ga-disable-' + GA] = false; chargerGA(); } else { effacerGA(); }
  }
  function montrer() {
    if (ban) return;
    ban = document.createElement('div');
    ban.className = 'bandeau-ck'; ban.setAttribute('role', 'region'); ban.setAttribute('aria-label', 'Cookies');
    ban.innerHTML = '<p>Nous utilisons des cookies de mesure d’audience (Google Analytics) pour savoir comment le site est utilisé. <a href="/mentions-legales/#cookies">En savoir plus</a></p>' +
      '<div class="ck-btns"><button type="button" data-c="oui">Accepter</button><button type="button" data-c="non">Refuser</button></div>' +
      '<button type="button" class="ck-x" aria-label="Fermer (refuser)">×</button>';
    ban.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      choisir(b.getAttribute('data-c') || 'non');
    });
    document.body.appendChild(ban);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.gerer-cookies');
    if (a) { e.preventDefault(); fermer(); montrer(); }
  });
  function demarrer() {
    var c = lire();
    if (c === 'oui') { if ('requestIdleCallback' in window) requestIdleCallback(chargerGA); else setTimeout(chargerGA, 1); }
    else if (c === null) montrer();
  }
  if (document.readyState === 'complete') demarrer(); else window.addEventListener('load', demarrer);
})();
