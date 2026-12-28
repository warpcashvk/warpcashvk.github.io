// Codes couleurs VikingCraft : outil repris de codes-couleurs/source (app.js + pixels.js).
// Module chargé par la page /couleurs/. Le texte du joueur n'est jamais affiché avec innerHTML.
const $=id=>document.getElementById(id);
const COULEURS={0:["#000000","Noir"],1:["#0000AA","Bleu foncé"],2:["#00AA00","Vert foncé"],3:["#00AAAA","Cyan foncé"],4:["#AA0000","Rouge foncé"],5:["#AA00AA","Violet"],6:["#FFAA00","Or"],7:["#AAAAAA","Gris clair"],8:["#555555","Gris foncé"],9:["#5555FF","Bleu"],a:["#55FF55","Vert"],b:["#55FFFF","Cyan"],c:["#FF5555","Rouge"],d:["#FF55FF","Rose"],e:["#FFFF55","Jaune"],f:["#FFFFFF","Blanc"]};
const ORDRE="0123456789abcdef".split("");
const FORMATS=[["l","Gras"],["o","Italique"],["n","Souligné"],["m","Barré"],["k","Magique"]];
const MODES={
  stand:{prefixe:"/armorstand name ",suites:[["Or","6ef"],["Couronne","6efe6"],["Braise","4c6e"],["Glace","3bf"],["Océan","193b"],["Forêt","2ae"],["Améthyste","5df"],["Argent","87f"],["Noël","cf2"],["Arc-en-ciel","c6eab9d"]].map(([n,s])=>[n,s.split("")])},
  guilde:{prefixe:"/g prefix ",suites:[["Temple","#FCD05C,#B4D68D,#5FE2C5"],["Aurore","#7CF5C4,#5AA9FF,#B57BFF"],["Braise","#FF3D2E,#FF8A1F,#FFE08A"],["Glacier","#E8FBFF,#7CC8FF,#3C6BFF"],["Lune","#FFE9A8,#A9B8FF,#6A6FE0"],["Pétale","#FFC2E2,#FF7EC8,#B06BFF"],["Or massif","#FFF2B0,#F5B301,#C77A00"],["Forêt","#D8F28A,#5CC26A,#1F8A5B"]].map(([n,s])=>[n,s.split(",")])}
};
const LIMITE=256, LIMITE_PREFIXE=12;
const SYMBOLES=[["Étoiles et formes","✦✧★☆✯✪❖◆◇●○■□▲▼•∞"],["Flèches","➤►◄»«→←↑↓"],["Lignes","━─═│┃┏┓┗┛╔╗╚╝"],["Objets et nature","⚔⛏☠⚑⚓⚙⚡☀☾❄☁✿❀♥♦♣♠♪♫♛♚✔✖✎⌂"],["Runes","ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ"]];
const CADRES=[["✦ "," ✦"],["★ "," ★"],["━━ "," ━━"],["━━ ✦ "," ✦ ━━"],["» "," «"],["❖ "," ❖"],["⚔ "," ⚔"],["[ "," ]"],["➤ ",""]];

/* ---- Écritures : chaque lettre garde la même longueur, pour ne pas décaler les couleurs ---- */
const AZ="abcdefghijklmnopqrstuvwxyz";
const ECRITURES={normal:["Normale",{}],petites:["Petites majuscules",{}],large:["Large",{}],rond:["Ronds",{}],mini:["Mini",{}]};
[..."ᴀʙᴄᴅᴇғɢʜɪᴊᴋʟᴍɴᴏᴘǫʀѕᴛᴜᴠᴡxʏᴢ"].forEach((c,i)=>{ECRITURES.petites[1][AZ[i]]=c;ECRITURES.petites[1][AZ[i].toUpperCase()]=c});
[..."ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖqʳˢᵗᵘᵛʷˣʸᶻ"].forEach((c,i)=>{ECRITURES.mini[1][AZ[i]]=c;ECRITURES.mini[1][AZ[i].toUpperCase()]=c});
[..."⁰¹²³⁴⁵⁶⁷⁸⁹"].forEach((c,i)=>ECRITURES.mini[1][i]=c);
for(const c of AZ+AZ.toUpperCase()+"0123456789")ECRITURES.large[1][c]=String.fromCharCode(c.charCodeAt(0)+0xFEE0);
[...AZ].forEach((c,i)=>{ECRITURES.rond[1][c]=String.fromCharCode(0x24D0+i);ECRITURES.rond[1][c.toUpperCase()]=String.fromCharCode(0x24B6+i)});
for(let i=0;i<10;i++)ECRITURES.rond[1][i]=i?String.fromCharCode(0x245F+i):"⓪";
const VERS_NORMAL={};
for(const k in ECRITURES)for(const[a,b]of Object.entries(ECRITURES[k][1]))if(a!==b&&!VERS_NORMAL[b])VERS_NORMAL[b]=a;
function convertir(t,k){
  const table=ECRITURES[k][1];
  return t.split("").map(c=>{
    const n=VERS_NORMAL[c]||c;
    if(k==="normal")return n;
    if(table[n])return table[n];
    const nu=n.normalize("NFD")[0];
    return table[nu]||n;
  }).join("");
}
function ecritureDe(t){for(const c of t)if(VERS_NORMAL[c])for(const k in ECRITURES)if(Object.values(ECRITURES[k][1]).includes(c)&&c!=="x"&&c!=="q")return k;return"normal"}

/* ---- Texte coloré : t = texte, s = un style {c,f} par caractère ---- */
const RIEN={c:null,f:""};
const trier=f=>FORMATS.map(x=>x[0]).filter(x=>f.includes(x)).join("");
const CODE=/^&(?:#([0-9a-f]{6})|([0-9a-fk-or]))/i;
function lire(brut,depart=RIEN){
  let etat={...depart},t="",s=[],vu=false;
  for(let i=0;i<brut.length;){
    const m=CODE.exec(brut.slice(i,i+8));
    if(m){
      vu=true;i+=m[0].length;
      const x=(m[2]||"").toLowerCase();
      if(m[1])etat={c:"#"+m[1].toUpperCase(),f:""};
      else if(x==="r")etat={...RIEN};
      else if("lonmk".includes(x))etat={c:etat.c,f:trier(etat.f+x)};
      else etat={c:x,f:""};
    }else{t+=brut[i];s.push({...etat});i++}
  }
  return{t,s,etat,vu};
}
function ecrire({t,s}){
  let cur={...RIEN},out="",i=0;
  for(const ch of t){
    const st=s[i];i+=ch.length;
    if(ch===" "&&!/[nm]/.test(st.f+cur.f)){out+=ch;continue}
    if(st.c!==cur.c||[...cur.f].some(x=>!st.f.includes(x))){out+=st.c?"&"+st.c:"&r";cur={c:st.c,f:""}}
    for(const x of st.f)if(!cur.f.includes(x)){out+="&"+x;cur.f+=x}
    out+=ch;
  }
  return out;
}
const hexDe=c=>!c?"#FFFFFF":c[0]==="#"?c:COULEURS[c][0];
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const enHex=v=>"#"+v.map(x=>Math.round(x).toString(16).padStart(2,"0")).join("").toUpperCase();
function melange(stops,p){
  if(stops.length===1)return stops[0];
  const x=p*(stops.length-1),i=Math.min(Math.floor(x),stops.length-2),k=x-i,a=rgb(stops[i]),b=rgb(stops[i+1]);
  return enHex(a.map((v,j)=>v+(b[j]-v)*k));
}
/* positions des caractères visibles (un emoji = un seul caractère) */
function visibles(t,a,b){const r=[];for(let i=a;i<b;){const n=String.fromCodePoint(t.codePointAt(i)).length;if(!/\s/.test(t[i]))r.push([i,n]);i+=n}return r}
function repartir(doc,a,b,stops,rep){
  const v=visibles(doc.t,a,b),s=doc.s.map(x=>({...x})),hex=stops[0][0]==="#";
  let mot=0;
  v.forEach(([i,n],k)=>{
    if(k&&i>v[k-1][0]+v[k-1][1])mot++;
    const c=hex?melange(stops,v.length>1?k/(v.length-1):0):rep==="lettre"?stops[k%stops.length]:rep==="mot"?stops[mot%stops.length]:stops[Math.floor(k*stops.length/v.length)];
    for(let j=0;j<n;j++)s[i+j]={c,f:s[i].f};
  });
  return{t:doc.t,s};
}
function raccourcir(doc,max){
  for(let pas=2;pas<=doc.t.length+1;pas++){
    const s=doc.s.map(x=>({...x}));let k=0,ref=null;
    for(const[i,n]of visibles(doc.t,0,doc.t.length)){if(k++%pas===0)ref=s[i];for(let j=0;j<n;j++)s[i+j]={...ref}}
    const d={t:doc.t,s};if(ecrire(d).length<=max)return d;
  }
  return null;
}

/* ---- Mémoire du navigateur ---- */
const CLE="wc_couleurs";
let memo={};try{memo=JSON.parse(localStorage.getItem(CLE))||{}}catch{}
const garderMemo=()=>{try{localStorage.setItem(CLE,JSON.stringify(memo))}catch{}};
memo.styles=Array.isArray(memo.styles)?memo.styles:[];memo.histo=Array.isArray(memo.histo)?memo.histo:[];memo.brouillon=memo.brouillon||{};
const depart={stand:"&6Bienvenue &eau &fmusée",guilde:"&#FCD05CV&#E7D26BA&#D1D47AL&#B4D68DH&#A6D797A&#91D9A6L&#7BDBB5L&#5FE2C5A"};
const docs={},passe={stand:[],guilde:[]},futur={stand:[],guilde:[]};
for(const m in MODES)docs[m]=lire(typeof memo.brouillon[m]==="string"?memo.brouillon[m]:depart[m]);
let mode=memo.mode==="guilde"?"guilde":"stand",sel=[0,0],attente=null,dernier=0,rep="blocs";
const arrets={stand:["6","e","f"],guilde:["#FCD05C","#B4D68D","#5FE2C5"]};
const doc=()=>docs[mode];
const portee=()=>sel[0]<sel[1]?sel:[0,doc().t.length];

function changer(nouveau,frappe){
  const t=Date.now();
  if(!frappe||t-dernier>700||!passe[mode].length)passe[mode].push(doc());
  if(passe[mode].length>150)passe[mode].shift();
  dernier=frappe?t:0;futur[mode]=[];
  docs[mode]={t:nouveau.t,s:nouveau.s};afficher();
}
function reculer(de,vers){if(!de[mode].length)return;vers[mode].push(doc());docs[mode]=de[mode].pop();dernier=0;sel=[0,0];attente=null;poser(doc().t.length);afficher()}
function poser(a,b=a){const c=$("texte");c.value=doc().t;c.setSelectionRange(a,b)}

/* ---- Saisie : on retrouve ce qui a changé et on garde les couleurs du reste ---- */
$("texte").addEventListener("input",()=>{
  const c=$("texte"),avant=doc(),apres=c.value,fin=c.selectionStart;
  let p=0;const min=Math.min(avant.t.length,apres.length);
  while(p<min&&p<fin&&avant.t[p]===apres[p])p++;
  let q=0;while(q<min-p&&q<apres.length-fin&&avant.t[avant.t.length-1-q]===apres[apres.length-1-q])q++;
  let ins=apres.slice(p,apres.length-q);
  const base=attente&&attente.p===p?attente.etat:avant.s[p-1]||avant.s[avant.t.length-q]||avant.s[0]||RIEN;
  if(ins.length>1)ins=ins.replace(/^\s*\/(?:armorstand name|as name|g(?:uild)? prefix) /i,"");
  /* un code tapé lettre par lettre (« & » puis « 6 ») : on relit les quelques caractères d'avant */
  let r=lire(ins,base),debut=p;
  if(!r.vu)for(let k=1;k<=7&&k<=p;k++){const m=CODE.exec(avant.t.slice(p-k,p)+ins);if(m&&m[0].length>k){r=lire(avant.t.slice(p-k,p)+ins,avant.s[p-k]||RIEN);debut=p-k;break}}
  const reste=avant.t.length-q;
  const n={t:avant.t.slice(0,debut)+r.t+avant.t.slice(reste),s:[...avant.s.slice(0,debut),...r.s,...avant.s.slice(reste)]};
  const pos=debut+r.t.length;
  sel=[pos,pos];
  attente=r.vu?{p:pos,etat:r.etat}:attente&&r.t.length?{p:pos,etat:base}:null;
  changer(n,true);
  if(c.value!==n.t)poser(pos);
});
$("texte").addEventListener("keydown",e=>{
  if(!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase();
  if(k==="z"){e.preventDefault();e.shiftKey?reculer(futur,passe):reculer(passe,futur)}
  if(k==="y"){e.preventDefault();reculer(futur,passe)}
});
const suivreSelection=()=>{const c=$("texte");if(document.activeElement!==c)return;const n=[c.selectionStart,c.selectionEnd];if(n[0]!==sel[0]||n[1]!==sel[1]){sel=n;if(attente&&attente.p!==n[0])attente=null;majCible()}};
document.addEventListener("selectionchange",suivreSelection);
for(const e of["select","keyup","mouseup"])$("texte").addEventListener(e,suivreSelection);
/* un clic sur un bouton ne fait pas perdre la sélection du texte */
document.addEventListener("mousedown",e=>{if(e.target.closest(".couleurs-reglages button"))e.preventDefault()});

/* ---- Actions ---- */
function styler(fn){const[a,b]=portee(),d=doc();if(a===b)return;changer({t:d.t,s:d.s.map((x,i)=>i>=a&&i<b?fn({...x}):x)})}
const mettreCouleur=c=>styler(x=>({c,f:x.f}));
function basculer(f){const[a,b]=portee(),tous=doc().s.slice(a,b).every(x=>x.f.includes(f));styler(x=>({c:x.c,f:tous?x.f.replace(f,""):trier(x.f+f)}))}
function mettreSuite(){const[a,b]=portee();if(a<b)changer(repartir(doc(),a,b,arrets[mode],rep))}
function mettreEcriture(k){const[a,b]=portee(),d=doc();if(a===b)return;const garde=[...sel];changer({t:d.t.slice(0,a)+convertir(d.t.slice(a,b),k)+d.t.slice(b),s:d.s});poser(garde[0],garde[1]);sel=garde;majCible()}
function inserer(x){
  const d=doc(),actif=document.activeElement===$("texte")||sel[1]>0,p=actif?sel[1]:d.t.length,st=d.s[p-1]||d.s[p]||RIEN;
  changer({t:d.t.slice(0,p)+x+d.t.slice(p),s:[...d.s.slice(0,p),...x.split("").map(()=>({...st})),...d.s.slice(p)]});
  sel=[p+x.length,p+x.length];poser(sel[0]);majCible();
}
function encadrer([g,dr]){
  const d=doc();let t=d.t,s=d.s;
  /* un nouveau cadre remplace l'ancien */
  for(const[a,b]of[...CADRES].sort((x,y)=>y[0].length-x[0].length))if(t.startsWith(a)&&t.endsWith(b)&&t.length>=a.length+b.length){t=t.slice(a.length,t.length-b.length);s=s.slice(a.length,s.length-b.length);if(a===g&&b===dr){g=dr=""}break}
  const m=(x,st)=>x.split("").map(()=>({...(st||RIEN)}));
  changer({t:g+t+dr,s:[...m(g,s[0]),...s,...m(dr,s[s.length-1])]});sel=[0,0];poser(doc().t.length);majCible();
}
function appliquerStyle(st){
  const garde=convertir(doc().t,st.e),d={t:garde,s:doc().s.map(x=>({...x}))},v=visibles(garde,0,garde.length);
  v.forEach(([i,n],k)=>{
    const p=v.length>1?k/(v.length-1):0,j=st.c.length===v.length?k:Math.min(st.c.length-1,Math.floor(k*st.c.length/v.length));
    const c=st.c.every(x=>x&&x[0]==="#")?melange(st.c,p):st.c[j];
    for(let z=0;z<n;z++)d.s[i+z]={c,f:st.f[j]};
  });
  d.s.forEach((x,i)=>{if(garde[i]===" ")d.s[i]={...(d.s[i-1]||d.s[i+1]||RIEN)}});
  sel=[0,0];changer(d);
}
const commande=()=>MODES[mode].prefixe+ecrire(doc());
function dire(m){if(window.WC?.toast)window.WC.toast(m)}
async function copier(txt,ok){
  let bon=false;
  try{await navigator.clipboard.writeText(txt);bon=true}catch{
    const z=document.createElement("textarea");z.value=txt;z.style.position="fixed";z.style.opacity=0;document.body.append(z);z.select();bon=document.execCommand("copy");z.remove();
  }
  if(!bon){dire("Copie impossible : sélectionne la commande et fais Ctrl+C");return}
  const code=ecrire(doc());memo.histo=[{m:mode,x:code},...memo.histo.filter(h=>h.m!==mode||h.x!==code)].slice(0,40);garderMemo();listes();dire(ok);
}

/* ---- Affichage ---- */
const ombre=h=>enHex(rgb(h).map(v=>v/4));
/* ---- Police en pixels dessinée pour cette page. Un signe = 8 lignes de 5 pixels, une ligne = un chiffre en base 32 ---- */
const PIX={};
("A EHVHHHH0 B UHUHHHU0 C EHGGGHE0 D UHHHHHU0 E VGSGGGV0 F VGSGGGG0 G FGJHHHE0 H HHVHHHH0 I S88888S0 J 11111HE0 K HISIHHH0 L GGGGGGV0 M HRLHHHH0 N HPLJHHH0 O EHHHHHE0 P UHUGGGG0 Q EHHHHID0 R UHUHHHH0 S FGE11HE0 T V4444440 U HHHHHHE0 V HHHHAA40 W HHHHLRH0 X HA4AHHH0 Y HA444440 Z V1248GV0 "+
"a 00E1FHF0 b GGMPHHU0 c 00EHGHE0 d 11DJHHF0 e 00EHVGF0 f 68U88880 g 00FHHF1U h GGMPHHH0 i G0GGGGG0 j 10111HHE k GGIKOKI0 l GGGGGG80 m 00QLLHH0 n 00UHHHH0 o 00EHHHE0 p 00MPHUGG q 00DJHF11 r 00MPGGG0 s 00FGE1U0 t 8S888840 u 00HHHHF0 v 00HHHA40 w 00HHLLF0 x 00HA4AH0 y 00HHHF1U z 00V248V0 "+
"0 EHJLPHE0 1 4C4444V0 2 EH168HV0 3 EH161HE0 4 359HV110 5 VGU11HE0 6 68GUHHE0 7 VH124440 8 EHEHHHE0 9 EHHF12C0 "+
"! GGGGG0G0 ? EH124040 . 00000GG0 , 00000GGG : 0GG00GG0 ; 0GG00GGG ' GG000000 ’ GG000000 \" KK000000 - 000V0000 _ 0000000V + 044V4400 = 00V00V00 / 122488G0 \\ G8842210 ( 48GGG840 ) G84448G0 [ SGGGGGS0 ] S44444S0 { 488G8840 } G88488G0 < 248G8420 > G84248G0 * 0K8K0000 # AAVAVAA0 % HI2489H0 & 4A4DMID0 @ EHLLLGF0 $ 4FGE1U40 | GGGGGGG0 ~ 9M000000 ° 8K800000 « 009I9000 » 00I9I000 • 00SSS000 · 000G0000 î 8K888880 ï K0888880").split(" ").forEach((x,i,l)=>{if(i%2===0)PIX[x]=[...l[i+1]].map(c=>parseInt(c,32))});
"ᴀEHVHH ʙUHUHU ᴄFGGGF ᴅUHHHU ᴇVGSGV ғVGSGG ɢFGJHF ʜHHVHH ɪS888S ᴊ111HE ᴋHISIH ʟGGGGV ᴍHRLHH ɴHPLJH ᴏEHHHE ᴘUHUGG ǫEHHID ʀUHUIH ѕFGE1U ᴛV4444 ᴜHHHHE ᴠHHHA4 ᴡHHLRH ʏHA444 ᴢV248V".split(" ").forEach(x=>PIX[x[0]]=[0,0,...[...x.slice(1)].map(c=>parseInt(c,32)),0]);
const ACCENTS={"\u0301":[2,4],"\u0300":[8,4],"\u0302":[4,10],"\u0308":[10,0],"\u0303":[13,22]};
const POLICE_SYMB='"Segoe UI Symbol","Segoe UI Historic","Segoe UI",sans-serif';
const mesure=document.createElement("canvas").getContext("2d");
const signes=new Map();
function signe(ch){
  if(signes.has(ch))return signes.get(ch);
  let g;const d=ch.normalize("NFD"),b=PIX[ch]||PIX[d[0]];
  if(ch===" ")g={l:3,r:[]};
  else if(b){
    const r=[];b.forEach((v,y)=>{if(v)r.push([y,v])});
    if(!PIX[ch]){const a=ACCENTS[d[1]],haut=/[A-Z]/.test(d[0])?-3:0;if(a)a.forEach((v,y)=>{if(v)r.push([y+haut,v])});else if(d[1]==="\u0327")r.push([7,4])}
    let l=0;for(const[,v]of r)for(let x=0;x<5;x++)if(v>>(4-x)&1)l=Math.max(l,x+1);
    g={l,r};
  }else{mesure.font="80px "+POLICE_SYMB;g={l:Math.max(1,Math.round(mesure.measureText(ch+"\uFE0E").width/10)),t:ch+"\uFE0E"}}
  signes.set(ch,g);return g;
}
const AU_HASARD="ABCDEFGHKLMNOPQRSTUVXYZ0123456789#%&?";
function largeur(d){let w=0,i=0;for(const ch of d.t){w+=signe(ch).l+1+(d.s[i].f.includes("l")?1:0);i+=ch.length}return w}
/* unite = taille d'un pixel du jeu, en pixels réels de l'écran */
function peindre(cv,d,unite,avecOmbre,fige){
  const dpr=devicePixelRatio||1,H=13,W=largeur(d)+2;
  cv.width=W*unite;cv.height=H*unite;cv.style.width=W*unite/dpr+"px";cv.style.height=H*unite/dpr+"px";
  const c=cv.getContext("2d"),haut=3;
  for(const passe of avecOmbre?[1,0]:[0]){
    let x=0,i=0;
    for(const ch of d.t){
      const st=d.s[i],h=hexDe(st.c),gras=st.f.includes("l"),l0=signe(ch).l,av=l0+1+(gras?1:0);i+=ch.length;
      const g=st.f.includes("k")&&ch!==" "&&!fige?signe(AU_HASARD[Math.random()*AU_HASARD.length|0]):signe(ch);
      c.fillStyle=passe?ombre(h):h;c.save();c.scale(unite,unite);c.translate(x+passe,haut+passe);
      const pen=y=>st.f.includes("o")?Math.round((3-y)*.25*unite)/unite:0;
      for(const g2 of gras?[0,1]:[0]){
        if(g.t){c.save();if(st.f.includes("o"))c.transform(1,0,-.2,1,1,0);c.font="8px "+POLICE_SYMB;c.fillText(g.t,g2,7);c.restore()}
        else for(const[y,v]of g.r)for(let a=0;a<5;a++)if(v>>(4-a)&1){let n=1;while(a+n<5&&v>>(4-a-n)&1)n++;c.fillRect(a+g2+pen(y),y,n,1);a+=n}
      }
      if(st.f.includes("n"))c.fillRect(-1,8,av+1,1);
      if(st.f.includes("m"))c.fillRect(-1,3,av+1,1);
      c.restore();x+=av;
    }
  }
}

const coller=(...l)=>({t:l.map(d=>d.t).join(""),s:l.flatMap(d=>d.s)});
const G=[["[42] "," TonPseudo ","Salut !"],["[17] "," TonAmi ","Bravo !"]].map(([n,p,m])=>[lire("&7"+n),lire("&f"+p+"&7➤ &f"+m)]);
function dessinerApercu(){
  const d=doc(),dpr=devicePixelRatio||1;
  if(mode==="stand"){
    const p=$("plaque"),u=Math.min(Math.round(3*dpr),Math.floor((p.clientWidth-14)*dpr/(largeur(d)+2)));
    peindre($("apercuStand"),d,Math.max(1,Math.round(1.4*dpr),u),false);p.style.justifyContent=p.firstElementChild.offsetWidth>p.clientWidth?"flex-start":"center";
  }else G.forEach(([x,y],i)=>peindre($("apercuG"+(i+1)),coller(x,d,y),Math.max(1,Math.min(Math.round(2*dpr),Math.floor(($("chat").clientWidth-50)*dpr/(largeur(coller(x,d,y))+2)))),true));
}
const calme=matchMedia("(prefers-reduced-motion: reduce)");
setInterval(()=>{if(!calme.matches&&doc().s.some(x=>x.f.includes("k")))dessinerApercu()},90);
addEventListener("resize",dessinerApercu);
function vignette(b,d){const c=document.createElement("canvas");peindre(c,d,Math.round(2*(devicePixelRatio||1)),true,true);b.append(c)}
function majCible(){
  const partie=sel[0]<sel[1],d=doc(),[a,b]=portee(),st=d.s.slice(a,b);
  $("cible").textContent=partie?"« "+d.t.slice(...sel)+" »":"tout le texte";$("toutPrendre").hidden=!partie;
  document.querySelectorAll("#couleurs button").forEach(x=>x.setAttribute("aria-pressed",st.length>0&&st.every(y=>y.c===x.dataset.c)));
  document.querySelectorAll("#formats button[data-f]").forEach(x=>x.setAttribute("aria-pressed",st.length>0&&st.every(y=>y.f.includes(x.dataset.f))));
  const e=ecritureDe(d.t.slice(a,b));document.querySelectorAll("#ecritures button").forEach(x=>x.setAttribute("aria-pressed",x.dataset.e===e));
}
function avis(){
  const u=$("avis"),d=doc(),long=commande().length;u.textContent="";
  const dit=(m,info,bouton)=>{const l=document.createElement("li");l.textContent=m;if(info)l.className="couleurs-info";if(bouton){const b=document.createElement("button");b.className="couleurs-lien";b.textContent=bouton[0];b.onclick=bouton[1];l.append(b)}u.append(l)};
  let vu=long,max=LIMITE;
  if(mode==="guilde"){
    const n=[...d.t].length;vu=n;max=LIMITE_PREFIXE;
    if(n>max)dit(`Trop long : ${n-max} caractère${n-max>1?"s":""} de trop pour un préfixe.`);
    if(/[^\p{L}\p{N}]/u.test(d.t))dit("Un préfixe n'accepte que des lettres et des chiffres : enlève les espaces et les symboles.");
    if(d.s.some(x=>x.f.includes("k")))dit("Le style Magique est interdit dans les préfixes de guilde.");
    if(ecritureDe(d.t)!=="normal")dit("Écriture spéciale : le wiki ne dit pas si elle est acceptée dans un préfixe.",true);
  }
  if(long>LIMITE){
    const c=raccourcir(d,LIMITE-MODES[mode].prefixe.length);
    dit(`Trop long pour le chat : ${long-LIMITE} caractère${long-LIMITE>1?"s":""} de trop. `+(c?"":"Raccourcis ton texte."),false,c&&["Mettre moins de changements de couleur",()=>{sel=[0,0];changer(c)}]);
  }
  if(mode==="stand"&&d.s.some(x=>x.c&&x.c[0]==="#"))dit("Les couleurs HEX ne marchent que pour les guildes.",false,["Passer aux 16 couleurs",()=>changer({t:d.t,s:d.s.map(x=>({c:x.c&&x.c[0]==="#"?proche(x.c):x.c,f:x.f}))})]);
  $("compteNom").textContent=mode==="guilde"?"Longueur du préfixe":"Longueur dans le chat";$("compte").textContent=vu+" / "+max;
  $("jauge").className="couleurs-jauge"+(vu>max?" couleurs-trop":"");$("jauge").firstChild.style.width=Math.min(100,vu/max*100)+"%";
}
function proche(h){const a=rgb(h);let m=1e9,r="f";for(const k of ORDRE){const b=rgb(COULEURS[k][0]),x=2*(a[0]-b[0])**2+4*(a[1]-b[1])**2+3*(a[2]-b[2])**2;if(x<m){m=x;r=k}}return r}
function afficher(){
  const d=doc();
  if($("texte").value!==d.t)$("texte").value=d.t;
  $("commande").textContent=commande();$("annuler").disabled=!passe[mode].length;
  const vide=!d.t.trim();$("copier").disabled=$("copierTexte").disabled=$("garder").disabled=vide;$("plaque").hidden=mode!=="stand"||vide;
  avis();majCible();dessinerApercu();
  memo.brouillon[mode]=ecrire(d);memo.mode=mode;garderMemo();
}
function bouton(txt,fn,o={}){const b=document.createElement("button");b.type="button";b.textContent=txt;b.className=o.cl||"btn btn-sm";for(const k in o.data||{})b.dataset[k]=o.data[k];if(o.titre){b.title=o.titre;b.setAttribute("aria-label",o.titre)}b.onclick=fn;return b}
const fondDe=(st)=>st.length===1?hexDe(st[0]):st[0][0]==="#"?`linear-gradient(90deg,${st.join()})`:`linear-gradient(90deg,${st.map((c,i)=>`${hexDe(c)} ${i/st.length*100}% ${(i+1)/st.length*100}%`).join()})`;
const encre=h=>{const[r,g,b]=rgb(h);return r*.3+g*.59+b*.11>120?"#0b1220":"#fff"};
/* ---- Ta suite / Ton dégradé : pastilles qu'on glisse pour changer l'ordre, et fenêtre de couleur maison ---- */
function dessinerArrets(){
  const z=$("arrets");z.textContent="";const l=arrets[mode];
  const ruban=document.createElement("div");ruban.className="couleurs-ruban";ruban.setAttribute("role","list");ruban.setAttribute("aria-label","Ordre des couleurs");
  l.forEach((c,i)=>{
    const a=document.createElement("div");a.className="couleurs-arret";a.setAttribute("role","listitem");a.dataset.i=i;
    const p=bouton(mode==="guilde"?c:"&"+c,()=>{if(!glisse)ouvrirFenetre(p,c,v=>{l[i]=v;mettreSuite();dessinerArrets()})},{cl:"couleurs-pastille",titre:"Couleur "+(i+1)+" : "+(mode==="guilde"?c:COULEURS[c][1])+". Clique pour la changer, glisse pour la déplacer"});
    p.style.background=hexDe(c);p.style.color=encre(hexDe(c));
    p.addEventListener("pointerdown",e=>tirer(e,a,ruban));
    const g=bouton("◀",()=>bouger(i,-1),{cl:"couleurs-x",titre:"Avancer la couleur "+(i+1)}),d=bouton("▶",()=>bouger(i,1),{cl:"couleurs-x",titre:"Reculer la couleur "+(i+1)});
    g.disabled=i===0;d.disabled=i===l.length-1;
    a.append(g,p,d);
    if(l.length>2)a.append(bouton("✕",()=>{l.splice(i,1);mettreSuite();dessinerArrets()},{cl:"couleurs-x",titre:"Retirer la couleur "+(i+1)}));
    ruban.append(a);
  });
  z.append(ruban);
  if(l.length<8)z.append(bouton("Ajouter",()=>{l.push(l[l.length-1]);mettreSuite();dessinerArrets()}));
  z.append(bouton("Inverser",()=>{l.reverse();mettreSuite();dessinerArrets()}),bouton("Appliquer",mettreSuite));
}
function bouger(i,sens){const l=arrets[mode],j=i+sens;if(j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];mettreSuite();dessinerArrets();const b=$("arrets").querySelectorAll(".couleurs-arret")[j]?.querySelector(sens<0?".couleurs-x":".couleurs-x:nth-of-type(2)");b&&!b.disabled?b.focus():$("arrets").querySelectorAll(".couleurs-pastille")[j]?.focus()}
let glisse=false;
function tirer(e,a,ruban){
  if(e.button>0)return;const x0=e.clientX,y0=e.clientY;let parti=false;
  const bouge=ev=>{
    if(!parti){if(Math.hypot(ev.clientX-x0,ev.clientY-y0)<6)return;parti=true;glisse=true;a.classList.add("couleurs-tire")}
    ev.preventDefault();
    const autres=[...ruban.children].filter(x=>x!==a);
    const avant=autres.find(x=>{const r=x.getBoundingClientRect();return ev.clientY<r.bottom&&(ev.clientY<r.top||ev.clientX<r.left+r.width/2)});
    if(avant)ruban.insertBefore(a,avant);else ruban.append(a);
  };
  const fin=()=>{
    removeEventListener("pointermove",bouge);removeEventListener("pointerup",fin);removeEventListener("pointercancel",fin);
    if(!parti)return;
    const l=arrets[mode],ordre=[...ruban.children].map(x=>l[+x.dataset.i]);arrets[mode]=ordre;
    setTimeout(()=>{glisse=false},0);mettreSuite();dessinerArrets();
  };
  addEventListener("pointermove",bouge,{passive:false});addEventListener("pointerup",fin);addEventListener("pointercancel",fin);
}
/* fenêtre de couleur : les 16 couleurs du jeu ; en guilde, en plus, carré de teinte, barre de teinte, champ HEX et couleurs récentes */
const hsvVersHex=(h,s,v)=>{const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1))};return enHex([f(5),f(3),f(1)].map(x=>x*255))};
function hexVersHsv(hx){const[r,g,b]=rgb(hx).map(x=>x/255),M=Math.max(r,g,b),m=Math.min(r,g,b),d=M-m;let h=0;if(d)h=M===r?((g-b)/d)%6:M===g?(b-r)/d+2:(r-g)/d+4;return[(h*60+360)%360,M?d/M:0,M]}
let fenetre=null;
function fermerFenetre(rendre=true){if(!fenetre)return;const{el,depuis,net}=fenetre;el.remove();net();fenetre=null;if(rendre&&depuis.isConnected)depuis.focus()}
function ouvrirFenetre(depuis,valeur,choisir){
  fermerFenetre(false);
  const g=mode==="guilde",el=document.createElement("div");el.className="couleurs-fenetre";el.setAttribute("role","dialog");el.setAttribute("aria-label",g?"Choisir une couleur du dégradé":"Choisir une couleur");
  const titre=document.createElement("p");titre.className="couleurs-fenetre-titre";titre.textContent=g?"Couleur du dégradé":"Couleur du jeu";el.append(titre);
  const prendre=v=>{if(g){memo.recents=[v,...(memo.recents||[]).filter(x=>x!==v)].slice(0,8);garderMemo()}choisir(v);fermerFenetre()};
  const grille=document.createElement("div");grille.className="couleurs-fenetre-grille";
  for(const k of ORDRE){const v=g?COULEURS[k][0]:k,b=bouton("",()=>prendre(v),{cl:"couleurs-fenetre-teinte",titre:COULEURS[k][1]+" (&"+k+")"});b.style.background=COULEURS[k][0];if(v===valeur)b.setAttribute("aria-pressed","true");grille.append(b)}
  if(g){
    let[h,s,v]=hexVersHsv(valeur);
    const carre=document.createElement("div");carre.className="couleurs-carre";carre.setAttribute("role","slider");carre.tabIndex=0;carre.setAttribute("aria-label","Clarté et intensité (flèches du clavier)");
    const point=document.createElement("i");carre.append(point);
    const barre=document.createElement("input");barre.type="range";barre.min=0;barre.max=359;barre.className="couleurs-teinte-barre";barre.setAttribute("aria-label","Teinte");
    const ligne=document.createElement("div");ligne.className="couleurs-fenetre-ligne";
    const temoin=document.createElement("span");temoin.className="couleurs-temoin";
    const champ=document.createElement("input");champ.className="field couleurs-hex";champ.maxLength=7;champ.spellcheck=false;champ.setAttribute("aria-label","Code HEX");
    const ok=bouton("OK",()=>prendre(hsvVersHex(h,s,v)),{cl:"btn btn-sm btn-accent"});
    ligne.append(temoin,champ,ok);
    const maj=(depuisChamp)=>{const hx=hsvVersHex(h,s,v);carre.style.background=`linear-gradient(transparent,#000),linear-gradient(90deg,#fff,${hsvVersHex(h,1,1)})`;point.style.left=s*100+"%";point.style.top=(1-v)*100+"%";point.style.background=hx;barre.value=Math.round(h);temoin.style.background=hx;if(!depuisChamp)champ.value=hx;carre.setAttribute("aria-valuetext",hx)};
    const viser=ev=>{const r=carre.getBoundingClientRect();s=Math.min(1,Math.max(0,(ev.clientX-r.left)/r.width));v=1-Math.min(1,Math.max(0,(ev.clientY-r.top)/r.height));maj()};
    carre.addEventListener("pointerdown",ev=>{carre.setPointerCapture(ev.pointerId);viser(ev);carre.onpointermove=viser});
    carre.addEventListener("pointerup",()=>{carre.onpointermove=null});
    carre.addEventListener("keydown",ev=>{const p=.04,t={ArrowLeft:[-p,0],ArrowRight:[p,0],ArrowUp:[0,p],ArrowDown:[0,-p]}[ev.key];if(!t)return;ev.preventDefault();s=Math.min(1,Math.max(0,s+t[0]));v=Math.min(1,Math.max(0,v+t[1]));maj()});
    barre.oninput=()=>{h=+barre.value;maj()};
    champ.oninput=()=>{const m=/^#?([0-9a-f]{6})$/i.exec(champ.value.trim());if(m){[h,s,v]=hexVersHsv("#"+m[1].toUpperCase());maj(true)}};
    champ.onkeydown=ev=>{if(ev.key==="Enter")ok.click()};
    el.append(carre,barre,ligne);
    const rec=memo.recents||[];
    if(rec.length){const t=document.createElement("p");t.className="couleurs-fenetre-sous";t.textContent="Récentes";const r=document.createElement("div");r.className="couleurs-fenetre-grille";for(const x of rec){const b=bouton("",()=>prendre(x),{cl:"couleurs-fenetre-teinte",titre:x});b.style.background=x;r.append(b)}el.append(t,r)}
    const t2=document.createElement("p");t2.className="couleurs-fenetre-sous";t2.textContent="Couleurs du jeu";el.append(t2);
    maj();
  }
  el.append(grille);
  document.body.append(el);
  // placée sous la pastille, sans sortir de l'écran
  const r=depuis.getBoundingClientRect(),w=el.offsetWidth,hh=el.offsetHeight;
  let x=Math.min(innerWidth-w-8,Math.max(8,r.left+r.width/2-w/2)),y=r.bottom+8;if(y+hh>innerHeight-8)y=Math.max(8,r.top-hh-8);
  el.style.left=x+scrollX+"px";el.style.top=y+scrollY+"px";
  const dehors=ev=>{if(!el.contains(ev.target)&&ev.target!==depuis)fermerFenetre(false)},clavier=ev=>{if(ev.key==="Escape"){ev.preventDefault();fermerFenetre()}else if(ev.key==="Tab"){const f=[...el.querySelectorAll("button,input,[tabindex]")].filter(x=>!x.disabled);if(!f.length)return;const a=f[0],b=f[f.length-1];if(ev.shiftKey&&document.activeElement===a){ev.preventDefault();b.focus()}else if(!ev.shiftKey&&document.activeElement===b){ev.preventDefault();a.focus()}}};
  setTimeout(()=>document.addEventListener("pointerdown",dehors),0);el.addEventListener("keydown",clavier);
  fenetre={el,depuis,net:()=>document.removeEventListener("pointerdown",dehors)};
  (el.querySelector('[aria-pressed="true"]')||el.querySelector(".couleurs-carre,button")).focus();
}
function changerMode(m){
  fermerFenetre(false);mode=m;sel=[0,0];attente=null;dernier=0;const g=m==="guilde";
  document.querySelectorAll("[data-type]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.type===m));
  $("mannequin").style.display=g?"none":"";$("chat").hidden=!g;$("carteSymboles").hidden=g;$("blocRepartition").hidden=g;
  $("titreTexte").textContent=g?"Le préfixe de ta guilde":"Le nom de l'armor stand";
  $("titreSuite").textContent=g?"Dégradés":"Suites de couleurs";$("titreArrets").textContent=g?"Ton dégradé":"Ta suite";
  document.querySelector('[data-f="k"]').hidden=g;
  const z=$("suites");z.textContent="";
  for(const[n,st]of MODES[m].suites){const b=bouton("",()=>{arrets[mode]=[...st];mettreSuite();dessinerArrets()},{cl:"couleurs-suite"}),i=document.createElement("i");i.style.background=fondDe(st);b.append(i,n);z.append(b)}
  dessinerArrets();poser(doc().t.length);afficher();listes();
}
function listes(){
  const u=$("styles");u.textContent="";
  const vus=memo.styles.filter(s=>mode==="guilde"?!s.f.join("").includes("k"):!s.c.some(c=>c&&c[0]==="#"));
  for(const st of vus){
    const l=document.createElement("li"),b=bouton("",()=>appliquerStyle(st),{cl:"couleurs-prend",titre:"Appliquer ce style ("+st.n+")"}),p=[...st.n].filter(c=>c!==" ").length;let k=0;
    vignette(b,{t:st.n,s:st.n.split("").map(c=>c===" "?RIEN:{c:st.c[Math.min(k,st.c.length-1)],f:st.f[Math.min(k++,st.f.length-1)]})});
    l.append(b,bouton("✕",()=>{memo.styles=memo.styles.filter(x=>x!==st);garderMemo();listes()},{cl:"couleurs-ote",titre:"Supprimer le style "+st.n}));u.append(l);
  }
  $("stylesVide").hidden=vus.length>0;
  const h=$("historique");h.textContent="";const hs=memo.histo.filter(x=>x.m===mode);
  for(const x of hs){
    const d=lire(x.x),l=document.createElement("li"),b=bouton("",()=>{sel=[0,0];changer(d);poser(d.t.length)},{cl:"couleurs-prend",titre:"Reprendre "+d.t});vignette(b,d);
    l.append(b,bouton("✕",()=>{memo.histo=memo.histo.filter(y=>y!==x);garderMemo();listes()},{cl:"couleurs-ote",titre:"Retirer "+d.t+" de l'historique"}));h.append(l);
  }
  $("histoVide").hidden=hs.length>0;
}

/* ---- Mise en place ---- */
for(const k of ORDRE){const b=bouton("&"+k,()=>mettreCouleur(k),{cl:"couleurs-teinte",data:{c:k},titre:COULEURS[k][1]+" (&"+k+")"});b.style.background=COULEURS[k][0];b.style.color=encre(COULEURS[k][0]);$("couleurs").append(b)}
const aspect={l:"font-weight:800",o:"font-style:italic",n:"text-decoration:underline",m:"text-decoration:line-through",k:""};
for(const[f,n]of FORMATS){const b=bouton(n,()=>basculer(f),{data:{f},titre:n+" (&"+f+")"});b.style.cssText=aspect[f];$("formats").append(b)}
$("formats").append(bouton("Tout enlever",()=>styler(()=>({...RIEN})),{titre:"Enlever les couleurs et la mise en forme"}));
for(const k in ECRITURES)$("ecritures").append(bouton(k==="normal"?"Normale":convertir(ECRITURES[k][0],k),()=>mettreEcriture(k),{data:{e:k},titre:ECRITURES[k][0]}));
for(const[k,n]of[["blocs","En blocs"],["mot","Un mot sur deux"],["lettre","Lettre par lettre"]])$("repartition").append(bouton(k==="mot"?"Mot par mot":n,()=>{rep=k;majRep();mettreSuite()},{data:{r:k}}));
function majRep(){document.querySelectorAll("#repartition button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.r===rep))}majRep();
for(const c of CADRES)$("cadres").append(bouton(c[0]+"texte"+c[1],()=>encadrer(c),{cl:"couleurs-signe"}));
for(const[n,l]of SYMBOLES){const h=document.createElement("h3"),z=document.createElement("div");h.textContent=n;z.className="couleurs-symb";for(const x of l)z.append(bouton(x,()=>inserer(x),{cl:"couleurs-signe",titre:"Ajouter "+x}));$("symboles").append(h,z)}
document.querySelectorAll("[data-type]").forEach(b=>b.onclick=()=>changerMode(b.dataset.type));
$("annuler").onclick=()=>reculer(passe,futur);
$("toutPrendre").onclick=()=>{sel=[0,0];poser(doc().t.length);majCible()};
$("copier").onclick=()=>copier(commande(),"Commande copiée");
$("copierTexte").onclick=()=>copier(ecrire(doc()),"Texte copié");
$("garder").onclick=()=>{
  const d=doc(),v=visibles(d.t,0,d.t.length);
  const st={n:d.t.trim(),c:v.map(([i])=>d.s[i].c),f:v.map(([i])=>d.s[i].f),e:ecritureDe(d.t)};
  memo.styles=[st,...memo.styles.filter(x=>JSON.stringify(x)!==JSON.stringify(st))].slice(0,40);garderMemo();listes();dire("Style enregistré");
};
changerMode(mode);

/* ---- Armor stand 3D (chargé à part, pour que l'outil réponde tout de suite) ---- */
import("./couleurs-stand.js").then(m=>m.lanceStand($("mannequin"))).catch(()=>{});
