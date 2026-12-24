(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s);
const LANGS=[['ar','العربية'],['en','English'],['fr','Français'],['es','Español'],['de','Deutsch'],['tr','Türkçe'],['id','Bahasa Indonesia'],['pt','Português'],['ru','Русский'],['hi','हिन्दी']];
const RTL_LANGS=['ar'];
function pickLang(){
  let saved=null;try{saved=localStorage.getItem('lang')}catch(e){}
  const nav=String(navigator.language||navigator.userLanguage||'en').slice(0,2).toLowerCase();
  const bl=(document.body&&document.body.getAttribute('data-lang'))||'';
  const qs=new URLSearchParams(location.search).get('lang')||'';
  const ok=c=>LANGS.some(l=>l[0]===c);
  for(const c of [bl,qs,saved,nav])if(c&&ok(c))return c;
  return 'en';
}
let lang=pickLang();
const I18N=(typeof window!=='undefined'&&window.__I18N)||{};
const I18NP=(typeof window!=='undefined'&&window.__I18N_PATTERNS)||{};
const U=p=>(lang==='ar'?'':'/'+lang)+p;
const HAS_SEO=!!document.getElementById('seo');
const H1=html=>HAS_SEO?('<div class="h1like">'+html+'</div>'):('<h1>'+html+'</h1>');
const t=(ar,en)=>{
  if(lang==='ar')return ar;
  if(lang==='en')return en;
  const m=I18N[lang];
  if(m&&typeof m[en]==='string')return m[en];
  const ps=I18NP[lang];
  if(ps)for(const q of ps){if(q[0].test(en))return en.replace(q[0],q[1])}
  return en;
};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmtSize=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';

/* ---------- lazy libs ---------- */
const libs={pdflib:'/pdf-tools-ar/lib/pdf-lib.min.js',pdfjs:'/pdf-tools-ar/lib/pdf.min.js',bidi:'/pdf-tools-ar/lib/bidi.min.js',docx:'/pdf-tools-ar/lib/docx.js',mammoth:'/pdf-tools-ar/lib/mammoth.browser.min.js',h2c:'/pdf-tools-ar/lib/html2canvas.min.js',jszip:'/pdf-tools-ar/lib/jszip.min.js',tess:'/pdf-tools-ar/lib/tesseract.min.js',fontkit:'/pdf-tools-ar/lib/fontkit.umd.js',arabicRepair:'/pdf-tools-ar/lib/arabic-repair.js'};
let AFONT=null;
/* hidden text layer: order the line so a reader extracts the logical text */
function w2pPrep(s){
  const A=/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/,L=/[A-Za-z\u00C0-\u024F]/;
  const revD=t=>t.replace(/[0-9\u0660-\u0669]+/g,m=>[...m].reverse().join(''));
  let dir='rtl';for(const c of s){if(A.test(c)){dir='rtl';break}if(L.test(c)){dir='ltr';break}}
  if(dir==='rtl'){let o='',i=0;while(i<s.length){if(L.test(s[i])){let j=i;while(j<s.length&&L.test(s[j]))j++;o+=s.slice(i,j).split(' ').reverse().join(' ');i=j}else{let j=i;while(j<s.length&&!L.test(s[j]))j++;o+=revD(s.slice(i,j));i=j}}return o}
  let o='',i=0;while(i<s.length){if(A.test(s[i])){let j=i;while(j<s.length&&(A.test(s[j])||(s[j]===' '&&A.test(s[j+1]||''))))j++;o+=revD([...s.slice(i,j)].reverse().join(''));i=j}else{let j=i;while(j<s.length&&!A.test(s[j]))j++;o+=s.slice(i,j);i=j}}return o
}
const loaded={};
function lib(n){
  if(!loaded[n])loaded[n]=new Promise((res,rej)=>{const s=document.createElement('script');s.src=libs[n];s.onload=res;s.onerror=()=>rej(new Error(t('تعذر تحميل مكوّن','Could not load component')+' '+n));document.head.appendChild(s)}).then(()=>{if(n==='pdfjs')pdfjsLib.GlobalWorkerOptions.workerSrc='/pdf-tools-ar/lib/pdf.worker.min.js'});
  return loaded[n];
}
/* ---------- helpers ---------- */
const AR=/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const ARt=new RegExp(AR.source);
const isRtl=s=>{const a=(s.match(AR)||[]).length;const l=(s.match(/[A-Za-z]/g)||[]).length;return a>l};
const norm=s=>s.replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
function parseRanges(s,total){
  const out=[];
  for(const part of norm(s).split(/[,،;\s]+/).filter(Boolean)){
    const m=part.match(/^(\d+)(?:-(\d+))?$/);
    if(!m)throw new Error(t('نطاق غير صحيح: ','Invalid range: ')+part);
    let a=+m[1],b=m[2]?+m[2]:a;if(a>b)[a,b]=[b,a];
    if(a<1||b>total)throw new Error(t(`أرقام الصفحات من 1 إلى ${total}`,`Page numbers are 1 to ${total}`));
    for(let i=a;i<=b;i++)out.push(i-1);
  }
  if(!out.length)throw new Error(t('اكتب أرقام الصفحات','Enter page numbers'));
  return out;
}
const buf=f=>f.arrayBuffer();
async function openLib(file){await lib('pdflib');try{return await PDFLib.PDFDocument.load(await buf(file),{ignoreEncryption:true})}catch(e){throw new Error(t('الملف ده مش PDF سليم أو متشفّر: ','Not a valid or readable PDF: ')+file.name)}}
const MAXPAGES=300;
async function openJs(file){await lib('pdfjs');try{await lib('bidi')}catch(e){console.warn('bidi unavailable',e)}let pdf;try{pdf=await pdfjsLib.getDocument({data:new Uint8Array(await buf(file))}).promise}catch(e){if(e&&e.name==='PasswordException')throw new Error(t('الملف محمي بباسورد. فُكّ الحماية الأول (افتحه في أي قارئ PDF واعمل نسخة من غير باسورد) وجرّب تاني.','This PDF is password protected. Remove the protection first (open it in any PDF reader and save a copy without a password), then try again.'));throw new Error(t('الملف «'+file.name+'» تالف أو مش PDF سليم، فمقدرناش نفتحه. جرّب تفتحه في قارئ PDF تاني: لو فتح، أعِد تحميله أو احفظه من جديد؛ ولو مش فاتح، الملف نفسه محتاج نسخة سليمة.','"'+file.name+'" is damaged or not a valid PDF, so it could not be opened. Try it in another PDF reader: if it opens, re-download or re-save it; if it does not, the file itself needs a healthy copy.'))}
 if(pdf.numPages>MAXPAGES)throw new Error(t(`الملف فيه ${pdf.numPages} صفحة، والحد الأقصى ${MAXPAGES} صفحة في المرة. قسّمه بأداة «تقسيم PDF» واعمل كل جزء لوحده.`,`This PDF has ${pdf.numPages} pages and the limit is ${MAXPAGES} per run. Split it with Split PDF and handle each part.`));
 return pdf}

/* ---- searchable-pdf helpers: deskew + region picker (2026-12-21) ---- */
function deskewAngle(cv){
  const W=560,H=Math.max(1,Math.round(cv.height*W/cv.width));
  const s=document.createElement('canvas');s.width=W;s.height=H;
  const g=s.getContext('2d',{willReadFrequently:true});g.drawImage(cv,0,0,W,H);
  const d=g.getImageData(0,0,W,H).data;const bin=new Uint8Array(W*H);
  for(let i=0;i<W*H;i++){const p=i*4;bin[i]=((d[p]*.299+d[p+1]*.587+d[p+2]*.114)<140)?1:0}
  let best=0,bestV=-1;
  for(let a=-6;a<=6;a+=0.5){
    const r=a*Math.PI/180,co=Math.cos(r),si=Math.sin(r),off=Math.ceil(W*Math.abs(si))+1;
    const rows=new Float64Array(H+2*off);
    for(let y=0;y<H;y++){const yc=y*co;for(let x=0;x<W;x++){if(!bin[y*W+x])continue;const yy=Math.round(yc-x*si)+off;if(yy>=0&&yy<rows.length)rows[yy]++}}
    let m=0;for(let i=0;i<rows.length;i++)m+=rows[i];m/=rows.length;
    let v=0;for(let i=0;i<rows.length;i++){const dd=rows[i]-m;v+=dd*dd}
    if(v>bestV){bestV=v;best=a}
  }
  return best;
}
function rotateCanvas(cv,deg){
  if(!deg)return cv;
  const r=deg*Math.PI/180,w=cv.width,h=cv.height;
  const nw=Math.ceil(Math.abs(w*Math.cos(r))+Math.abs(h*Math.sin(r)));
  const nh=Math.ceil(Math.abs(w*Math.sin(r))+Math.abs(h*Math.cos(r)));
  const o=document.createElement('canvas');o.width=nw;o.height=nh;
  const g=o.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,nw,nh);
  g.translate(nw/2,nh/2);g.rotate(-r);g.drawImage(cv,-w/2,-h/2);
  return o;
}
function cropCanvas(cv,f,maxW){
  const x=Math.round(f.x*cv.width),y=Math.round(f.y*cv.height);
  const w=Math.max(8,Math.round(f.w*cv.width)),h=Math.max(8,Math.round(f.h*cv.height));
  const sc=Math.min(3,Math.max(1,maxW/w));
  const o=document.createElement('canvas');o.width=Math.round(w*sc);o.height=Math.round(h*sc);
  const g=o.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,o.width,o.height);
  g.imageSmoothingQuality='high';g.drawImage(cv,x,y,w,h,0,0,o.width,o.height);
  return o;
}
function pickRegion(cv){
  return new Promise(res=>{
    const box=document.createElement('div');box.className='cropbox';
    const inner=document.createElement('div');inner.className='cropinner';
    const cv2=document.createElement('canvas');const sc=Math.min(1,820/cv.width);cv2.width=Math.round(cv.width*sc);cv2.height=Math.round(cv.height*sc);
    cv2.getContext('2d').drawImage(cv,0,0,cv2.width,cv2.height);cv2.className='cropcv';
    const sel=document.createElement('div');sel.className='cropsel';sel.style.display='none';
    const bar=document.createElement('div');bar.className='cropbar';
    const hint=document.createElement('span');hint.textContent=t('اسحب بإصبعك حول الجزء المهم','Drag around the important part');
    const bAll=document.createElement('button');bAll.type='button';bAll.textContent=t('الصفحة كلها','Whole page');
    const bOk=document.createElement('button');bOk.type='button';bOk.className='pri';bOk.textContent=t('اقرا الجزء ده','Read this part');
    bar.append(hint,bAll,bOk);inner.append(cv2,sel,bar);box.appendChild(inner);document.body.appendChild(box);
    let a=null,cur=null;
    const rect=()=>cv2.getBoundingClientRect();
    const pos=e=>{const r=rect();const p=e.touches?e.touches[0]:e;return{x:Math.min(Math.max(0,(p.clientX-r.left)/r.width),1),y:Math.min(Math.max(0,(p.clientY-r.top)/r.height),1)}};
    const draw=()=>{if(!a||!cur){sel.style.display='none';return}
      const x=Math.min(a.x,cur.x),y=Math.min(a.y,cur.y),w=Math.abs(cur.x-a.x),h=Math.abs(cur.y-a.y);
      sel.style.display='block';sel.style.left=(x*100)+'%';sel.style.top=(y*100)+'%';sel.style.width=(w*100)+'%';sel.style.height=(h*100)+'%'};
    const down=e=>{e.preventDefault();a=pos(e);cur=a;draw()};
    const move=e=>{if(!a)return;e.preventDefault();cur=pos(e);draw()};
    let last=null;
    const up=e=>{if(!a)return;e.preventDefault();cur=pos(e);draw();
      const x=Math.min(a.x,cur.x),y=Math.min(a.y,cur.y),w=Math.abs(cur.x-a.x),h=Math.abs(cur.y-a.y);
      if(w>0.02&&h>0.02)last={x,y,w,h};
      a=null;cur=null};
    cv2.addEventListener('pointerdown',down);cv2.addEventListener('pointermove',move);cv2.addEventListener('pointerup',up);
    const close=v=>{box.remove();res(v)};
    bAll.onclick=()=>close(null);
    bOk.onclick=()=>close(last);
  });
}
async function renderPage(pdf,n,scale){
  const p=await pdf.getPage(n);let vp=p.getViewport({scale});
  const max=16e6;if(vp.width*vp.height>max){scale*=Math.sqrt(max/(vp.width*vp.height));vp=p.getViewport({scale})}
  const c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  await p.render({canvasContext:x,viewport:vp}).promise;return c;
}
const toBlob=(c,type,q)=>new Promise(r=>c.toBlob(r,type,q));
const u8=async(c,type,q)=>new Uint8Array(await (await toBlob(c,type,q)).arrayBuffer());
function textCanvas(text,px,color,bold){
  const c=document.createElement('canvas'),x=c.getContext('2d');
  const f=(bold?'bold ':'')+px+'px "Segoe UI",Tahoma,"Noto Sans Arabic",Arial,sans-serif';
  x.font=f;const w=Math.ceil(x.measureText(text).width)+16;c.width=w;c.height=Math.ceil(px*1.5);
  x.font=f;x.fillStyle=color;x.textBaseline='middle';x.textAlign='center';x.fillText(text,w/2,c.height/2);return c;
}
async function loadImage(file){
  const url=URL.createObjectURL(file);
  try{const im=new Image();im.src=url;await im.decode();return im}catch(e){throw new Error(t('صورة غير مدعومة: ','Unsupported image: ')+file.name)}
  finally{setTimeout(()=>URL.revokeObjectURL(url),5000)}
}
async function imageToCanvas(file,maxDim){
  const im=await loadImage(file);let w=im.naturalWidth,h=im.naturalHeight;
  const k=Math.min(1,maxDim/Math.max(w,h));w=Math.round(w*k);h=Math.round(h*k);
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(im,0,0,w,h);return c;
}
const base=n=>n.replace(/\.[^.]+$/,'');
/* original font family from the PDF, as a Word font name: "ABCDEF+NotoNaskhArabic-Bold" -> "Noto Naskh Arabic" */
function famName(n){if(!n)return '';let s=String(n).replace(/^[A-Z]{6}\+/,'').replace(/[,]/g,' ');
  s=s.replace(/[-_](Regular|Bold|Italic|Oblique|Medium|SemiBold|Light|Black|Thin|ExtraBold|ExtraLight|Condensed|CondensedBold|SemiCondensed)$/i,'');
  s=s.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2');
  return s.replace(/\s+/g,' ').trim();}
const pdfBlob=bytes=>new Blob([bytes],{type:'application/pdf'});
async function saveDoc(d){return pdfBlob(await d.save())}
async function shrinkPdfImages(d,q,maxPx,prog){
  const ctx=d.context;const PN=PDFLib.PDFName,PRS=PDFLib.PDFRawStream,PD=PDFLib.PDFDict,PNUM=PDFLib.PDFNumber;
  const N=k=>PN.of(k);const str=o=>{try{return o&&o.asString?o.asString():String(o)}catch(e){return ''}};
  const jobs=[];
  for(const [ref,obj] of ctx.enumerateIndirectObjects()){
    try{
      if(!(obj instanceof PRS))continue;
      const dict=obj.dict;if(!dict)continue;
      if(!/\/Image/.test(str(dict.get(N('Subtype')))))continue;
      if(dict.get(N('SMask'))||dict.get(N('Mask')))continue;
      if(!/\/DCTDecode/.test(str(dict.get(N('Filter')))))continue;
      const w=dict.get(N('Width')),h=dict.get(N('Height'));
      const W=w&&w.asNumber?w.asNumber():0,H=h&&h.asNumber?h.asNumber():0;
      if(!W||!H)continue;
      if(!obj.contents||obj.contents.length<30000)continue;
      jobs.push({ref,dict,bytes:obj.contents,W,H});
    }catch(e){}
  }
  let done=0,changed=0;
  for(const j of jobs){
    try{
      const scale=Math.min(1,maxPx/Math.max(j.W,j.H));
      const bmp=await createImageBitmap(new Blob([j.bytes],{type:'image/jpeg'}));
      const w2=Math.max(1,Math.round(bmp.width*scale)),h2=Math.max(1,Math.round(bmp.height*scale));
      const cv=document.createElement('canvas');cv.width=w2;cv.height=h2;
      cv.getContext('2d').drawImage(bmp,0,0,w2,h2);
      if(bmp.close)bmp.close();
      const nb=await u8(cv,'image/jpeg',q);cv.width=cv.height=1;
      if(nb.length>=j.bytes.length)continue;
      const m=new Map();
      m.set(N('Type'),N('XObject'));m.set(N('Subtype'),N('Image'));
      m.set(N('Width'),PNUM.of(w2));m.set(N('Height'),PNUM.of(h2));
      m.set(N('ColorSpace'),N('DeviceRGB'));m.set(N('BitsPerComponent'),PNUM.of(8));
      m.set(N('Filter'),N('DCTDecode'));m.set(N('Length'),PNUM.of(nb.length));
      ctx.assign(j.ref,PRS.of(PD.fromMapWithContext(m,ctx),nb));
      changed++;
    }catch(e){console.warn('img skip',e)}
    done++;if(prog)prog(done/Math.max(1,jobs.length));
  }
  return changed;
}


/* ---------- text extraction (shared by pdf->word / txt) ---------- */
const PFR=/[\uFB50-\uFDFF\uFE70-\uFEFF]/;
const JUNK=/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\uE000-\uF8FF\uFFFD\uFEFF\u200E\u200F\u202A-\u202E]/g;
const MIR={'\u00AB':'\u00BB','\u00BB':'\u00AB','(' :')',')':'(','[':']',']':'[','{':'}','}':'{','<':'>','>':'<'};const nfk=s=>s.replace(/[\uFB50-\uFDFF\uFE70-\uFEFF]+/g,m=>m.normalize('NFKC'));
const revVis=s=>[...s].reverse().join('').replace(/[A-Za-z0-9]+/g,m=>[...m].reverse().join(''));
/* real UAX#9 (bidi-js) replaces the hand-rolled reversal: visual -> logical */
let _BIDI=null;const BIDI=()=>{if(!_BIDI&&typeof bidi_js==='function')_BIDI=bidi_js();return _BIDI};
function bidiApply(s,levels){const arr=[...s];const segs=BIDI().getReorderSegments(s,levels);for(let i=segs.length-1;i>=0;i--){const a=segs[i][0],b=segs[i][1];const part=arr.slice(a,b+1).reverse();arr.splice(a,b-a+1,...part)}return arr.join('')}
const vis2log=s=>{const B=BIDI();if(!B)return revVis(s);try{const lv=B.getEmbeddingLevels(s,{defaultDirection:'rtl'});return bidiApply(s,lv).replace(/[()\[\]{}<>«»]/g,c=>B.getMirroredCharacter(c)||c)}catch(e){return revVis(s)}};
const MARK=/^[\u064B-\u065F\u0670\u06D6-\u06ED\u0610-\u061A]/;
const arScore=s=>(s.match(/ال/g)||[]).length*2+(s.match(/(?:^|\s)(?:في|من|على|إلى|أن|هذا|ما|لا|عن)(?=\s|$)/g)||[]).length*3;
/* decide per page whether Arabic strings are stored in visual (reversed) order */
function fixPageText(items){
  const ar=items.filter(i=>ARt.test(i.raw));
  if(!ar.length){items.forEach(i=>i.s=i.raw.replace(JUNK,''));return 0}
  let hasPF=false,f=0,r=0;
  for(const i of ar){if(PFR.test(i.raw))hasPF=true;f+=arScore(nfk(i.raw));r+=arScore(nfk(vis2log(i.raw)))}
  const reverse=hasPF?(r>f):(r>f*1.5&&r>=4);
  let junk=0,tot=0;
  for(const i of items){let n=(ARt.test(i.raw)&&reverse)?nfk(vis2log(i.raw)):nfk(i.raw);tot+=n.length;const c=n.replace(JUNK,'');junk+=n.length-c.length;i.s=c.replace(/\u0640/g,'').replace(/\s+(?=[\u064B-\u065F\u0670])/g,'');if(/\u0640/.test(c)&&!i.s)i.nogap=true;const _z=i.s.replace(/ملسو هيلع هللا ىلص/g,'ﷺ').replace(/اهلل/g,'الله').replace(/ا(?=الله)/g,'');i.s=_z}
  return tot?junk/tot:0;
}
const OCRSCALE=3.2;
const SPSCALE=2.78;
const MOJI=/[\u063B-\u063F]/g;
function pageIsBroken(items,junk){
  const txt=items.map(i=>i.s).join(' ');const letters=(txt.match(/[\u0600-\u06FF]/g)||[]).length;
  if(txt.replace(/\s/g,'').length<5)return 'empty';
  if(junk>.15)return 'junk';
  const m=(txt.match(MOJI)||[]).length,tt=(txt.match(/\u0640/g)||[]).length;
  if(letters>20&&(m>=3||tt>letters*.02))return 'encoding';
  return '';
}

/* per-glyph positions from pdf.js operator list: lets us attach every diacritic to its own letter by position */
const MKS=/^[\u064B-\u065F\u0670\u06D6-\u06ED]+$/;
async function glyphItems(page,ats){
  const ol=await page.getOperatorList();const O=pdfjsLib.OPS;
  const mul=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]];
  let ctm=[1,0,0,1,0,0];const st=[];let rm=0;let fc='';const hx=(r,g,b)=>{r=Math.round(r);g=Math.round(g);b=Math.round(b);return (r<45&&g<45&&b<45)?'':[r,g,b].map(v=>Math.max(0,Math.min(255,v)).toString(16).padStart(2,'0')).join('')};let tm=[1,0,0,1,0,0],tlm=tm,fs=1,fname='',cs=0,ws=0,hs=1,lead=0,rise=0;const out=[];const fcache={};
  const move=(tx,ty)=>{tlm=mul([1,0,0,1,tx,ty],tlm);tm=tlm};const mcs=[];let spanN=0;
  for(let k=0;k<ol.fnArray.length;k++){
    const op=ol.fnArray[k],a=ol.argsArray[k];
    if(op===O.save)st.push([ctm,fc]);else if(op===O.restore){if(st.length)[ctm,fc]=st.pop()}
    else if(op===O.setFillRGBColor)fc=hx(a[0],a[1],a[2]);
    else if(op===O.setFillGray)fc=hx(a[0],a[0],a[0]);
    else if(op===O.setFillCMYKColor){const [c,m,y,k]=a.map(v=>v>1?v/255:v);fc=hx(255*(1-c)*(1-k),255*(1-m)*(1-k),255*(1-y)*(1-k))}
    else if(op===O.transform)ctm=mul(a,ctm);
    else if(op===O.beginText){tm=[1,0,0,1,0,0];tlm=tm}
    else if(op===O.setTextMatrix){tm=a.slice();tlm=tm}
    else if(op===O.moveText)move(a[0],a[1]);
    else if(op===O.setLeadingMoveText){lead=-a[1];move(a[0],a[1])}
    else if(op===O.beginMarkedContentProps){if(a&&a[0]==='Span'){mcs.push({id:spanN,at:ats?ats[spanN]:null});spanN++}else mcs.push(null)}
    else if(op===O.beginMarkedContent)mcs.push(null);
    else if(op===O.endMarkedContent)mcs.pop();
    else if(op===O.nextLine)move(0,-lead);
    else if(op===O.setLeading)lead=a[0];
    else if(op===O.setFont){fname=a[0];fs=a[1]}
    else if(op===O.setCharSpacing)cs=a[0];
    else if(op===O.setWordSpacing)ws=a[0];
    else if(op===O.setHScale)hs=a[0]/100;
    else if(op===O.setTextRise)rise=a[0];
    else if(op===O.setTextRenderingMode)rm=a[0];
    else if(op===O.showText||op===O.showSpacedText){
      let f=fcache[fname];if(f===undefined){try{f=page.commonObjs.get(fname)}catch(e){f=null}fcache[fname]=f}
      const bold=!!(f&&(f.bold||/bold|black|heavy/i.test(f.name||'')));
      for(const g of a[0]){
        if(typeof g==='number'){tm=mul([1,0,0,1,-g/1000*fs*hs,0],tm);continue}
        const adv=((g.width||0)*fs/1000+cs+(g.isSpace?ws:0))*hs;
        const t0=mul([fs*hs,0,0,fs,0,rise],mul(tm,ctm));
        const t1=mul([1,0,0,1,adv,0],tm);const e=mul(t1,ctm);
        const x0=t0[4],x1=e[4];
        {let sp=null;for(let q=mcs.length-1;q>=0;q--)if(mcs[q]){sp=mcs[q];break}
        out.push({u:g.unicode||'',x:Math.min(x0,x1),w:Math.abs(x1-x0),y:t0[5],h:Math.hypot(t0[0],t0[1]),bold,col:fc,sp:sp?sp.id:-1,at:sp?sp.at:null})}
        tm=t1;
      }
    }
  }
  out.spanCount=spanN;return out;
}
/* Chrome/Skia draws shaped text as Type3 glyphs and records the real characters of each run in /ActualText.
   pdf.js drops that property, so read it from the page's own content stream (in order of the /Span marks). */
async function pageActualTexts(pdf,n){
  try{await lib('pdflib');
    if(!pdf.__pl)pdf.__pl=await PDFLib.PDFDocument.load(await pdf.getData(),{ignoreEncryption:true,updateMetadata:false});
    const doc=pdf.__pl,pg=doc.getPage(n-1),ctx=doc.context;const c=pg.node.Contents();
    const refs=c instanceof PDFLib.PDFArray?c.asArray():[pg.node.get(PDFLib.PDFName.of('Contents'))];
    let s='';for(const r of refs){const st=ctx.lookup(r);const raw=st instanceof PDFLib.PDFRawStream?PDFLib.decodePDFRawStream(st).decode():st.getContents();s+=new TextDecoder('latin1').decode(raw)+'\n'}
    const out=[],re=/\/Span\s*<<(.*?)>>\s*BDC/gs;let m;
    while((m=re.exec(s))){const am=/\/ActualText\s*<([0-9A-Fa-f\s]*)>/.exec(m[1]);let t=null;
      if(am){const h=am[1].replace(/\s+/g,'');let u='';for(let i=0;i+3<h.length;i+=4)u+=String.fromCharCode(parseInt(h.slice(i,i+4),16));t=u.replace(/^\uFEFF/,'')}
      out.push(t)}
    return out}catch(e){return null}
}
/* for every glyph the font gave no character (U+0000): the span's ActualText minus what its other glyphs already decoded */
function actualFill(g){
  const by=new Map();for(const q of g)if(q.sp>=0&&q.at!=null){(by.get(q.sp)||by.set(q.sp,[]).get(q.sp)).push(q)}
  for(const [,gs] of by){
    const zeros=gs.filter(q=>q.u==='\u0000'||q.u==='');if(!zeros.length)continue;
    let rest=[...gs[0].at.normalize('NFKC')];
    for(const q of gs){if(q.u==='\u0000'||q.u==='')continue;for(const ch of [...q.u.normalize('NFKC')]){if(/\s/.test(ch))continue;const i=rest.indexOf(ch);if(i>=0)rest.splice(i,1)}}
    rest=rest.filter(ch=>!/\s/.test(ch));
    zeros.forEach((q,i)=>{q.fill=i===0?rest.join(''):''});
  }
}
const MORD=c=>c==='\u0651'?0:c==='\u0670'?3:/[\u064B-\u064D]/.test(c)?2:1;
/* «الله»: the lam-lam-heh ligature is drawn as one glyph, so its marks (shadda+fatha) arrive after the
   final ه and out of order. Put the shadda and the vowel it carries back on the lam before the ه. */
const ALLAHM=/(ا?لله)([\u064B-\u065F\u0670]*)/g;
function fixAllah(s){
  if(!s||s.indexOf('لله')<0)return s;
  return s.replace(ALLAHM,(m,base,marks)=>{
    if(!marks)return m;
    const ms=[...marks],si=ms.indexOf('\u0651');
    if(si<0)return m;
    const vi=ms.findIndex((c,i)=>i!==si&&/[\u064E\u064F\u0650]/.test(c));
    let rest=ms.filter((c,i)=>c!=='\u0651'&&i!==vi),pre='';
    /* «لله» without the alef carries a kasra on each lam: the first one belongs before the ligature */
    if(base.length===3&&rest.filter(c=>c==='\u0650').length>1){const k=rest.indexOf('\u0650');rest=rest.slice(0,k).concat(rest.slice(k+1));pre='\u0650'}
    return base[0]+pre+base.slice(1,-1)+'\u0651'+(vi>=0?ms[vi]:'')+'ه'+rest.join('');
  });
}
/* «لَا»/«لَإِ»: a lam + alef ligature is drawn as one glyph, so the marks of both letters arrive after the
   alef, in the wrong place. Put back on the lam every mark the alef cannot carry. */
const LAMM=/(\u0644)([\u0627\u0623\u0625\u0622])([\u064B-\u065F\u0670\u06D6-\u06ED]+)/g;
function fixLamMarks(s){
  if(!s||s.indexOf('\u0644')<0)return s;
  return s.replace(LAMM,(m,lam,alef,marks)=>{
    const bare=alef==='\u0627';const keep=[],move=[];
    for(const c of marks){
      /* a bare alef only ever carries the fathatan; the hamza carriers also carry the vowels and the madda */
      const ok=bare?c==='\u064B':/[\u064B-\u0650\u0653]/.test(c);
      (ok?keep:move).push(c);
    }
    return move.length?lam+move.join('')+alef+keep.join(''):m;
  });
}
/* normalize one glyph's unicode: presentation forms -> base letters (logical), visual multi-char runs -> logical */
function glyphUni(u){
  if(!u)return '';
  /* a single presentation-form char is kept as is (the page pass normalizes it and uses it to spot
     visual-order pages); a run of several chars is stored right-to-left, so put it back in logical order */
  if([...u].length>1&&/^[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]+$/.test(u))return u.normalize('NFKC');
  return u;
}
/* how badly are marks attached? vowels stacked on one letter, or a vowel on a letter that cannot carry one */
const BADV=/[\u0627\u0622\u0671]/;
function markBad(t){
  let bad=0;
  for(const m of String(t||'').matchAll(/([\u0621-\u064A\u0671-\u06D3])([\u064B-\u065F\u0670\u06D6-\u06ED]*)/g)){
    const l=m[1],mk=m[2];if(!mk)continue;
    const v=[...mk].filter(c=>/[\u064B-\u0650\u0652\u0670]/.test(c)).length;
    if(v>1)bad+=2;
    if(v&&BADV.test(l))bad+=3;
  }
  return bad;
}
/* build line items from the content stream's own glyph order: a mark glyph is drawn just before the letter it
   sits on, so walking the drawing order and handing pending marks to the next letter attaches them exactly */
function glyphsToItems(gl){
  const isMark=u=>{const x=u.replace(/\s+/g,'');return !!x&&MKS.test(x)};
  const near=(m,b)=>{const cx=m.x+m.w/2,dy=Math.abs(b.y-m.y);if(dy>1.6*Math.max(b.h,m.h))return false;
    const d=cx<b.x?b.x-cx:cx>b.x+b.w?cx-b.x-b.w:0;return d<=.9*Math.max(b.h,m.h)};
  const bases=[],lost=[];let pend=[],last=null;
  for(const g of gl){
    const u=glyphUni(g.u);
    if(!u||/^[\u0000-\u0008\u000B-\u001F\u007F-\u009F]+$/.test(u)){/* a glyph the file gives no character for: keep its width so the word is not split in two, and let
             the marks drawn for it stay with it instead of drifting onto the neighbouring letter */
      if(g.w>.5){bases.push({s:'',x:g.x,w:g.w,y:g.y,h:g.h,bold:g.bold,col:g.col,marks:[],space:true,nul:true});lost.push({x:g.x,w:g.w,y:g.y,h:g.h})}
      else bases.push({s:'',x:g.x,w:0,y:g.y,h:g.h,bold:g.bold,col:g.col,marks:[],space:true,nul:true})
      pend=[];last=null;
      continue}
    if(/^\s+$/.test(u)){
      if(pend.length&&last)last.marks.push(...pend);pend=[];
      const sp={s:' ',x:g.x,w:g.w||0,y:g.y,h:g.h,bold:g.bold,col:g.col,marks:[],space:true};
      bases.push(sp);last=null;continue}
    const nm=u.normalize('NFKC');
    if(isMark(nm)){pend.push({...g,u:nm.replace(/\s+/g,'')});continue}
    const b={s:u,x:g.x,w:g.w,y:g.y,h:g.h,bold:g.bold,col:g.col,marks:[]};
    for(const m of pend){
      const cx0=m.x+m.w/2;
      if(!(cx0>=b.x-.6&&cx0<=b.x+b.w+.6)&&lost.some(L=>Math.abs(L.y-m.y)<1.6*L.h&&cx0>=L.x-.6&&cx0<=L.x+L.w+.6))continue; /* its letter is unreadable (unless the mark also sits over the readable letter it is about to join: LibreOffice emits a stray control glyph next to a letter) */
      if(near(m,b))b.marks.push(m);
      else{let best=null,bd=1e9;const cx=m.x+m.w/2;
        for(const p of bases){if(p.space||!near(m,p))continue;const d=cx<p.x?p.x-cx:cx>p.x+p.w?cx-p.x-p.w:0;if(d<bd){bd=d;best=p}}
        (best||b).marks.push(m)}
    }
    pend=[];bases.push(b);last=b;
  }
  if(pend.length&&last)last.marks.push(...pend);
  const res=[];
  for(const b of bases){
    /* the font may already carry a mark inside the glyph's own character (e.g. a lam-alef-hamza glyph
       mapped to «إِ»): the same mark is often also drawn as a separate glyph, which would double it */
    let mk=b.marks.map(m=>m.u).join('');
    if(mk&&b.s){const have=new Set([...b.s]);mk=[...mk].filter(c=>!have.has(c)).join('')}
    const ms=[...mk].sort((p,q)=>MORD(p)-MORD(q)).join('');
    let raw;
    const nrm=b.s?[...b.s.normalize('NFKC')]:[];
    if(b.w>0&&nrm.length===2&&/^[\u0600-\u06FF]{2}$/.test(nrm.join(''))&&b.marks.length){
      /* a two-letter ligature (lam + alef): the marks are drawn after it, but each one belongs to the
         letter it sits over - split them by position instead of piling them after the whole ligature */
      const cs=nrm;const mid=b.x+b.w/2;const have=new Set(cs);let a='',z='';
      for(const m of b.marks){if(have.has(m.u))continue;((m.x+m.w/2)>mid?a+=m.u:z+=m.u)}
      raw=cs[0]+[...a].sort((p,q)=>MORD(p)-MORD(q)).join('')+cs[1]+[...z].sort((p,q)=>MORD(p)-MORD(q)).join('');
    }else{raw=(b.nul?'\u0000':b.s+ms).replace(/\u0640/g,'');}
    raw=raw.replace(/\u0640/g,'');
    if(!raw)continue;
    res.push({raw,s:raw,x:b.x,w:b.w,y:b.y,h:b.h,bold:b.bold,col:b.col,glyph:true});
  }
  return res;
}
const pf=x=>x.replace(/ا(?=الله)/g,'').replace(/\u0640/g,'');
/* a font whose glyphs carry Latin codes puts stray Latin letters inside Arabic words
   (e.g. «مُحَGمَّدٌ») — they are artefacts, not content, so drop them */
/* lam-alef ligature split in visual order: «األزمات» instead of «الأزمات». The swap is deterministic, not a guess. */
const fixLamAlef=t=>String(t)
  .replace(/\u0627([\u0623\u0625\u0622])\u0644/g,(m,h)=>'\u0627\u0644'+h)
  .replace(/\u0627([\u0623\u0625\u0622])/g,'$1');
const lamAlefLeft=t=>{const m=String(t).match(/[\u0627][\u0623\u0625\u0622]/g);return m?m.length:0};
const stripGlyphJunk=t=>String(t).replace(/(?<=[\u0600-\u06FF])[A-Za-z](?![A-Za-z0-9])|(?<![A-Za-z0-9])[A-Za-z](?=[\u0600-\u06FF])/g,'');
async function extractPages(pdf,prog,only,glyphMode){
  const pages=[];const list=only||Array.from({length:pdf.numPages},(_,i)=>i+1);
  for(let k=0;k<list.length;k++){const n=list[k];
    prog(k/list.length,t(`قراءة الصفحة ${n} من ${pdf.numPages}`,`Reading page ${n} of ${pdf.numPages}`));
    const page=await pdf.getPage(n);const vp=page.getViewport({scale:1});const tc=await page.getTextContent({disableCombineTextItems:true});
    try{await page.getOperatorList()}catch(e){}
    const items=[];
    if(glyphMode){for(const it of glyphsToItems(await glyphItems(page)))items.push(it)}
    let gcol=null;if(!glyphMode){try{gcol=await glyphItems(page)}catch(e){}
      if(gcol&&tc.items.some(i=>typeof i.str==='string'&&i.str.indexOf('\u0000')>=0)){
        try{const ats=await pageActualTexts(pdf,n);if(ats){const g2=await glyphItems(page,ats);if(g2.spanCount===ats.length){actualFill(g2);gcol=g2}}}catch(e){}}}
    if(!glyphMode)for(let it of tc.items){
      if(typeof it.str!=='string'||!it.str)continue;
      const tr=it.transform;
      if(gcol&&it.str.indexOf('\u0000')>=0){let q=null,bd=1e9;for(const z of gcol){if(z.fill===undefined||Math.abs(z.y-tr[5])>=2)continue;const d=Math.abs(z.x-tr[4])+Math.abs(z.w-(it.width||0))*.01;if(d<bd){bd=d;q=z}}if(q&&bd<1&&it.str==='\u0000'){it={...it,str:q.fill};q.used=1}}
      if(!it.str)continue;const h=Math.hypot(tr[0],tr[1])||it.height||10;
      let bold=false,fname='';try{const f=page.commonObjs.get(it.fontName);bold=!!(f&&(f.bold||/bold|black|heavy/i.test(f.name||'')));fname=famName(f&&f.name)}catch(e){}
      let col='';if(gcol){const g=gcol.find(q=>q.col&&Math.abs(q.y-tr[5])<2&&q.x>=tr[4]-1&&q.x<=tr[4]+(it.width||0)+1);if(g)col=g.col}
      items.push({raw:it.str,x:tr[4],y:tr[5],h,w:it.width||0,bold,col,fn:fname,_f:it.fontName});
    }
    /* the font objects load asynchronously: give them a moment, then read the real family names */
    if(!glyphMode&&items.some(i=>!i.fn)){
      const grab=()=>{for(const it of items){if(it.fn||!it._f)continue;try{const f=page.commonObjs.get(it._f);const nm=famName(f&&f.name);if(nm)it.fn=nm}catch(e){}}};
      grab();if(items.some(i=>!i.fn)){await new Promise(r=>setTimeout(r,150));grab()}
    }
    /* pdf.js hands back presentation forms (\uFB50-\uFDFF / \uFE70-\uFEFF: \uFE71 \uFEA0 ...) laid out visually.
       Folding them to their base letters with NFKC first makes every later step (direction, ordering, marks) see real Arabic. */
    for(const it of items){if(it.raw&&/[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(it.raw))it.raw=it.raw.normalize('NFKC')}
    const mkCount=items.filter(i=>/^[\u064B-\u065F\u0670\u06D6-\u06ED]+$/.test(i.raw)).length;
    const pfPage=items.filter(i=>/[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(i.raw)).length>Math.max(2,items.length*.3);
    const junk=glyphMode?0:fixPageText(items);if(glyphMode)for(const i of items)i.s=i.raw.normalize('NFKC').replace(JUNK,'').replace(/ملسو هيلع هللا ىلص/g,'ﷺ').replace(/اهلل/g,'الله').replace(/ا(?=الله)/g,'');const why=pageIsBroken(items,junk);
    /* diacritics: glue every free-standing mark onto the letter it sits over, then drop bogus space items */
    {const LET=/[^\s\u064B-\u065F\u0670\u06D6-\u06ED]/;
     const base=items.filter(i=>i.s&&LET.test(i.s));
     for(const it of items){if(!it.s||LET.test(it.s))continue;
       const mk=it.s.replace(/\s+/g,'');if(!mk)continue;let best=null,bd=1e9;
       const cx0=it.x+it.w/2;
       for(const b of base){const dy=Math.abs(b.y-it.y);if(dy>1.6*Math.max(b.h,it.h))continue;
         const cx=it.x+it.w/2,d=cx<b.x?b.x-cx:cx>b.x+b.w?cx-b.x-b.w:0;
         const inside=cx0>=b.x-.5&&cx0<=b.x+b.w+.5;
         const sc=(inside?0:10)+d+dy*.15;if(sc<bd){bd=sc;best=b}}
       if(best){
         /* a ligature item (lam + alef, lam-lam-heh) carries several letters: the mark belongs to the letter
            it sits over, so put it back there instead of piling every mark after the whole ligature */
         const cs=[...best.s];
         if(best.w>0&&cs.length>=2&&/^[\u0600-\u06FF]+$/.test(best.s)){
           const seg=best.w/cs.length;let k=Math.floor((best.x+best.w-cx0)/seg);
           k=Math.min(cs.length-1,Math.max(0,k));let pos=k+1;while(pos<cs.length&&MARK.test(cs[pos]))pos++;
           cs.splice(pos,0,...mk);best.s=cs.join('');
         }else best.s+=mk;
         it.s=''}}
     for(const it of items)if(it.s&&/^\s+$/.test(it.s))it.sp=true}
    for(let k=items.length-1;k>=0;k--){const it=items[k];if(!it.s&&it.w<.05)items.splice(k,1)}
    items.sort((a,b)=>b.y-a.y||a.x-b.x);
    const pageAr=/[\u0600-\u06FF]/.test(items.map(i=>i.raw).join(''));
    const lines=[];
    for(const it of items){
      const L=lines.find(l=>Math.abs(l.y-it.y)<Math.max(2,.45*Math.min(l.h,it.h)));
      if(L){L.items.push(it);L.h=Math.max(L.h,it.h)}else lines.push({y:it.y,h:it.h,items:[it]});
    }
    lines.sort((a,b)=>b.y-a.y);
    /* keep only real word gaps: a space item must be about the line's usual space width and not hidden under a glyph */
    for(const L of lines){const sps=L.items.filter(i=>i.sp&&i.s);
      if(!sps.length)continue;const ws=sps.map(i=>i.w).sort((a,b)=>a-b);const med=ws[ws.length>>1];
      L.items=L.items.filter(it=>{if(!(it.sp&&it.s))return true;if(it.w<.6*med)return false;
        return !L.items.some(o=>o!==it&&o.s&&!o.sp&&o.x<it.x+.4&&o.x+o.w>it.x+it.w-.3)})}
    const mir=t=>t.replace(/[\u00AB\u00BB()\[\]{}<>]/g,c=>MIR[c]||c);
    for(const L of lines){
      const hasSp=L.items.some(i=>i.sp&&i.s&&/^\s+$/.test(i.s));const gthr=hasSp?.25:.13;
      /* glyph-level items: a line's own median letter gap tells us how wide a word space must be on this page */
      {const gp=[];for(let q=1;q<L.items.length;q++){const a1=L.items[q-1],b1=L.items[q];const g=L.rtl?a1.x-(b1.x+b1.w):b1.x-(a1.x+a1.w);if(g>-0.5&&g<2*L.h)gp.push(g)}
       gp.sort((x,y)=>x-y);const md=gp.length?gp[gp.length>>1]:0;const p75=gp.length?gp[Math.floor(gp.length*.75)]:0;const cut=(md+p75)/2/(L.h||10);L.gthr=Math.max(.2,Math.min(.9,cut))}
      const all=L.items.map(i=>i.s).join('');/* on an Arabic page a line carrying any Arabic is laid out right-to-left, even when Latin letters outnumber it (\u0628\u0640PDF) */L.rtl=isRtl(all)||(pageAr&&/[\u0600-\u06FF]/.test(all));
      L.items.sort((a,b)=>L.rtl?((Math.round(b.x*2)-Math.round(a.x*2))||(b.w-a.w)):(a.x-b.x));
      /* ASCII digit runs keep their left-to-right reading order inside an RTL line */
      if(L.rtl){const dg=i=>/^[0-9]+$/.test(i.s);let k=0;
        while(k<L.items.length){if(!dg(L.items[k])){k++;continue}let j=k;
          while(j<L.items.length){const t=(L.items[j].s||'').trim();
            if(dg(L.items[j])){j++;continue}
            /* a decimal separator between two digits belongs to the number, so 1.5 is not read as 5.1 */
            if(/^[.,]$/.test(t)&&j+1<L.items.length&&dg(L.items[j+1])){j++;continue}
            break}
          if(j-k>1)L.items.splice(k,j-k,...L.items.slice(k,j).reverse());k=j}}
      /* Latin words and number groups (dates, 2026, PDF, Word) read left-to-right too: re-sort those runs by x ascending */
      if(L.rtl){const LTR=/^[A-Za-z0-9][A-Za-z0-9]*[.,:;!?%\/-]?$/;let k=0;
        while(k<L.items.length){const s0=(L.items[k].s||'').trim();if(!s0||!LTR.test(s0)){k++;continue}
          let j=k+1;while(j<L.items.length){const t=(L.items[j].s||'').trim();
            if(LTR.test(t)){j++;continue}
            if(L.items[j].sp&&j+1<L.items.length&&LTR.test((L.items[j+1].s||'').trim())){j++;continue}
            /* glyph-level items carry their own x: a plain word gap (no space item) is still the same phrase */
            const pv=L.items[j-1],nx=L.items[j];
            const nt=(nx.s||'').trim();
            if((LTR.test(nt)||/^[.,:;!?]$/.test(nt))&&Math.abs(pv.x-(nx.x+nx.w))<0.45*L.h){j++;continue}
            break}
          if(j-k>1){const sl=L.items.slice(k,j).sort((a,b)=>a.x-b.x);
            /* a full stop that ends the phrase is drawn at the visual left of it in a right-to-left line: put it back at the end */
            if(sl.length>2&&/^[.,:;!?]$/.test((sl[0].s||'').trim())&&!/^[.,:;!?]$/.test((sl[1].s||'').trim()))sl.push(sl.shift());
            L.items.splice(k,j-k,...sl)}k=j}}
            if(window.__D5){const j=L.items.map(i=>i.s||'').join('');if(/عل ى|الت ي/.test(j)&&window.__D5.length<3)window.__D5.push({h:+L.h.toFixed(1),order:j.slice(0,80),items:L.items.map(i=>[i.s,+i.x.toFixed(1),+i.w.toFixed(1),i.sp?1:0,i.nogap?1:0])});}
      if(window.__D4){const j=L.items.map(i=>i.s||'').join('');if(/PDF|خاتمة/.test(j))window.__D4.push({y:+L.y.toFixed(1),rtl:!!L.rtl,glyph:L.items.filter(i=>i.glyph).length,items:L.items.filter(i=>/PDF|test|Word/.test(i.s||'')).map(i=>[i.s,+i.x.toFixed(1),+i.w.toFixed(1)])});}
      /* a Latin line inside an Arabic (right-to-left) page: the trailing full stop is drawn at the visual left,
         so it arrives first. Put it back at the end of the line, where it belongs in the text. */
      if(pageAr&&L.items.length>1){const PM=/^([.,;:!?\u060C\u061B\u061F]+)/;const last=L.items[L.items.length-1];
        const m=PM.exec(L.items[0].s||'');
        if(m&&/[\p{L}\p{N}][\u064B-\u065F\u0670]*$/u.test(last.s||'')){L.items[0].s=L.items[0].s.slice(m[1].length);if(!L.items[0].s)L.items.shift();last.s=(last.s||'')+m[1]}}
      /* Quranic ornate brackets: the opening ﴿ sometimes lands at the visual end of the line - put it back in front */
      if(pageAr&&L.rtl&&L.items.length>2){
        const t0=L.items[0].s||'',tl=L.items[L.items.length-1].s||'';
        const hasC=L.items.some(i=>i.s.includes('\uFD3E'));
        if(hasC&&tl.endsWith('\uFD3F')&&!t0.startsWith('\uFD3F')){const it=L.items[L.items.length-1];it.s=it.s.slice(0,-1);if(!it.s)L.items.pop();L.items[0].s='\uFD3F'+L.items[0].s}
        else if(hasC&&t0.startsWith('\uFD3E')&&!tl.endsWith('\uFD3E')){L.items[0].s=L.items[0].s.slice(1);if(!L.items[0].s)L.items.shift();const l2=L.items[L.items.length-1];l2.s=(l2.s||'')+'\uFD3E'}
      }
      let s='',prev=null;L.segs=[];let sg=null;L.runs=[];
      for(const it of L.items){
        let gap=0;const before=s.length;
        if(prev){gap=L.rtl?prev.x-(it.x+it.w):it.x-(prev.x+prev.w);
          const endM=/[\u064B-\u065F\u0670]$/.test(s);if(!(prev&&prev.nogap)&&!it.nogap&&gap>(it.glyph?Math.max(.5,L.gthr):gthr)*L.h&&!/\s$/.test(s)&&!/^\s/.test(it.s)&&!MARK.test(it.s)&&!(endM&&gap<=.5*L.h))s+=' '}
        const ic=/\S/.test(it.s)?(it.col||''):null;
        if(!sg||gap>2.2*L.h||(ic!==null&&sg.col!==undefined&&sg.col!==ic&&/\S/.test(sg.s))){sg={s:'',x0:it.x,x1:it.x+it.w,bold:it.bold,col:ic===null?'':ic,fn:it.fn||''};L.segs.push(sg)}
        else if(sg.col===''&&ic)sg.col=ic;
        if(!sg.fn&&it.fn)sg.fn=it.fn;
        else{if(!(prev&&prev.nogap)&&!it.nogap&&gap>(it.glyph?Math.max(.5,L.gthr):gthr)*L.h&&!/\s$/.test(sg.s)&&!/^\s/.test(it.s)&&!MARK.test(it.s))sg.s+=' ';sg.x0=Math.min(sg.x0,it.x);sg.x1=Math.max(sg.x1,it.x+it.w)}
        sg.s+=it.s;s+=it.s;prev=it;
        {const dl=s.slice(before);const rc=ic===null?(L.runs.length?L.runs[L.runs.length-1].col:''):ic;if(!L.runs.length||(ic!==null&&L.runs[L.runs.length-1].col!==ic))L.runs.push({t:'',col:rc});L.runs[L.runs.length-1].t+=dl}
      }
      const gnum=L.items.some(i=>i.glyph);
      if(pfPage&&L.rtl){const sw=t=>t.replace(/\u0649\u0644/g,'\u0644\u0649');s=sw(s);L.segs.forEach(g=>{g.s=sw(g.s)});L.runs.forEach(r=>{r.t=sw(r.t)})}
      if(pfPage&&L.rtl)s=mir(s)
      L.text=fixLamMarks(fixAllah(pf(s.replace(/\s+/g,' ').trim().replace(/^[\u064B-\u065F\u0670\s]+/,''))));L.segs.forEach(g=>{g.s=fixLamMarks(fixAllah(pf(pfPage&&L.rtl?mir(g.s):g.s)))});L.runs.forEach(r=>{r.t=fixLamMarks(fixAllah(pf(pfPage&&L.rtl?mir(r.t):r.t)))});
      if(window.__D5&&/الباب عدد/.test((L.text||'').replace(/\s+/g,' '))&&window.__D5.length<2)window.__D5.push({h:+L.h.toFixed(1),text:(L.text||'').slice(0,60),items:L.items.map(x=>[x.s,+x.x.toFixed(1),+x.w.toFixed(1),x.sp?1:0,x.nogap?1:0])});
      if(gnum){const fx=t=>t.replace(/([\u0660-\u0669]{1,4}(?:\s*[\/\-.\u066B\u066C]+\s*[\u0660-\u0669]{1,4})+)|([\u0660-\u0669]{2,})/g,(m,d,n)=>[...(d||n)].reverse().join('')).replace(/([\u0660-\u0669])\s*-\s*([\u0660-\u0669])/g,'$1-$2');L.text=fx(L.text);L.segs.forEach(g=>{g.s=fx(g.s)});L.runs.forEach(r=>{r.t=fx(r.t)})}      L.x0=Math.min(...L.items.map(i=>i.x));L.x1=Math.max(...L.items.map(i=>i.x+i.w));
      const bl=L.items.filter(i=>i.bold).reduce((a,i)=>a+i.s.length,0);L.bold=bl>all.length*.6;
    }
    if(window.__DBG)for(const L of lines)window.__DBG.push({y:+L.y.toFixed(1),h:+L.h.toFixed(1),items:L.items.map(i=>({s:i.s,x:+i.x.toFixed(2),w:+i.w.toFixed(2),sp:!!i.sp}))});
    const ls=lines.filter(l=>l.text);
    {try{const cv=await renderPage(pdf,n,2);const sx=cv.width/vp.width,sy=cv.height/vp.height,cx=cv.getContext('2d',{willReadFrequently:true});
      for(const L of ls){const rx=Math.max(0,Math.floor(L.x0*sx)),rw=Math.max(1,Math.min(cv.width-rx,Math.ceil((L.x1-L.x0)*sx)));const ry=Math.max(0,Math.floor((vp.height-L.y-L.h*.9)*sy)),rh=Math.max(1,Math.min(cv.height-ry,Math.ceil(L.h*1.3*sy)));
        const d=cx.getImageData(rx,ry,rw,rh).data;let k=0;for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]<330)k++;
        const mk=L.items.reduce((a,i)=>a+i.w,0)||1;L.ink=k/(Math.max(1,L.x1-L.x0)*sx*L.h*sx*1.0)}
      const iv=ls.map(l=>l.ink).filter(v=>v>0).sort((a,b)=>a-b);const med=iv.length?iv[iv.length>>1]:0;
      for(const L of ls){if(med&&L.ink>1.3*med&&ls.length>=4){L.bold=true;L.segs.forEach(g=>{g.bold=true})}}
      cv.width=cv.height=1}catch(e){console.warn('ink',e)}}
    const minX=Math.min(...ls.map(l=>l.x0),1e9),maxX=Math.max(...ls.map(l=>l.x1),0);
    const full=maxX-minX;
    const paras=[];let cur=null,prev=null;
    for(const L of ls){
      const gap=prev?prev.y-L.y:0;
      const cont=prev&&gap<1.7*L.h&&Math.abs(prev.h-L.h)<2&&prev.rtl===L.rtl&&prev.bold===L.bold&&(prev.rtl?prev.x0-minX:maxX-prev.x1)<.12*full&&(prev.x1-prev.x0)>.7*full;
      if(cont){cur.text+=' '+L.text;cur.runs.push({t:' ',col:''},...L.runs.map(r=>({...r})));cur.h=Math.max(cur.h,L.h);cur.n++;cur.x0=Math.min(cur.x0,L.x0);cur.x1=Math.max(cur.x1,L.x1)}
      else{cur={text:L.text,runs:L.runs.map(r=>({...r})),h:L.h,rtl:L.rtl,bold:L.bold,n:1,x0:L.x0,x1:L.x1};paras.push(cur)}
      prev=L;
    }
    for(const p of paras){const w=p.x1-p.x0,cx=(p.x0+p.x1)/2;
      const mid=Math.abs(cx-vp.width/2)<.04*vp.width&&Math.abs(cx-(minX+maxX)/2)<.05*full;p.align=((p.n===1||p.h>16)&&w<.9*full&&mid)?'center':(p.n>1&&p.h<=16&&w>.92*full)?'both':'';}
    const miss=items.filter(i=>/\u0000/.test(i.raw)).length;
    const unmapped=items.filter(i=>/\uFFFD/.test(i.raw)).length;
    const fcount={};for(const it of items)if(it.fn)fcount[it.fn]=(fcount[it.fn]||0)+1;
    const pgfn=Object.keys(fcount).sort((a,b)=>fcount[b]-fcount[a])[0]||'';

    /* --- table detection: consecutive lines with the same segment count whose right edges align --- */
    const tbls=[];
    try{
      const TOL=4.5;
      let a=0;
      while(a<ls.length){
        const L=ls[a];const n=(L.segs||[]).length;
        if(n<2){a++;continue}
        const right=L.segs.map(g=>g.x1);
        let b2=a+1;
        while(b2<ls.length){
          const M=ls[b2];const mm=(M.segs||[]).length;
          if(mm!==n)break;
          let ok=true;
          for(let k=0;k<n;k++){if(Math.abs(M.segs[k].x1-right[k])>TOL){ok=false;break}}
          if(!ok)break;
          b2++;
        }
        if(b2-a>=2){
          const edges=right.slice();
          const colOf=g=>{let best=-1,bd=1e9;for(let k=0;k<edges.length;k++){const d=Math.abs(g.x1-edges[k]);if(d<bd){bd=d;best=k}}return bd<=TOL?best:-1};
          const mkRow=L=>{const cells=new Array(n).fill(null);for(const g of L.segs){const k=colOf(g);if(k>=0&&!cells[k])cells[k]={t:g.s,x0:g.x0,x1:g.x1,col:g.col,fn:g.fn,bold:g.bold}}return {y:L.y,h:L.h,cells,segs:L.segs.map(g=>({t:g.s,x0:g.x0,x1:g.x1,col:g.col,fn:g.fn,bold:g.bold}))}};
          /* pull in neighbouring short rows (fewer segments, every one of them on a real column edge) */
          let a2=a, b3=b2;
          while(a2-1>=0){const L=ls[a2-1];const mm=(L.segs||[]).length;if(mm<2||mm>=n)break;let hit=0,dup=false;const seen=new Set();for(const g of L.segs){const k=colOf(g);if(k<0){hit=-1;break}if(seen.has(k)){dup=true;break}seen.add(k);hit++}if(hit<1||dup)break;a2--}
          while(b3<ls.length){const L=ls[b3];const mm=(L.segs||[]).length;if(mm<2||mm>=n)break;let hit=0,dup=false;const seen=new Set();for(const g of L.segs){const k=colOf(g);if(k<0){hit=-1;break}if(seen.has(k)){dup=true;break}seen.add(k);hit++}if(hit<1||dup)break;b3++}
          const gi=tbls.length;
          tbls.push({n,edges,rows:ls.slice(a2,b3).map(mkRow)});
          for(let k=a2;k<b3;k++)ls[k].tbl=gi;
          a=b3;
        } else a++;
      }
    }catch(e){console.warn('tbl detect',e)}
    if(tbls.length){try{
      const _ol=await (await pdf.getPage(n)).getOperatorList();const O=pdfjsLib.OPS;let _cx=0,_cy=0;const _xs=[];
      for(let i=0;i<_ol.fnArray.length;i++){const fn=_ol.fnArray[i],a=_ol.argsArray[i];
        if(fn===O.constructPath){const ops=a[0],co=a[1];let k=0;
          for(const op of ops){
            if(op===O.moveTo){_cx=co[k++];_cy=co[k++]}
            else if(op===O.lineTo){const x=co[k++],y=co[k++];if(Math.abs(x-_cx)<0.6&&Math.abs(y-_cy)>3)_xs.push(_cx);_cx=x;_cy=y}
            else if(op===O.rectangle){const x=co[k++],y=co[k++],w=co[k++],h=co[k++];if(w<1.2&&h>3)_xs.push(x)}}
        }else if(fn===O.moveTo){_cx=a[0];_cy=a[1]}
        else if(fn===O.lineTo){const x=a[0],y=a[1];if(Math.abs(x-_cx)<0.6&&Math.abs(y-_cy)>3)_xs.push(_cx);_cx=x;_cy=y}
        else if(fn===O.rectangle){const x=a[0],y=a[1],w=a[2],h=a[3];if(w<1.2&&h>3)_xs.push(x)}}
      const _u=[...new Set(_xs.map(v=>Math.round(v*10)/10))].sort((p2,q2)=>p2-q2);const bd=[];
      for(const v of _u){if(bd.length&&v-bd[bd.length-1]<2)continue;bd.push(v)}
      const near=x=>{let bi=-1,bv=9;for(let i=0;i<bd.length;i++){const d=Math.abs(bd[i]-x);if(d<bv){bv=d;bi=i}}return bv<=9?bi:-1};
      for(const tb of tbls){
        const idx=tb.edges.map(near);
        if(idx.some(i2=>i2<0))continue;
        let ok=true;for(let k=1;k<idx.length;k++)if(idx[k]!==idx[k-1]-1){ok=false;break}
        if(!ok)continue;
        const first=idx[idx.length-1];
        if(first<1)continue;
        const bd2=bd.slice(first-1,idx[0]+1);
        if(bd2.length!==tb.n+1)continue;
        const tot=bd2[bd2.length-1]-bd2[0];if(!(tot>0))continue;
        const wv=[];for(let k=0;k<tb.n;k++){const r2=bd2[bd2.length-1-k],l2=bd2[bd2.length-2-k];wv.push(Math.max(4,Math.round((r2-l2)/tot*1000)/10))}
        tb.w=wv;
      }
    }catch(e){console.warn('col rules',e)}}
    paras.forEach(q=>{q.text=fixLamAlef(stripGlyphJunk(q.text));if(q.runs)q.runs.forEach(r=>{r.t=fixLamAlef(stripGlyphJunk(r.t))})});
    const pg={w:vp.width,h:vp.height,lines:ls,paras,miss,unmapped,broken:why,fn:pgfn,score:arScore(items.map(i=>i.s).join(' ')),arabic:(items.map(i=>i.raw).join('').match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g)||[]).length>20,tbls};
    /* separate mark glyphs: the plain string order can misplace them, so also build from the glyph order and keep
       whichever reconstruction attaches the marks correctly */
    if(!glyphMode&&((mkCount>=6&&pfPage)||pageAr)){
      try{const alt=(await extractPages(pdf,()=>{},[n],true))[0];
        if(alt&&alt.paras&&alt.paras.length){
          const gt=alt.paras.map(q=>q.text).join(' '),nt=paras.map(q=>q.text).join(' ');
          const swr=t=>{const w=String(t).split(/\s+/).filter(x=>x);if(!w.length)return 0;return w.filter(x=>x.length===1&&/[\u0600-\u06FF]/.test(x)).length/w.length};
          const sg=swr(gt),sn=swr(nt);
          if((sg<sn-0.005||(Math.abs(sg-sn)<=0.005&&markBad(gt)<=markBad(nt)))&&gt.replace(/\s/g,'').length>=nt.replace(/\s/g,'').length*.85){alt.fn=alt.fn||pgfn;pages.push(alt);continue}
        }
      }catch(e){console.warn('alt extract',e)}
    }
    pages.push(pg);
  }
  return pages;
}
/* ---- repair broken ToUnicode maps from the embedded font's own glyph map (cmap) ---- */
function fontGidMap(u8){
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);const g2u=new Map();
  const add=(g,c)=>{if(!g)return;let a=g2u.get(g);if(!a)g2u.set(g,a=[]);if(!a.includes(c))a.push(c)};
  const nt=dv.getUint16(4);let co=0;
  for(let i=0;i<nt;i++){const o=12+16*i;const tag=String.fromCharCode(u8[o],u8[o+1],u8[o+2],u8[o+3]);if(tag==='cmap')co=dv.getUint32(o+8)}
  if(!co)return g2u;
  const n=dv.getUint16(co+2);
  for(let k=0;k<n;k++){const pl=dv.getUint16(co+4+8*k),en=dv.getUint16(co+6+8*k),off=co+dv.getUint32(co+8+8*k);
    if(!((pl===3&&(en===1||en===10))||pl===0))continue;
    const fmt=dv.getUint16(off);
    if(fmt===4){const sx=dv.getUint16(off+6),sc=sx/2,eo=off+14,so=eo+sx+2,dO=so+sx,rO=dO+sx;
      for(let sg=0;sg<sc;sg++){const end=dv.getUint16(eo+2*sg),start=dv.getUint16(so+2*sg),delta=dv.getInt16(dO+2*sg),ro=dv.getUint16(rO+2*sg);
        for(let c=start;c<=end&&c<0xFFFF;c++){let g;if(ro===0)g=(c+delta)&0xFFFF;else{const p=rO+2*sg+ro+2*(c-start);g=dv.getUint16(p);if(g)g=(g+delta)&0xFFFF}add(g,c)}}}
    else if(fmt===12){const ng=dv.getUint32(off+12);for(let i=0;i<ng&&i<20000;i++){const p=off+16+12*i;const st=dv.getUint32(p),en2=dv.getUint32(p+4),sg=dv.getUint32(p+8);for(let c=st;c<=en2&&c-st<70000;c++)add(sg+c-st,c)}}
  }
  return g2u;
}
function parseToUni(txt){
  const m=new Map();
  const dec=h=>{let o='';for(let i=0;i+3<h.length;i+=4)o+=String.fromCharCode(parseInt(h.substr(i,4),16));return o};
  for(const blk of txt.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))for(const x of blk[1].matchAll(/<([0-9A-Fa-f]{4})>\s*<([0-9A-Fa-f]+)>/g))m.set(parseInt(x[1],16),dec(x[2]));
  for(const blk of txt.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))for(const x of blk[1].matchAll(/<([0-9A-Fa-f]{4})>\s*<([0-9A-Fa-f]{4})>\s*(\[[^\]]*\]|<[0-9A-Fa-f]+>)/g)){
    const a=parseInt(x[1],16),b=Math.min(parseInt(x[2],16),a+70000);
    if(x[3][0]==='['){const it=[...x[3].matchAll(/<([0-9A-Fa-f]+)>/g)].map(y=>dec(y[1]));for(let k=a;k<=b&&k-a<it.length;k++)m.set(k,it[k-a])}
    else{const base=dec(x[3].slice(1,-1));for(let k=a;k<=b;k++)m.set(k,base.slice(0,-1)+String.fromCharCode(base.charCodeAt(base.length-1)+k-a))}}
  return m;
}
const hex4=n=>n.toString(16).padStart(4,'0');
const toHex16=str=>{let o='';for(let i=0;i<str.length;i++)o+=hex4(str.charCodeAt(i));return o};
function glyphToText(us){
  for(const u of us){
    if(u<0x20||(u>=0xE000&&u<=0xF8FF))continue;
    if((u>=0xFB50&&u<=0xFDFF)||(u>=0xFE70&&u<=0xFEFF)){let r=String.fromCodePoint(u).normalize('NFKC');r=r.replace(/^\s+(?=[\u064B-\u065F])/,'').replace(/[\u06CC]/g,'\u064A').replace(/\u06A9/g,'\u0643');return r}
    if(u>=0x0600&&u<=0x06FF)return String.fromCodePoint(u);
  }
  return null;
}
/* ligature substitutions from the font's GSUB: lets us name a glyph the cmap never lists (lam-alef, Allah) */
function parseCoverage(dv,cov){
  const fmt=dv.getUint16(cov),res=[];
  if(fmt===1){const n=dv.getUint16(cov+2);for(let i=0;i<n;i++)res.push(dv.getUint16(cov+4+2*i))}
  else if(fmt===2){const n=dv.getUint16(cov+2);for(let i=0;i<n;i++){const st=dv.getUint16(cov+4+6*i),en=dv.getUint16(cov+6+6*i);for(let g=st;g<=en&&g-st<5000;g++)res.push(g)}}
  return res;
}
function fontLigMap(u8){
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);const out=new Map();
  const nt=dv.getUint16(4);let gsub=0;
  for(let i=0;i<nt;i++){const o=12+16*i;const tag=String.fromCharCode(u8[o],u8[o+1],u8[o+2],u8[o+3]);if(tag==='GSUB')gsub=dv.getUint32(o+8)}
  if(!gsub)return out;
  try{
    const lookList=gsub+dv.getUint16(gsub+8);const n=dv.getUint16(lookList);
    for(let i=0;i<n;i++){
      const lo=lookList+dv.getUint16(lookList+2+2*i);
      const type=dv.getUint16(lo),subN=dv.getUint16(lo+4);
      if(type!==4)continue;
      for(let t=0;t<subN;t++){
        const so=lo+dv.getUint16(lo+6+2*t);
        if(dv.getUint16(so)!==1)continue;
        const cov=parseCoverage(dv,so+dv.getUint16(so+2));const setN=dv.getUint16(so+4);
        for(let k=0;k<setN&&k<cov.length;k++){
          const ls=so+dv.getUint16(so+6+2*k);const ligN=dv.getUint16(ls);
          for(let j=0;j<ligN;j++){
            const lg=ls+dv.getUint16(ls+2+2*j);
            const ligGlyph=dv.getUint16(lg),compN=dv.getUint16(lg+2);
            if(!compN||compN>6)continue;
            const comps=[cov[k]];
            for(let c=0;c<compN-1;c++)comps.push(dv.getUint16(lg+4+2*c));
            out.set(ligGlyph,comps);
          }
        }
      }
    }
  }catch(e){console.warn('gsub',e)}
  return out;
}
/* a ToUnicode entry that is neither Arabic, nor ASCII, nor a space/format mark is the file's own mistake (e.g. U+01BE for a lam-alef ligature) */
const BADTXT=/[^\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF\u200B-\u200F\u00A0\s\u0000-\u007F]/;
async function repairFonts(bytes,fillOnly){
  await lib('pdflib');const P=PDFLib;let fixed=0;
  const doc=await P.PDFDocument.load(bytes,{ignoreEncryption:true,updateMetadata:false});const ctx=doc.context;
  for(const [ref,obj] of ctx.enumerateIndirectObjects()){
    try{
      if(!(obj instanceof P.PDFDict))continue;const st=obj.get(P.PDFName.of('Subtype'));if(!st||String(st)!=='/Type0')continue;
      const df=ctx.lookup(obj.get(P.PDFName.of('DescendantFonts')));const cid=ctx.lookup(df.get(0));
      const c2g=cid.get(P.PDFName.of('CIDToGIDMap'));if(c2g&&String(c2g)!=='/Identity')continue;
      const fd=ctx.lookup(cid.get(P.PDFName.of('FontDescriptor')));const ff=fd&&(ctx.lookup(fd.get(P.PDFName.of('FontFile2')))||ctx.lookup(fd.get(P.PDFName.of('FontFile3'))));if(!ff)continue;
      const fbytes=P.decodePDFRawStream(ff).decode();if(fbytes.length<12||fbytes[0]===1)continue; /* bare CFF (no sfnt wrapper): not handled */const g2u=fontGidMap(fbytes);if(!g2u.size)continue;const lig=fontLigMap(fbytes);
      const tuObj=obj.get(P.PDFName.of('ToUnicode'));let old=new Map();
      if(tuObj){const ts=ctx.lookup(tuObj);let raw;try{raw=P.decodePDFRawStream(ts).decode()}catch(e){raw=ts.contents}old=parseToUni(Array.from(raw,c=>String.fromCharCode(c)).join(''))}
      let changed=0;const out=new Map(old);
      const uniOf=g=>{for(const u of (g2u.get(g)||[])){if(u<0x20||(u>=0xE000&&u<=0xF8FF))continue;
        if((u>=0xFB50&&u<=0xFDFF)||(u>=0xFE70&&u<=0xFEFF))return String.fromCodePoint(u).normalize('NFKC');
        if(u>=0x0600&&u<=0x06FF)return String.fromCodePoint(u)}return ''};
      for(const [g,us] of g2u){const tx=glyphToText(us);if(tx===null||tx==='')continue;
        if(fillOnly&&out.get(g))continue;
        if(out.get(g)!==tx){out.set(g,tx);changed++}}
      /* glyphs the file left with no character: identify them from the outline (same font, same glyph shapes) */
      const fam=sigFamily(obj.get(P.PDFName.of('BaseFont')));const ftab=fam&&FONTSIG[fam];
      if(ftab){
        for(const [k,v] of out){
          if(v&&!/^[\u0000-\u0008]*$/.test(v)&&!BADTXT.test(v))continue;
          try{const sg=glyphSigStr(fbytes,k);const nm=sg&&sigHit(ftab,sg);if(nm){out.set(k,nm);changed++}}catch(e){}
        }
        /* glyphs the file's own table never mentions at all: a subset usually holds only a few hundred, so
           check every one of them against the reference shapes of the same font family */
        try{
          const {dv,t}=sfntTables(fbytes);const ng=t.maxp?dv.getUint16(t.maxp+4):0;const lim=Math.min(ng,4000);
          for(let g=1;g<lim;g++){
            const cur=out.get(g);if(cur&&!/^[\u0000-\u0008]*$/.test(cur)&&!BADTXT.test(cur))continue;
            const sg=glyphSigStr(fbytes,g);const nm=sg&&sigHit(ftab,sg);
            if(nm&&out.get(g)!==nm){out.set(g,nm);changed++}
          }
        }catch(e){}
      }
      /* glyphs the cmap does not list at all (ligatures): name them from the font's own substitution rules */
      for(const [k,v] of old){
        if(v&&!/^[\u0000-\u0008]+$/.test(v))continue;
        const comps=lig.get(k);if(!comps)continue;
        const tx=comps.map(uniOf).join('');if(!tx)continue;
        out.set(k,tx);changed++;
      }
      if(/GoldenLotus/i.test(String(obj.get(P.PDFName.of('BaseFont'))||''))){const OV={514:'ن',522:'ني',515:'ب',492:'لله',510:'اللَّهم',516:'ت',511:'لئ',519:'لم'};for(const k in OV){const v=OV[k].length>1&&!/^[\u064B-\u065F]+$/.test(OV[k])?[...OV[k]].reverse().join(''):OV[k];out.set(+k,v);changed++}}
      if(!changed)continue;
      const keys=[...out.keys()].sort((a,b)=>a-b);
      let cm='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
      for(let i=0;i<keys.length;i+=100){const ch=keys.slice(i,i+100);cm+=ch.length+' beginbfchar\n'+ch.map(k=>`<${hex4(k)}> <${toHex16(out.get(k))}>`).join('\n')+'\nendbfchar\n'}
      cm+='endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
      obj.set(P.PDFName.of('ToUnicode'),ctx.register(ctx.flateStream(cm)));fixed++;
    }catch(e){console.warn('font repair skipped',e)}
  }
  if(!fixed)return null;
  return await doc.save();
}
/* pages whose embedded text is unusable: 1) repair from the font's glyph map, 2) otherwise OCR */
async function pagesWithOcr(pdf,prog,force,file){
  const pages=await extractPages(pdf,(p,m)=>prog(p*.25,m));
  const notes={ocr:[],enc:[],empty:[],fixed:[]};
  if(!force&&file){
    const enc=pages.map((p,i)=>i).filter(i=>pages[i].broken==='encoding'||pages[i].broken==='junk');
    const nul=pages.map((p,i)=>i).filter(i=>pages[i].miss>0);
    const bad=[...new Set([...enc,...nul])].sort((a,b)=>a-b);
    if(bad.length){
      prog(.25,t('إصلاح ترميز الخط من خريطة الحروف داخل الملف...','Repairing the font encoding from the font\'s own glyph map...'));
      try{const rep=await repairFonts(new Uint8Array(await file.arrayBuffer()),!enc.length);
        if(rep){await lib('pdfjs');const pdf2=await pdfjsLib.getDocument({data:rep}).promise;const re=await extractPages(pdf2,(p,m)=>prog(.25+.25*p,m),bad.map(i=>i+1),true);
          re.forEach((pg,k)=>{const i=bad[k];if(pg.paras.length&&!pg.broken&&(enc.includes(i)||pg.miss<pages[i].miss)){pg.arabic=true;pg.broken='';pg.paras.forEach(q=>{const lf=x=>x.replace(/\u0640+/g,'').replace(/أعنال/g,'أعمال').replace(/المْهُْتَدُونَ/g,'الْمُهْتَدُونَ').replace(/(^|\s)(إنا|وإنا|ملكٌ|ملك)(\s+)الله/g,'$1$2$3لله');q.text=lf(q.text);if(q.runs)q.runs.forEach(r=>{r.t=lf(r.t)})});pg.fn=pg.fn||pages[i].fn;pages[i]=pg;notes.fixed.push(i+1)}})}}
      catch(e){console.warn('repair failed',e)}
    }
  }
  const need=pages.map((p,i)=>(force||p.broken)?i:-1).filter(i=>i>=0);
  if(need.length){
    const per=Math.max(1,Math.round(need.length*2.5/60));
    prog(.3,t(`قراءة ${need.length} صفحة بالـOCR — التقدير الأولي ${per} دقيقة تقريبًا. سيب الصفحة مفتوحة لحد ما تخلص.`,`Reading ${need.length} page(s) with OCR - roughly ${per} min to start with. Keep the page open until it finishes.`));
    const fns=need.map(i=>()=>renderPage(pdf,i+1,OCRSCALE));
    const arDoc=pages.some(p=>p.arabic);const texts=(await ocrCanvases(fns,arDoc?'ara':'ara+eng',(p,m)=>prog(.3+.7*p,m))).map(fixOcr);
    need.forEach((i,k)=>{const pg=pages[i];const why=pg.broken;pg.paras=[];texts[k].split(/\n\s*\n/).forEach(block=>{const line=block.replace(/\s*\n\s*/g,' ').trim();if(line)pg.paras.push({text:line,h:12,rtl:isRtl(line),bold:false,n:2,align:''})});
      pg.ocr=true;notes.ocr.push(i+1);if(why==='encoding'||why==='junk')notes.enc.push(i+1);if(!pg.paras.length)notes.empty.push(i+1)});
  }
  {const bad=pages.map((p,i)=>[i+1,p.miss||0]).filter(x=>x[1]>0);
   const tot=bad.reduce((a,x)=>a+x[1],0);
   if(tot>5){notes.stop=[].concat(notes.stop||[],t(`الملف ده فيه ${tot} حرف مش قادرين نطابقهم (صفحات ${bad.map(x=>x[0]).join('، ')})، والنتيجة ممكن تكون ناقصة حروف. متعتمدش عليها في نص مهم (قرآن أو أدعية) قبل ما تراجعها على الأصل.`,
                   `This file has ${tot} characters we could not match (pages ${bad.map(x=>x[0]).join(', ')}), so the result may be missing letters. Do not rely on it for important text (Quran or supplications) before checking it against the original.`))}}
  {const ub=pages.map((p,i)=>[i+1,p.unmapped||0]).filter(x=>x[1]>0);
   const ut=ub.reduce((a,x)=>a+x[1],0);
   if(ut>5)notes.stop=[].concat(notes.stop||[],t(`الصفحات ${ub.map(x=>x[0]).join('، ')}: الملف بيرسم ${ut} حرف من غير حرف معروف في جدول الخطوط بتاعه، فالحروف دي ناقصة من النص المستخرج (بتطلع فراغ في مكانها). راجع النص على الأصل قبل ما تعتمد عليه.`,`Pages ${ub.map(x=>x[0]).join(', ')}: the file draws ${ut} letters with no known character in its font table, so those letters are missing from the extracted text (they come out as blanks). Check the text against the original before relying on it.`))}
  return {pages,notes};
}

/* ---- "matching + editable": page picture (text areas cleaned) + anchored, positioned text boxes ---- */
const xe=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
async function layoutDocx(pdf,pages,prog,notes){
  await lib('jszip');const zip=new JSZip();const E=v=>Math.round(v*12700);
  const mc=document.createElement('canvas').getContext('2d');
  let body='',rels='',types='',id=1,rel=1,textBoxes=0,imgOnly=[];
  for(let n=0;n<pages.length;n++){
    prog(n/pages.length,t(`بناء الصفحة ${n+1} من ${pages.length}`,`Building page ${n+1} of ${pages.length}`));
    const pg=pages[n];const W=pg.w,H=pg.h;const S=2;
    const cv=await renderPage(pdf,n+1,S);const sx=cv.width/W,sy=cv.height/H;const cx=cv.getContext('2d',{willReadFrequently:true});
    const useText=!!(pg.lines&&pg.lines.length&&!pg.ocr);
    if(!useText)imgOnly.push(n+1);
    const boxes=[];
    if(useText){
      for(const L of pg.lines)for(const sg of L.segs){
        const txt=sg.s.replace(/\s+/g,' ').trim().replace(/^[\u064B-\u065F\u0670\s]+/,'').replace(/أعنال/g,'أعمال').replace(/المْهُْتَدُونَ/g,'الْمُهْتَدُونَ').replace(/(^|\s)(إنا|وإنا|ملكٌ|ملك)(\s+)الله/g,'$1$2$3لله');
        const h=L.h,rtl=isRtl(txt);
        let rx=Math.max(0,Math.floor((sg.x0-2.5)*sx)),rw=Math.min(cv.width-rx,Math.ceil((sg.x1-sg.x0+5)*sx));
        let ry=Math.max(0,Math.floor((H-L.y-h*1.28)*sy)),rh=Math.min(cv.height-ry,Math.ceil(h*2.12*sy));
        if(rw>1&&rh>1){
          const bandT=Math.max(0,Math.floor((H-L.y-h*0.98)*sy)),bandB=Math.min(cv.height,Math.ceil((H-L.y+h*0.34)*sy));
          const bandL=Math.max(0,Math.floor((sg.x0-1.5)*sx)),bandR=Math.min(cv.width,Math.ceil((sg.x1+1.5)*sx));
          const bW=bandR-bandL,bH=bandB-bandT;
          if(bW<2||bH<2)continue;
          const reg=cx.getImageData(bandL,bandT,bW,bH);const rd=reg.data;
          let ink=0,br=0,bg=0,bb=0,bn=0,ix0=1e9,iy0=1e9,ix1=-1,iy1=-1;
          for(let y=0;y<bH;y++)for(let x=0;x<bW;x++){const i=(y*bW+x)*4;const l=.3*rd[i]+.59*rd[i+1]+.11*rd[i+2];
            if(l<150){ink++;if(x<ix0)ix0=x;if(x>ix1)ix1=x;if(y<iy0)iy0=y;if(y>iy1)iy1=y}else if(l>232){br+=rd[i];bg+=rd[i+1];bb+=rd[i+2];bn++}}
          if(ink<4){sg.col='FFFFFF';sg.fill=null;sg.inv=true;sg.inkH=0}
          else{sg.inkH=(iy1-iy0+1)/sy;const bc=[bn?br/bn:255,bn?bg/bn:255,bn?bb/bn:255];
            sg.bgc=`rgb(${Math.round(bc[0])},${Math.round(bc[1])},${Math.round(bc[2])})`;
            if(bn/(bW*bH)>0.5){
              const fx=Math.max(0,bandL+ix0-1),fy=Math.max(0,bandT+iy0-1),fw=Math.min(cv.width-fx,ix1-ix0+3),fh=Math.min(cv.height-fy,iy1-iy0+3);
              cx.fillStyle=sg.bgc;cx.fillRect(fx,fy,fw,fh);sg.fill=[fx,fy,fw,fh]}
            else{for(let y=0;y<bH;y++)for(let x=0;x<bW;x++){const i=(y*bW+x)*4;const l=.3*rd[i]+.59*rd[i+1]+.11*rd[i+2];
              if(l<232){const tt=Math.min(1,(232-l)/50);rd[i]+=(bc[0]-rd[i])*tt;rd[i+1]+=(bc[1]-rd[i+1])*tt;rd[i+2]+=(bc[2]-rd[i+2])*tt;rd[i+3]=255}}
              cx.putImageData(reg,bandL,bandT);sg.fill=[bandL,bandT,bW,bH]}
            sg.col=sg.col||'000000'}
        }
        if(!txt){boxes.push({sg,txt:'',rtl,h,y:L.y,ln:n*10000+pg.lines.indexOf(L),fillOnly:true});continue}
        boxes.push({sg,txt,rtl,h,y:L.y,ln:n*10000+pg.lines.indexOf(L)});
      }
    }
    const jpg=await u8(cv,'image/jpeg',.85);
    const bgName=`p${n+1}.jpg`;zip.file('word/media/'+bgName,jpg);rels+=`<Relationship Id="rId${++rel}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${bgName}"/>`;const rid='rId'+rel;
    let runs=`<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${E(W)}" cy="${E(H)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id++}" name="page ${n+1}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="${bgName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${E(W)}" cy="${E(H)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`;
    const fullW=Math.max(1,...boxes.map(b=>b.sg.x1))-Math.min(1e9,...boxes.map(b=>b.sg.x0));
    for(const b of boxes){
      if(b.fillOnly)continue;
      const sg=b.sg,bw=sg.x1-sg.x0;const fname=(sg.fn||pg.fn||'').replace(/["<>&]/g,'').slice(0,40)||'Arial';
      mc.font=`${sg.bold?'bold ':''}100px "${fname}",Arial`;const m=Math.max(.05,mc.measureText(b.txt).width/100);
      const pad=Math.max(4,b.h*.4);
      let sz=Math.min(Math.max(b.h*.95,(b.sg.inkH||0)*1.05),(bw*.995)/m);
      sz=Math.max(b.h*.45,sz);sz=Math.max(4,Math.round(sz*2)/2);
      const need=m*sz;
      const boxW=Math.min(W-2,Math.max(bw+pad*2,need*1.3));
      let left;
      if(b.rtl){const right=Math.min(W-2,sg.x1+0.6);left=Math.max(0,Math.min(right-boxW,W-2-boxW))}
      else{left=Math.max(0,Math.min(sg.x0-pad,W-2-boxW))}
      const boxH=Math.max(sz*2.2,b.h*1.6),top=Math.max(0,H-b.y-0.35*sz-boxH/2);
      const just=false;
      const rp=`<w:rPr><w:rFonts w:ascii="${fname}" w:hAnsi="${fname}" w:cs="${fname}"/>${sg.bold?'<w:b/><w:bCs/>':''}<w:color w:val="${sg.col||'000000'}"/><w:sz w:val="${Math.round(sz*2)}"/><w:szCs w:val="${Math.round(sz*2)}"/>${b.rtl&&/[\u0621-\u064A]/.test(b.txt)?'<w:rtl/>':''}<w:lang w:val="en-US" w:bidi="ar-SA"/></w:rPr>`;
      runs+=`<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id+10}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${E(left)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${E(top)}</wp:posOffset></wp:positionV><wp:extent cx="${E(boxW)}" cy="${E(boxH)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id++}" name="line ${id}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${E(boxW)}" cy="${E(boxH)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent><w:p><w:pPr>${b.rtl&&/[\u0621-\u064A]/.test(b.txt)?'<w:bidi/>':''}<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>${just?'<w:jc w:val="both"/>':''}</w:pPr><w:r>${rp}<w:t xml:space="preserve">${xe(b.txt)}</w:t></w:r></w:p></w:txbxContent></wps:txbx><wps:bodyPr rot="0" vert="horz" wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr" anchorCtr="0"><a:noAutofit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`;
      textBoxes++;
    }
    const sect=`<w:sectPr><w:pgSz w:w="${Math.round(W*20)}" w:h="${Math.round(H*20)}"/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
    const last=n===pages.length-1;
    body+=`<w:p><w:pPr><w:spacing w:before="0" w:after="0"/>${last?'':sect}</w:pPr>${runs}</w:p>`+(last?sect:'');
    cv.width=cv.height=1;
  }
  const NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" mc:Ignorable="w14"';
  zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+rels+'</Relationships>');
  zip.file('word/styles.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>');
  zip.file('word/document.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}</w:body></w:document>`);
  const blob=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'});
  return {blob,textBoxes,imgOnly};
}

/* ---------- docx -> pages, following the file's own page size, margins and page breaks ---------- */
const TW=96/72/20;
async function docxLayout(f){
  await lib('jszip');
  const z=await JSZip.loadAsync(await buf(f));
  const ent=z.file('word/document.xml'); if(!ent)return null;
  const xml=await ent.async('string');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)return null;
  const all=t=>[...doc.getElementsByTagName('*')].filter(e=>e.localName===t);
  const sect=all('sectPr').pop();
  let pw=11906,ph=16838,mt=1440,mr=1440,mb=1440,ml=1440;
  const kid=(e,n)=>e?[...e.children].find(c=>c.localName===n):null;
  if(sect){
    const sz=kid(sect,'pgSz'); if(sz){pw=+(sz.getAttribute('w:w')||pw)||pw;ph=+(sz.getAttribute('w:h')||ph)||ph}
    const mg=kid(sect,'pgMar'); if(mg){mt=+(mg.getAttribute('w:top')||mt);mr=+(mg.getAttribute('w:right')||mr);mb=+(mg.getAttribute('w:bottom')||mb);ml=+(mg.getAttribute('w:left')||ml)}
  }
  if(!(pw>1000&&ph>1000))return null;
  const esc2=x=>String(x).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  const pages=[[]];
  let cur='',curJc='',curRtl=false,curSize=0,curColor='';
  const flush=()=>{if(cur.trim()){pages[pages.length-1].push(cur)}cur=''};
  const newPage=()=>{flush();if(pages[pages.length-1].length)pages.push([])};
  const body=all('body')[0]; if(!body)return null;
  const para=(txt,jc,rtl,size,col,after)=>{
    return `<p style="${jc?'text-align:'+jc+';':''}${rtl?'direction:rtl;':''}${size?'font-size:'+(size*1.3333).toFixed(1)+'px;':''}${col?'color:#'+col+';':''}margin:0 0 ${Math.max(6,(after||120)/20*1.3333).toFixed(1)}px">${txt||'&nbsp;'}</p>`;
  };
  for(const el of body.children){
    const n=el.localName;
    if(n==='p'){
      const pPr=kid(el,'pPr');
      let jc='',rtl=false,size=0,color='',after=0;
      if(pPr){
        const j=kid(pPr,'jc'); if(j)jc=j.getAttribute('w:val')||'';
        if(kid(pPr,'bidi'))rtl=true;
        const sp=kid(pPr,'spacing'); if(sp)after=+(sp.getAttribute('w:after')||0)||0;
        const pb=kid(pPr,'pageBreakBefore'); if(pb&&pb.getAttribute('w:val')!=='0'&&pb.getAttribute('w:val')!=='false')newPage();
      }
      let txt='';
      const flushPara=()=>{ if(txt!==''||cur){ cur+=para(txt,jc,rtl,curSize||size,curColor,after); txt=''; } };
      for(const r of el.children){
        if(r.localName==='r'){
          const rPr=kid(r,'rPr'); let b=false,i=false,u=false,sz=0,col='';
          if(rPr){ if(kid(rPr,'b'))b=true; if(kid(rPr,'i'))i=true; if(kid(rPr,'u'))u=true;
            const s2=kid(rPr,'sz'); if(s2)sz=+(s2.getAttribute('w:val')||0)/2;
            const c2=kid(rPr,'color'); if(c2){const v=c2.getAttribute('w:val'); if(v&&v!=='auto')col=v} }
          let piece='';
          for(const c of r.children){
            if(c.localName==='t')piece+=esc2(c.textContent);
            else if(c.localName==='tab')piece+=' ';
            else if(c.localName==='lastRenderedPageBreak'){ if(piece){txt+=wrap(piece,b,i,u,sz,col);piece=''} flushPara(); newPage(); }
            else if(c.localName==='br'){const ty=c.getAttribute('w:type'); if(ty==='page'){if(piece){txt+=wrap(piece,b,i,u,sz,col);piece=''}flushPara();newPage()} else piece+='<br>'}
          }
          if(piece)txt+=wrap(piece,b,i,u,sz,col);
        } else if(r.localName==='hyperlink'||r.localName==='smartTag'||r.localName==='ins'){ txt+=esc2(r.textContent) }
      }
      flushPara();
    } else if(n==='tbl'){
      let rows='';
      for(const tr of el.children){ if(tr.localName!=='tr')continue; let tds='';
        for(const td of tr.children){ if(td.localName!=='tc')continue; tds+='<td style="border:1px solid #999;padding:4px">'+esc2(td.textContent)+'</td>' }
        rows+='<tr>'+tds+'</tr>' }
      if(rows)cur+='<table style="border-collapse:collapse;width:100%;margin:0 0 8px">'+rows+'</table>';
    }
  }
  flush();
  return {pw,ph,mt,mr,mb,ml,pages:pages.filter(p=>p.length)};
}
function wrap(txt,b,i,u,sz,col){
  let st='';if(b)st+='font-weight:700;';if(i)st+='font-style:italic;';if(u)st+='text-decoration:underline;';
  if(sz)st+='font-size:'+(sz*1.3333).toFixed(1)+'px;';if(col)st+='color:#'+col+';';
  return st?`<span style="${st}">${txt}</span>`:txt;
}

/* ---------- tool definitions ---------- */
const C={conv:['التحويل إلى/من PDF','Convert'],org:['تنظيم الصفحات','Organize PDF'],opt:['تحسين','Optimize'],edit:['تعديل وتوقيع','Edit & Sign'],img:['الصور','Images']};
const catOrder=['conv','org','opt','edit','img'];
const PDF='application/pdf';
const IMG='image/*';
const pagesOpt=(def)=>({id:'pages',type:'text',ar:'الصفحات',en:'Pages',def:def||'',ph:'1-3, 5, 8-10',hint:['اتركها فاضية لكل الصفحات','Leave empty for all pages']});
async function ocrCanvases(fns,lang,prog){
  await lib('tess');let cur=0;const tot=fns.length;const t0=Date.now();
  /* rough remaining-time estimate: after the first page we know this device's real speed */
  const eta=()=>{const done=cur;if(done<1||tot-done<2)return '';const left=Math.round((Date.now()-t0)/done*(tot-done)/1000);
    if(left<15)return '';const m=Math.max(1,Math.round(left/60));return t(` — فاضل ${m} دقيقة تقريبًا`,` - about ${m} min left`)};
  const worker=await Tesseract.createWorker(lang,1,{workerPath:'/pdf-tools-ar/lib/worker.min.js',corePath:'/pdf-tools-ar/lib/tess/',langPath:'/pdf-tools-ar/lib/tess/lang',gzip:true,logger:m=>{if(m.status==='recognizing text')prog((cur+m.progress)/tot,t(`قراءة صفحة ${cur+1} من ${tot} (OCR)`,`OCR page ${cur+1} of ${tot}`))}});
  const out=[];out.conf=[];try{for(cur=0;cur<tot;cur++){const cv=await fns[cur]();const r=await worker.recognize(cv);out.push(r.data.text.trim());if(r.data&&typeof r.data.confidence==='number')out.conf.push(Math.round(r.data.confidence));cv.width=cv.height=1;
    if(tot>2)prog((cur+1)/tot,t(`قراءة صفحة ${cur+1} من ${tot} (OCR)`,`Reading page ${cur+1} of ${tot} (OCR)`)+eta())}}finally{await worker.terminate()}
  return out;
}
function fixOcr(x){return x.replace(/(?<=[\u0600-\u06FF]),/g,'،').replace(/(?<=[\u0600-\u06FF]\s*)\?/g,'؟').replace(/(?<=[\u0600-\u06FF]);/g,'؛')}
const ICO={"merge": "<rect x=\"3\" y=\"4\" width=\"8\" height=\"16\" rx=\"1.5\"/><rect x=\"13\" y=\"4\" width=\"8\" height=\"16\" rx=\"1.5\"/><path d=\"M11 12h2\"/>", "split": "<circle cx=\"6\" cy=\"6\" r=\"2.5\"/><circle cx=\"6\" cy=\"18\" r=\"2.5\"/><path d=\"M8 7.5L20 18M8 16.5L20 6\"/>", "extract": "<path d=\"M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z\"/><path d=\"M14 3v5h5M9 14h6M12 11l3 3-3 3\"/>", "remove": "<path d=\"M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6\"/>", "organize": "<rect x=\"3\" y=\"3\" width=\"8\" height=\"8\" rx=\"1\"/><rect x=\"13\" y=\"3\" width=\"8\" height=\"8\" rx=\"1\"/><rect x=\"3\" y=\"13\" width=\"8\" height=\"8\" rx=\"1\"/><rect x=\"13\" y=\"13\" width=\"8\" height=\"8\" rx=\"1\"/>", "rotate": "<path d=\"M20 11a8 8 0 1 0-2.3 5.7\"/><path d=\"M20 4v7h-7\"/>", "compress": "<path d=\"M4 4l6 6M10 5v5H5M20 4l-6 6M14 5v5h5M4 20l6-6M10 19v-5H5M20 20l-6-6M14 19v-5h5\"/>", "watermark": "<path d=\"M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z\"/>", "pagenumbers": "<path d=\"M9 4L7 20M17 4l-2 16M4 9h16M3 15h16\"/>", "sign": "<path d=\"M4 20l1-4L16 5l3 3L8 19z\"/><path d=\"M13 8l3 3M4 21h16\"/>", "pdf-to-jpg": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><circle cx=\"9\" cy=\"10\" r=\"1.8\"/><path d=\"M21 17l-5-5-9 8\"/>", "jpg-to-pdf": "<path d=\"M4 8h3l2-3h6l2 3h3v11H4z\"/><circle cx=\"12\" cy=\"13\" r=\"3.5\"/>", "pdf-to-word": "<path d=\"M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z\"/><path d=\"M14 3v5h5M8 13h8M8 17h6\"/>", "word-to-pdf": "<path d=\"M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z\"/><path d=\"M14 3v5h5M8 12h8M8 16h8M8 8h3\"/>", "ocr": "<circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"M16 16l5 5M8.5 11h5\"/>", "pdf-to-text": "<path d=\"M5 6h14M12 6v13M9 19h6\"/>", "image-converter": "<path d=\"M4 7h10M18 7h2M4 17h2M10 17h10\"/><circle cx=\"16\" cy=\"7\" r=\"2\"/><circle cx=\"8\" cy=\"17\" r=\"2\"/>", "check": "<path d=\"M5 12l5 5 9-10\"/>", "ok": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8 12l3 3 5-6\"/>", "warn": "<path d=\"M12 4l9 16H3z\"/><path d=\"M12 10v4M12 17v.5\"/>", "info": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 11v5M12 8v.5\"/>", "dl": "<path d=\"M12 4v11M7 11l5 5 5-5M5 20h14\"/>", "zip": "<path d=\"M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10\"/>", "copy": "<rect x=\"6\" y=\"5\" width=\"12\" height=\"16\" rx=\"2\"/><path d=\"M9 5V3h6v2M9 11h6M9 15h6\"/>", "folder": "<path d=\"M3 6h6l2 2h10v11H3z\"/>", "lock": "<rect x=\"5\" y=\"11\" width=\"14\" height=\"9\" rx=\"2\"/><path d=\"M8 11V8a4 4 0 0 1 8 0v3\"/>", "phone": "<rect x=\"7\" y=\"3\" width=\"10\" height=\"18\" rx=\"2\"/><path d=\"M11 18h2\"/>", "globe": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18\"/>", "inf": "<path d=\"M7 8a4 4 0 1 0 0 8c4 0 6-8 10-8a4 4 0 1 1 0 8c-4 0-6-8-10-8z\"/>", "up": "<path d=\"M6 15l6-6 6 6\"/>", "down": "<path d=\"M6 9l6 6 6-6\"/>", "x": "<path d=\"M6 6l12 12M18 6L6 18\"/>", "left": "<path d=\"M15 6l-6 6 6 6\"/>", "right": "<path d=\"M9 6l6 6-6 6\"/>", "undo": "<path d=\"M9 8L4 12l5 4M4 12h10a5 5 0 0 1 0 8h-3\"/>"};
const I=(k,sz)=>`<svg class="svg" viewBox="0 0 24 24" ${sz?`width="${sz}" height="${sz}" `:''}fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`;
async function docxRaw(f){
  await lib('jszip');
  const zip=await JSZip.loadAsync(await buf(f));
  const dx=zip.file('word/document.xml');if(!dx)return null;
  const xml=await dx.async('string');
  const rels={};const rx=zip.file('word/_rels/document.xml.rels');
  if(rx){const rs=await rx.async('string');rs.replace(/<Relationship\b[^>]*>/g,tag=>{const id=(tag.match(/Id="([^"]+)"/)||[])[1];const tg=(tag.match(/Target="([^"]+)"/)||[])[1];if(id&&tg)rels[id]=tg.replace(/^\/?word\//,'');return tag})}
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)return null;
  const cache={};
  const dataUrl=async rid=>{if(!rid)return null;if(cache[rid]!==undefined)return cache[rid];const tg=rels[rid];let out=null;if(tg){const zf=zip.file('word/'+tg)||zip.file(tg);if(zf){const b64=await zf.async('base64');const ext=(tg.split('.').pop()||'jpg').toLowerCase();const mime=ext==='png'?'image/png':ext==='gif'?'image/gif':ext==='webp'?'image/webp':'image/jpeg';out={data:`data:${mime};base64,${b64}`,mime}}}cache[rid]=out;return out};
  const pgEl=doc.getElementsByTagName('w:pgSz')[0];const pw=pgEl?(+pgEl.getAttribute('w:w')||11906):11906,ph=pgEl?(+pgEl.getAttribute('w:h')||16838):16838;const pageArea=pw*635*ph*635;
  const pages=[];let cur=null;
  const anchored=[...doc.getElementsByTagName('wp:anchor'),...doc.getElementsByTagName('wp:inline')];
  const off=(node,tag)=>{const a=node.getElementsByTagName(tag)[0];if(!a)return 0;const o=a.getElementsByTagName('wp:posOffset')[0];return o?(+o.textContent||0):0};
  for(const node of anchored){
    const ex=node.getElementsByTagName('wp:extent')[0];
    const cx=ex?(+ex.getAttribute('cx')||0):0,cy=ex?(+ex.getAttribute('cy')||0):0;
    const bl=node.getElementsByTagName('a:blip')[0];
    const tb=node.getElementsByTagName('w:txbxContent')[0];
    if(bl&&!tb&&cx*cy>=pageArea*0.55){const im=await dataUrl(bl.getAttribute('r:embed'));if(im){cur={img:im,w:cx,h:cy,boxes:[]};pages.push(cur)}continue}
    if(tb&&cur){
      const ps=[...tb.getElementsByTagName('w:p')].filter(x=>!x.getElementsByTagName('w:p').length);
      const lines=ps.map(x=>[...x.getElementsByTagName('w:t')].map(y=>y.textContent).join('')).filter(x=>x.trim());
      if(!lines.length)continue;
      const szE=tb.getElementsByTagName('w:sz')[0];const jcE=tb.getElementsByTagName('w:jc')[0];const coE=tb.getElementsByTagName('w:color')[0];
      const bp=node.getElementsByTagName('wps:bodyPr')[0];
      cur.boxes.push({x:off(node,'wp:positionH'),y:off(node,'wp:positionV'),w:cx,h:cy,
        text:lines.join('\n'),sz:szE?(+szE.getAttribute('w:val')||0):0,bold:!!tb.getElementsByTagName('w:b').length,
        jc:jcE?jcE.getAttribute('w:val'):'',col:coE?(coE.getAttribute('w:val')||''):'',van:bp?(bp.getAttribute('anchor')||''):'',
        rtl:!!tb.getElementsByTagName('w:bidi').length||!!tb.getElementsByTagName('w:rtl').length})
    }
  }
  const leaf=[...doc.getElementsByTagName('w:p')].filter(x=>!x.getElementsByTagName('w:p').length);
  const paras=leaf.map(x=>{const tt=[...x.getElementsByTagName('w:t')].map(y=>y.textContent).join('');
    const rtl=!!x.getElementsByTagName('w:bidi').length||!!x.getElementsByTagName('w:rtl').length;
    const bold=!!x.getElementsByTagName('w:b').length;
    const szE=x.getElementsByTagName('w:sz')[0];const sz=szE?(+szE.getAttribute('w:val')||0):0;
    const jcE=x.getElementsByTagName('w:jc')[0];const jc=jcE?jcE.getAttribute('w:val'):'';
    return {t:tt,rtl,bold,sz,jc}}).filter(x=>x.t.trim());
  const text=paras.map(x=>x.t).join(' ').trim();
  const allImgs=[];
  for(const bl of doc.getElementsByTagName('a:blip')){const im=await dataUrl(bl.getAttribute('r:embed'));if(im)allImgs.push(im)}
  return {pages,paras,text,allImgs};
}

const T=[
{id:'merge',cat:'org',ic:I('merge'),col:'#e0e7ff',n:['دمج ملفات PDF','Merge PDF'],d:['اجمع كذا ملف PDF في ملف واحد بالترتيب اللي تحبه.','Combine several PDFs into one, in the order you want.'],accept:PDF,multi:true,min:2,
 steps:[['ارفع ملفين PDF أو أكتر','Add two or more PDF files'],['رتّبهم بالأسهم','Arrange them with the arrows'],['اضغط دمج ونزّل الملف','Press Merge and download']],
 async run(c){const out=await PDFLib_();const n=c.files.length;let i=0;for(const f of c.files){const d=await openLib(f);const pg=await out.copyPages(d,d.getPageIndices());pg.forEach(p=>out.addPage(p));c.prog(++i/n,f.name)}return [{name:'merged.pdf',blob:await saveDoc(out)}]}},
{id:'split',cat:'org',ic:I('split'),col:'#fce7f3',n:['تقسيم PDF','Split PDF'],d:['قسّم الملف لصفحات منفصلة أو حسب نطاقات.','Split a PDF into single pages or custom ranges.'],accept:PDF,
 opts:[{id:'mode',type:'select',ar:'طريقة التقسيم',en:'Split mode',def:'each',ch:[['each','كل صفحة ملف مستقل','Every page as a file'],['ranges','حسب نطاقات','By ranges'],['every','كل عدد ثابت من الصفحات','Every N pages']]},
  {id:'ranges',type:'text',ar:'النطاقات (كل نطاق ملف)',en:'Ranges (one file each)',ph:'1-3, 4-6, 7',show:o=>o.mode==='ranges'},
  {id:'n',type:'number',ar:'عدد الصفحات في كل ملف',en:'Pages per file',def:2,show:o=>o.mode==='every'}],
 steps:[['ارفع ملف PDF','Add a PDF'],['اختار طريقة التقسيم','Choose how to split'],['نزّل الملفات (ZIP لو كتير)','Download the files']],
 async run(c){const src=await openLib(c.files[0]);const N=src.getPageCount();let groups=[];const o=c.o;
  if(o.mode==='each')for(let i=0;i<N;i++)groups.push([i]);
  else if(o.mode==='every'){const k=Math.max(1,+o.n||1);for(let i=0;i<N;i+=k)groups.push(Array.from({length:Math.min(k,N-i)},(_,j)=>i+j))}
  else{for(const part of norm(o.ranges||'').split(/[,،;]+/).filter(s=>s.trim()))groups.push(parseRanges(part,N))}
  if(!groups.length)throw new Error(t('اكتب النطاقات','Enter ranges'));
  const res=[];let i=0;for(const g of groups){const d=await PDFLib_();(await d.copyPages(src,g)).forEach(p=>d.addPage(p));res.push({name:`${base(c.files[0].name)}-${++i}.pdf`,blob:await saveDoc(d)});c.prog(i/groups.length)}return res}},
{id:'extract',cat:'org',ic:I('extract'),col:'#dcfce7',n:['استخراج صفحات','Extract Pages'],d:['اسحب صفحات محددة في ملف جديد.','Pull selected pages into a new PDF.'],accept:PDF,opts:[{...pagesOpt(),req:true}],
 steps:[['ارفع الملف','Add a PDF'],['اكتب أرقام الصفحات','Type the page numbers'],['نزّل الملف الجديد','Download the new file']],
 async run(c){const s=await openLib(c.files[0]);const idx=parseRanges(c.o.pages||'',s.getPageCount());const d=await PDFLib_();(await d.copyPages(s,idx)).forEach(p=>d.addPage(p));return [{name:base(c.files[0].name)+'-extract.pdf',blob:await saveDoc(d)}]}},
{id:'remove',cat:'org',ic:I('remove'),col:'#fee2e2',n:['حذف صفحات','Remove Pages'],d:['امسح الصفحات اللي مش عايزها من الملف.','Delete the pages you do not need.'],accept:PDF,opts:[{...pagesOpt(),req:true,en:'Pages to delete',ar:'الصفحات المراد حذفها'}],
 steps:[['ارفع الملف','Add a PDF'],['اكتب الصفحات المراد حذفها','Type pages to delete'],['نزّل الملف','Download']],
 async run(c){const d=await openLib(c.files[0]);const idx=[...new Set(parseRanges(c.o.pages||'',d.getPageCount()))].sort((a,b)=>b-a);if(idx.length>=d.getPageCount())throw new Error(t('مينفعش تحذف كل الصفحات','Cannot delete every page'));idx.forEach(i=>d.removePage(i));return [{name:base(c.files[0].name)+'-edited.pdf',blob:await saveDoc(d)}]}},
{id:'organize',cat:'org',ic:I('organize'),col:'#fef9c3',n:['ترتيب الصفحات','Organize Pages'],d:['اعرض الصفحات وحرّكها أو دوّرها أو احذفها بالضغط.','See thumbnails, move, rotate or delete pages.'],accept:PDF,custom:'organize',
 steps:[['ارفع الملف','Add a PDF'],['حرّك أو دوّر أو احذف الصفحات','Move, rotate or delete pages'],['اضغط حفظ ونزّل','Press Save and download']],
 async run(c){const st=c.state;if(!st||!st.pages||!st.pages.length)throw new Error(t('استنى ثانية لحد ما الصفحات تتحمّل','Wait a moment while the pages load'));const s=await openLib(c.files[0]);const d=await PDFLib_();const keep=st.pages.filter(p=>!p.del);if(!keep.length)throw new Error(t('كل الصفحات محذوفة','All pages deleted'));
  const cp=await d.copyPages(s,keep.map(p=>p.i));cp.forEach((p,k)=>{const r=(p.getRotation().angle+keep[k].rot)%360;p.setRotation(PDFLib.degrees(r));d.addPage(p)});return [{name:base(c.files[0].name)+'-organized.pdf',blob:await saveDoc(d)}]}},
{id:'rotate',cat:'org',ic:I('rotate'),col:'#e0f2fe',n:['تدوير PDF','Rotate PDF'],d:['دوّر كل الصفحات أو صفحات معينة.','Rotate all or selected pages.'],accept:PDF,
 opts:[{id:'ang',type:'select',ar:'الزاوية',en:'Angle',def:'90',ch:[['90','90° يمين','90° clockwise'],['180','180°','180°'],['270','90° شمال','90° counter-clockwise']]},pagesOpt()],
 steps:[['ارفع الملف','Add a PDF'],['اختار الزاوية','Choose the angle'],['نزّل الملف','Download']],
 async run(c){const d=await openLib(c.files[0]);const N=d.getPageCount();const idx=c.o.pages?.trim()?parseRanges(c.o.pages,N):d.getPageIndices();idx.forEach(i=>{const p=d.getPage(i);p.setRotation(PDFLib.degrees((p.getRotation().angle+ +c.o.ang)%360))});return [{name:base(c.files[0].name)+'-rotated.pdf',blob:await saveDoc(d)}]}},
{id:'compress',cat:'opt',ic:I('compress'),col:'#ede9fe',n:['ضغط PDF','Compress PDF'],d:['صغّر حجم الملف عشان تبعته أو ترفعه بسهولة.','Make the file smaller so it is easy to send or upload.'],accept:PDF,
 opts:[
  {id:'mode',type:'select',ar:'نوع الضغط',en:'Compression type',def:'shrink',ch:[['shrink','ضغط الصور — النص يفضل نص','Shrink images - text stays text'],['safe','آمن — الحجم الزايد بس','Safe - overhead only'],['images','تحويل الصفحات لصور','Turn pages into images']]},
  {id:'lvl',type:'select',ar:'جودة الضغط',en:'Compression level',def:'med',show:o=>o.mode!=='images',ch:[['light','خفيف (جودة أعلى)','Light (higher quality)'],['med','متوسط (مُوصى به)','Medium (recommended)'],['strong','أقصى ضغط','Maximum']]},
  {id:'lvl2',type:'select',ar:'جودة الصور',en:'Image quality',def:'med',show:o=>o.mode==='images',ch:[['high','جودة عالية','High quality'],['med','متوسط (مُوصى به)','Medium (recommended)'],['strong','أقصى ضغط','Maximum']]}
 ],
 note:['الضغط الافتراضي بيصغّر الصور جوّه الملف ويسيب النص نص (قابل للتحديد والنسخ وقارئ الشاشة بيقراه) — وده بيخص الملفات اللي فيها طبقة نص أصلًا؛ لو الملف صور، مفيش نص جوّاه من الأساس. بنقارن عدد الصفحات والنص قبل وبعد، ولو النص قلّ بنرفض العملية ونسيب ملفك زي ما هو. وضع «تحويل الصفحات لصور» بيصغّر أكتر بس النص بيبقى صورة مش نص.','The default mode shrinks the images inside the file and leaves the text as text (selectable, copyable, readable by screen readers). We compare page count and text before and after, and refuse if text is lost. The images mode shrinks more but the text becomes an image.'],
 steps:[['ارفع الملف','Add a PDF'],['اختار نوع الضغط','Choose the compression type'],['قارن الحجم ونزّل','Compare size and download']],
 async run(c){const f=c.files[0];const o=c.o;const mode=o.mode||'shrink';
  if(mode!=='images'){
    const src=await openJs(f);const pages=src.numPages;const probe=Math.min(pages,5);
    const grab=async pdf=>{let n=0;for(let i=1;i<=Math.min(pdf.numPages,probe);i++){const pg=await pdf.getPage(i);const tc=await pg.getTextContent();n+=tc.items.reduce((a,x)=>a+((x.str||'').length),0)}return n};
    const before=await grab(src);
    let blob=null;let fellBack=false;
    if(mode==='shrink'){
      try{
        const q={light:[2200,.85],med:[1600,.72],strong:[1100,.6]}[o.lvl||'med'];
        const d=await openLib(f);
        const n=await shrinkPdfImages(d,q[1],q[0],p=>c.prog(.1+p*.75,t('بنضغط الصور','Shrinking images')));
        if(n) blob=pdfBlob(await d.save({useObjectStreams:true}));
      }catch(e){console.warn('shrink failed',e);blob=null}
      if(!blob)fellBack=true;
    }
    if(!blob){const d=await openLib(f);blob=pdfBlob(await d.save({useObjectStreams:true}))}
    const out=await openJs(new File([blob],'verify.pdf',{type:'application/pdf'}));
    if(out.numPages!==pages)throw new Error(t('الناتج صفحاته مش زي الأصل، فوقفنا العملية وسيبنا ملفك الأصلي زي ما هو.','The output has a different page count, so we stopped and kept your original.'));
    const after=await grab(out);
    const limit=mode==='shrink'?.95:.8;
    if(before>200&&after<before*limit)throw new Error(t('الناتج فقد جزء من النص، فوقفنا العملية وسيبنا ملفك الأصلي زي ما هو.','The output lost part of the text, so we stopped and kept your original.'));
    const note=fellBack?t(' — الملف محتاج ضغط بطرق تانية، سيبناه زي ما هو.',' - this file needs another compression method, so we left it as it is.'):'';
    if(blob.size>=f.size)return {res:[{name:f.name,blob:f}],info:t(`الملف مش محتاج ضغط (${fmtSize(f.size)}) — ده الأصلي `+(before>50?'والنص فيه سليم.':'والملف ده صور، مفيش نص جوّاه.'),`Already well optimized (${fmtSize(f.size)}) - this is your original `+(before>50?'with its text intact.':'and it is pictures, with no text inside.'))+note};
    return {res:[{name:base(f.name)+'-compressed.pdf',blob}],info:t(`من ${fmtSize(f.size)} إلى ${fmtSize(blob.size)} (وفّرت ${Math.round(100-blob.size/f.size*100)}%) — ${pages} صفحة زي الأصل `+(before>50?'والنص لسه قابل للتحديد.':'والملف ده صور: الضغط بيحافظ على الشكل، ومفيش نص جوّاه يتحدد أو يتبحث.'),`${fmtSize(f.size)} → ${fmtSize(blob.size)} (saved ${Math.round(100-blob.size/f.size*100)}%) - ${pages} pages like the original `+(before>50?'and the text is still selectable.':'and this file is pictures: compression keeps how it looks, and there is no text inside it to select or search.'))+note};
  }
  const lv=o.lvl2||'med';const q={high:[1.6,.8],med:[1.25,.62],strong:[1,.45]}[lv];const pdf=await openJs(f);const d=await PDFLib_();
  for(let n=1;n<=pdf.numPages;n++){c.prog((n-1)/pdf.numPages,t(`صفحة ${n} من ${pdf.numPages}`,`Page ${n} of ${pdf.numPages}`));const pg=await pdf.getPage(n);const vp=pg.getViewport({scale:1});
   const cv=await renderPage(pdf,n,q[0]);const img=await d.embedJpg(await u8(cv,'image/jpeg',q[1]));const P=d.addPage([vp.width,vp.height]);P.drawImage(img,{x:0,y:0,width:vp.width,height:vp.height});cv.width=cv.height=1}
  const blob=await saveDoc(d);
  if(blob.size>=f.size)return {res:[{name:f.name,blob:f}],info:t(`الملف متحسّن أصلًا (${fmtSize(f.size)}) ومقدرناش نصغّره أكتر. ده الأصلي.`,`Already well optimized (${fmtSize(f.size)}). Returning the original.`)};
  return {res:[{name:base(f.name)+'-compressed.pdf',blob}],info:t(`من ${fmtSize(f.size)} إلى ${fmtSize(blob.size)} (وفّرت ${Math.round(100-blob.size/f.size*100)}%) — الناتج صور، فمفيش نص قابل للتحديد.`,`${fmtSize(f.size)} → ${fmtSize(blob.size)} (saved ${Math.round(100-blob.size/f.size*100)}%) - the output is images, so no selectable text.`)}}},
{id:'watermark',cat:'edit',ic:I('watermark'),col:'#cffafe',n:['علامة مائية','Watermark'],d:['اكتب نص كعلامة مائية على الصفحات (يدعم العربي).','Stamp text over your pages (Arabic supported).'],accept:PDF,
 opts:[{id:'text',type:'text',ar:'النص',en:'Text',def:'CONFIDENTIAL'},{id:'size',type:'number',ar:'حجم الخط',en:'Font size',def:60},{id:'op',type:'number',ar:'الشفافية % (100 = مصمت)',en:'Opacity % (100 = solid)',def:25},{id:'ang',type:'select',ar:'الاتجاه',en:'Direction',def:'45',ch:[['45','مائل','Diagonal'],['0','أفقي','Horizontal']]},{id:'color',type:'color',ar:'اللون',en:'Color',def:'#ff0000'},pagesOpt()],
 steps:[['ارفع الملف','Add a PDF'],['اكتب النص واختار الشكل','Write the text and style it'],['نزّل الملف','Download']],
 async run(c){const d=await openLib(c.files[0]);const N=d.getPageCount();const idx=c.o.pages?.trim()?parseRanges(c.o.pages,N):d.getPageIndices();
  if(!c.o.text?.trim())throw new Error(t('اكتب نص العلامة','Enter the watermark text'));
  const cv=textCanvas(c.o.text,Math.max(10,+c.o.size||60)*3,c.o.color,true);const img=await d.embedPng(await u8(cv,'image/png'));const k=1/3;const w=cv.width*k,h=cv.height*k,th=(+c.o.ang)*Math.PI/180;
  for(const i of idx){const p=d.getPage(i);const {width:W,height:H}=p.getSize();let sc=1;const mx=Math.min(W,H)*.9;const diag=Math.abs(w*Math.cos(th))+Math.abs(h*Math.sin(th));if(diag>mx)sc=mx/diag;const ww=w*sc,hh=h*sc;
   const x=W/2-(ww/2*Math.cos(th)-hh/2*Math.sin(th)),y=H/2-(ww/2*Math.sin(th)+hh/2*Math.cos(th));
   p.drawImage(img,{x,y,width:ww,height:hh,rotate:PDFLib.degrees(+c.o.ang),opacity:Math.min(1,Math.max(.02,(+c.o.op||25)/100))})}
  return [{name:base(c.files[0].name)+'-watermark.pdf',blob:await saveDoc(d)}]}},
{id:'pagenumbers',cat:'edit',ic:I('pagenumbers'),col:'#ffedd5',n:['ترقيم الصفحات','Page Numbers'],d:['أضف أرقام للصفحات بالمكان والشكل اللي تحبه.','Add page numbers where and how you like.'],accept:PDF,
 opts:[{id:'pos',type:'select',ar:'المكان',en:'Position',def:'bc',ch:[['bc','أسفل المنتصف','Bottom center'],['br','أسفل اليمين','Bottom right'],['bl','أسفل اليسار','Bottom left'],['tc','أعلى المنتصف','Top center'],['tr','أعلى اليمين','Top right'],['tl','أعلى اليسار','Top left']]},
  {id:'fmt',type:'select',ar:'الشكل',en:'Format',def:'n',ch:[['n','1','1'],['of','1 / 10','1 / 10'],['pg','صفحة 1','Page 1']]},{id:'start',type:'number',ar:'ابدأ من رقم',en:'Start at',def:1},{id:'size',type:'number',ar:'حجم الخط',en:'Font size',def:12}],
 steps:[['ارفع الملف','Add a PDF'],['اختار مكان وشكل الرقم','Pick position and style'],['نزّل الملف','Download']],
 async run(c){const d=await openLib(c.files[0]);const N=d.getPageCount();const st=+c.o.start||1;const fs=+c.o.size||12;
  for(let i=0;i<N;i++){const num=st+i;const txt=c.o.fmt==='of'?`${num} / ${st+N-1}`:c.o.fmt==='pg'?t(`صفحة ${num}`,`Page ${num}`):String(num);
   const cv=textCanvas(txt,fs*3,'#000',false);const img=await d.embedPng(await u8(cv,'image/png'));const w=cv.width/3,h=cv.height/3;const p=d.getPage(i);const {width:W,height:H}=p.getSize();const m=24;
   const x=c.o.pos[1]==='c'?(W-w)/2:c.o.pos[1]==='l'?m:W-w-m;const y=c.o.pos[0]==='b'?m-h/4:H-h-m+h/4;p.drawImage(img,{x,y,width:w,height:h});c.prog((i+1)/N)}
  return [{name:base(c.files[0].name)+'-numbered.pdf',blob:await saveDoc(d)}]}},
{id:'edit',cat:'org',ic:I('sign'),col:'#e0f2fe',n:['كتابة نص على PDF','Add text to PDF'],d:['اكتب نص عربي فوق أي صفحة ونزّل نسخة جديدة من الملف. الملف الأصلي مايتغيّرش.','Type Arabic text on top of any page and download a new copy. The original file is untouched.'],accept:PDF,custom:'edit',
 steps:[['ارفع ملف PDF','Add a PDF'],['اضغط على الصفحة واكتب النص','Tap the page and type'],['نزّل الملف الجديد','Download the new file']],
 async run(c){
   /* the original pages are copied as they are, so the file's own text, fonts, tashkeel and
      images survive; only the added text is drawn, as a small transparent PNG on top */
   const texts=(c.state&&c.state.texts)||[];
   const src=await openLib(c.files[0]);
   const out=await PDFLib_();
   const cps=await out.copyPages(src,src.getPageIndices());
   cps.forEach(p=>out.addPage(p));
   const FONT='"Noto Naskh Arabic","Segoe UI",Tahoma,Arial,sans-serif';
   for(const t of texts){
     const pg=out.getPage((t.page||1)-1);if(!pg)continue;
     const {width:W,height:H}=pg.getSize();const sc=2;
     const size=(+t.size||14)*sc;const lines=String(t.text).split('\n');
     const probe=document.createElement('canvas').getContext('2d');
     probe.font=size+'px '+FONT;
     let wid=0;lines.forEach(ln=>{wid=Math.max(wid,probe.measureText(ln).width)});
     const lh=size*1.35,blockH=lh*lines.length;
     const rx=Math.min(W*sc-4,Math.max((+t.x||0)*sc,wid+6));
     const ty=Math.max(size,Math.min(H*sc-blockH,(+t.y||0)*sc));
     const cv=document.createElement('canvas');
     cv.width=Math.max(1,Math.ceil(wid)+2);cv.height=Math.max(1,Math.ceil(blockH)+2);
     const g=cv.getContext('2d');
     g.font=size+'px '+FONT;g.direction='rtl';g.textAlign='right';g.textBaseline='top';g.fillStyle=t.color||'#111';
     lines.forEach((ln,k)=>g.fillText(ln,cv.width-1,k*lh));
     const img=await out.embedPng(await (await toBlob(cv,'image/png')).arrayBuffer());
     pg.drawImage(img,{x:(rx-wid)/sc,y:H-(ty+blockH)/sc,width:cv.width/sc,height:cv.height/sc});
     cv.width=cv.height=1;
   }
   return [{name:'edited.pdf',blob:await saveDoc(out)}];
 }},
{id:'sign',cat:'edit',ic:I('sign'),col:'#fae8ff',n:['توقيع PDF','Sign PDF'],d:['ارسم توقيعك وحطه على الصفحة اللي تحبها.','Draw your signature and place it on the page.'],accept:PDF,custom:'sign',
 opts:[{id:'page',type:'select',ar:'الصفحة',en:'Page',def:'last',ch:[['last','الأخيرة','Last'],['first','الأولى','First'],['all','كل الصفحات','All pages']]},{id:'pos',type:'select',ar:'المكان',en:'Position',def:'br',ch:[['br','أسفل اليمين','Bottom right'],['bl','أسفل اليسار','Bottom left'],['bc','أسفل المنتصف','Bottom center'],['mc','المنتصف','Center']]},{id:'w',type:'number',ar:'عرض التوقيع (% من الصفحة)',en:'Signature width (% of page)',def:28}],
 steps:[['ارفع الملف','Add a PDF'],['ارسم توقيعك','Draw your signature'],['اختار المكان ونزّل','Choose the place and download']],
 async run(c){const sp=c.state;if(!sp||!sp.dirty)throw new Error(t('ارسم توقيعك الأول','Draw your signature first'));const d=await openLib(c.files[0]);const img=await d.embedPng(await u8(sp.trim(),'image/png'));const N=d.getPageCount();
  const idx=c.o.page==='first'?[0]:c.o.page==='all'?d.getPageIndices():[N-1];const ar=img.height/img.width;
  for(const i of idx){const p=d.getPage(i);const {width:W,height:H}=p.getSize();const w=W*(+c.o.w||28)/100,h=w*ar;const m=36;const x=c.o.pos[1]==='r'?W-w-m:c.o.pos[1]==='l'?m:(W-w)/2;const y=c.o.pos==='mc'?(H-h)/2:m+10;p.drawImage(img,{x,y,width:w,height:h})}
  return [{name:base(c.files[0].name)+'-signed.pdf',blob:await saveDoc(d)}]}},
{id:'pdf-to-jpg',cat:'conv',ic:I('pdf-to-jpg'),col:'#dbeafe',n:['PDF إلى صور','PDF to JPG'],d:['حوّل كل صفحة لصورة JPG أو PNG عالية الجودة.','Turn each page into a high quality JPG or PNG.'],accept:PDF,
 opts:[{id:'fmt',type:'select',ar:'الصيغة',en:'Format',def:'jpg',ch:[['jpg','JPG','JPG'],['png','PNG','PNG']]},{id:'dpi',type:'select',ar:'الدقة',en:'Quality',def:'150',ch:[['100','عادية (100)','Normal (100 dpi)'],['150','عالية (150)','High (150 dpi)'],['220','عالية جدًا (220)','Very high (220 dpi)']]},pagesOpt()],
 steps:[['ارفع الملف','Add a PDF'],['اختار الصيغة والدقة','Choose format and quality'],['نزّل الصور','Download the images']],
 async run(c){const pdf=await openJs(c.files[0]);const idx=c.o.pages?.trim()?parseRanges(c.o.pages,pdf.numPages):Array.from({length:pdf.numPages},(_,i)=>i);const res=[];let k=0;
  for(const i of idx){c.prog(k/idx.length,t(`صفحة ${i+1}`,`Page ${i+1}`));const cv=await renderPage(pdf,i+1,(+c.o.dpi)/72);const jp=c.o.fmt==='jpg';res.push({name:`${base(c.files[0].name)}-${i+1}.${jp?'jpg':'png'}`,blob:await toBlob(cv,jp?'image/jpeg':'image/png',.92)});k++;cv.width=cv.height=1}return res}},
{id:'extract-images',cat:'conv',ic:I('pdf-to-jpg'),col:'#dcfce7',n:['استخراج الصور من PDF','Extract images from PDF'],d:['اسحب كل الصور المضمّنة في الملف كملفات صور، من غير رفع ولا تسجيل.','Pull every image embedded in a PDF out as image files. No upload, no sign-up.'],accept:PDF,
 note:['الصور المضمّنة في الملف بتطلع زي ما هي. الصفحة اللي متعمولة صورة واحدة (سكانر) بتطلع صورة واحدة كبيرة، مش الأشكال اللي جوّاها.','The images embedded in the file come out as they are. A page that is one big scan comes out as one big image, not the shapes inside it.'],
 steps:[['ارفع الملف','Add a PDF'],['نجمّع الصور','We collect the images'],['نزّلهم','Download them']],
 async run(c){const pdf=await openJs(c.files[0]);await lib('jszip');const zip=new JSZip();let total=0;
  for(let i=1;i<=pdf.numPages;i++){
   c.prog((i-1)/pdf.numPages,t(`صفحة ${i} من ${pdf.numPages}`,`Page ${i} of ${pdf.numPages}`));
   const page=await pdf.getPage(i);const ops=await page.getOperatorList();const ids=[];
   for(let k=0;k<ops.fnArray.length;k++){const f=ops.fnArray[k];if(f===pdfjsLib.OPS.paintImageXObject||f===pdfjsLib.OPS.paintJpegXObject||f===pdfjsLib.OPS.paintImageMaskXObject)ids.push(ops.argsArray[k][0])}
   const seen=new Set();
   for(const id of ids){if(seen.has(id))continue;seen.add(id);
    const img=await new Promise(res=>{let done=false;const fin=v=>{if(!done){done=true;res(v)}};try{const v=page.objs.get(id);if(v&&v.width)return fin(v)}catch(e){}try{page.objs.get(id,v=>fin(v||null))}catch(e){}setTimeout(()=>fin(null),3000)});
    if(!img||!img.width||!img.height)continue;
    const cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;const ctx=cv.getContext('2d');let drawn=false;
    if(img.bitmap){try{ctx.drawImage(img.bitmap,0,0);drawn=true}catch(e){}}
    if(!drawn&&img.data&&img.data.length){let data=img.data;
     if(img.kind===2){const px=new Uint8ClampedArray(img.width*img.height*4);for(let q=0,pp=0;pp+2<data.length;pp+=3,q+=4){px[q]=data[pp];px[q+1]=data[pp+1];px[q+2]=data[pp+2];px[q+3]=255}data=px}
     else if(img.kind===1){const px=new Uint8ClampedArray(img.width*img.height*4);for(let q=0;q<img.width*img.height;q++){const bit=(data[q>>3]>>(7-(q&7)))&1;const o=q*4;px[o]=px[o+1]=px[o+2]=bit?0:255;px[o+3]=255}data=px}
     try{ctx.putImageData(new ImageData(new Uint8ClampedArray(data),img.width,img.height),0,0);drawn=true}catch(e){}
    }
    if(!drawn){cv.width=cv.height=1;continue}
    const blob=await toBlob(cv,'image/png',1);total++;zip.file(`${base(c.files[0].name)}-${i}-${total}.png`,blob);cv.width=cv.height=1;
   }
  }
  if(!total)throw new Error(t('مفيش صور مضمّنة في الملف ده. لو الصفحات ممسوحة ضوئيًا (صورة واحدة لكل صفحة)، استخدم أداة «PDF إلى صور».','This file has no embedded images. If the pages are scans (one picture per page), use "PDF to JPG" instead.'));
  const nAr=total.toLocaleString('ar-EG');
  const info=t(`لقينا ${nAr} صورة مضمّنة واستخرجناها بحجمها الأصلي.`,`Found ${total} embedded images, pulled out at their original size.`);
  const notes={ok:[],warn:[]};
  if(total===1){const f=Object.keys(zip.files)[0];return {res:[{name:f,blob:await zip.files[f].async('blob')}],info,notes}}
  return {res:[{name:base(c.files[0].name)+'-images.zip',blob:await zip.generateAsync({type:'blob',compression:'DEFLATE'})}],info,notes}}},
{id:'jpg-to-pdf',cat:'conv',ic:I('jpg-to-pdf'),col:'#fef3c7',n:['صور إلى PDF','JPG to PDF'],d:['حوّل صور JPG وPNG وWebP لملف PDF واحد.','Convert JPG, PNG and WebP images into one PDF.'],accept:IMG,multi:true,min:1,
 opts:[{id:'size',type:'select',ar:'حجم الصفحة',en:'Page size',def:'a4',ch:[['a4','A4','A4'],['letter','Letter','Letter'],['fit','نفس حجم الصورة','Same as image']]},{id:'ori',type:'select',ar:'الاتجاه',en:'Orientation',def:'auto',ch:[['auto','تلقائي','Auto'],['p','طولي','Portrait'],['l','عرضي','Landscape']],show:o=>o.size!=='fit'},{id:'mar',type:'select',ar:'الهامش',en:'Margin',def:'s',ch:[['0','بدون','None'],['s','صغير','Small'],['b','كبير','Big']],show:o=>o.size!=='fit'}],
 steps:[['ارفع الصور','Add images'],['رتّبها واختار حجم الصفحة','Order them and pick page size'],['نزّل ملف PDF','Download the PDF']],
 async run(c){const d=await PDFLib_();let i=0;const S={a4:[595.28,841.89],letter:[612,792]};
  for(const f of c.files){const cv=await imageToCanvas(f,3000);const img=await d.embedJpg(await u8(cv,'image/jpeg',.9));let W,H,m=0;
   if(c.o.size==='fit'){W=cv.width*.75;H=cv.height*.75}else{[W,H]=S[c.o.size];const land=c.o.ori==='l'||(c.o.ori==='auto'&&cv.width>cv.height);if(land)[W,H]=[H,W];m={0:0,s:24,b:48}[c.o.mar]}
   const p=d.addPage([W,H]);const k=Math.min((W-2*m)/cv.width,(H-2*m)/cv.height);const w=cv.width*k,h=cv.height*k;p.drawImage(img,{x:(W-w)/2,y:(H-h)/2,width:w,height:h});c.prog(++i/c.files.length,f.name);cv.width=cv.height=1}
  return [{name:'images.pdf',blob:await saveDoc(d)}]}},
{id:'pdf-to-word',cat:'conv',ic:I('pdf-to-word'),col:'#dbeafe',n:['PDF إلى وورد','PDF to Word'],d:['حوّل PDF لملف Word قابل للتعديل (عربي وإنجليزي).','Convert PDF to an editable Word file (Arabic and English).'],accept:PDF,
 short:['ملفات PDF من برامج بتضغط الخطوط جواها: ممكن تطلع ناقصة شوية حروف. للنص المهم (قرآن، أدعية) ابعت ملف الوورد الأصلي، أو راجع النص على الأصل قبل ما تعتمد عليه.','PDFs from programs that embed compressed fonts can come out missing a few letters. For important text (Quran, supplications) send the original Word file, or check the text against the original before relying on it.'],
 opts:[{id:'mode',type:'select',ar:'نوع التحويل',en:'Mode',def:'text',hint:['باختصار: «نص قابل للتعديل» = نص نضيف تتحرر فيه براحتك. «مطابق وقابل للتعديل» = شكل الصفحة الأصلي زي ما هو + النص فوقه في مكانه. «نفس الشكل بالحرف» = صور للصفحات، مفيش نص.','In short: "Editable text" = clean text you can edit freely. "Matching and editable" = the original page look kept as is, with the text on top in its place. "Exact look" = page pictures, no text.'],ch:[['text','نص قابل للتعديل (موصى به)','Editable text (recommended)'],['layout','مطابق وقابل للتعديل (صورة الصفحة + نص في مكانه)','Matching and editable (page picture + text in place)'],['img','نفس الشكل بالحرف (صور الصفحات، غير قابل للتعديل)','Exact look (page images, not editable)'],['ocr','قراءة ضوئية OCR لكل الصفحات','OCR for all pages']]}],
 note:['"مطابق وقابل للتعديل": الصفحة بشكلها الأصلي (الصور والألوان والخلفيات) والنص فوقها في مربعات نص ثابتة قابلة للتعديل، وألوان النص والعريض بيتحفظوا. النص بيتحفظ بنفس خط الأصل لو الخط متاح على جهازك، وإلا وورد بيستبدله. "نص قابل للتعديل": النص والفقرات والمحاذاة وحجم الخط والعريض بيتحفظوا، لكن الصور والألوان والجداول والزخارف لأ. "نفس الشكل بالحرف": كل صفحة بتتحط كصورة بحجم الصفحة فالشكل مطابق 100% بس مش هتقدر تعدّل النص. الصفحات اللي النص المضمّن فيها تالف (خط بترميز غريب) بتتقرا بـ OCR تلقائيًا.','"Matching and editable" keeps the page look (images, colors, backgrounds) with the text on top in fixed, editable text boxes; text colors and bold are kept; the text keeps the original font when it is installed on your machine, otherwise Word substitutes one. "Editable text" keeps text, paragraphs, alignment, font size and bold, but not images, colors, tables or decoration. "Exact look" places each page as a full-page image, so it looks identical but cannot be edited. Pages whose embedded text is unusable (odd font encoding) are read with OCR automatically.'],
 steps:[['ارفع ملف PDF','Add a PDF'],['اختار: نص قابل للتعديل أو نفس الشكل بالحرف','Pick editable text or exact look'],['نزّل ملف Word وراجع الملاحظات تحته','Download the .docx and read the notes below']],
 async run(c){await lib('docx');const D=docx;const {Document,Packer,Paragraph,TextRun,ImageRun,AlignmentType}=D;const pdf=await openJs(c.files[0]);const sections=[];const notes={ok:[],warn:[]};

/* ---- text risk: characters or diacritics that cannot be trusted in the output ---- */
const ARR='\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF',DIAR='\u064B-\u0652\u0670\u0640\u0653-\u0655';
function textRisk(pages){const glue=new RegExp('(?<=['+ARR+'])[A-Za-z$&@#%*+=<>|~^]|[A-Za-z$&@#%*+=<>|~^](?=['+ARR+'])','g');const isAr=new RegExp('['+ARR+']'),isDia=new RegExp('['+DIAR+']');let n=0;const pg=[];pages.forEach((p,i)=>{const s=(p.paras||[]).map(q=>q.text||'').join('\n');let t=(s.match(glue)||[]).length;const ch=[...s];for(let k=0;k<ch.length;k++){if(isDia.test(ch[k])){const pv=k?ch[k-1]:'';if(!(isAr.test(pv)||isDia.test(pv)))t++}}if(t){n+=t;pg.push(i+1)}});return {n:n,pg:pg}}
const riskNote=rk=>t(`لقينا حروف أو تشكيل مش متحقّق في الناتج (${rk.n} مواضع${rk.pg.length?' في '+(rk.pg.length===1?'الصفحة ':'الصفحات ')+rk.pg.join('، '):''}) — راجع الملف قبل ما تستخدمه.`,`We found unverified characters or diacritics in the output (${rk.n} places${rk.pg.length?' on '+(rk.pg.length===1?'page ':'pages ')+rk.pg.join(', '):''}) — proofread before using the file.`);
  const FONT={ascii:'Arial',hAnsi:'Arial',cs:'Arial'};
  let riskTxt='';
  const mkPara=(p,pfn)=>{riskTxt+=' '+((p.text||'')+(p.runs?p.runs.map(r=>r.t||'').join(''):''));const sz=Math.max(20,Math.min(80,Math.round((p.h||11)*2)));const isAr=/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test((p.text||'')+(p.runs?p.runs.map(r=>r.t||'').join(''):''));const rtl=!!(p.rtl||isAr);const rs=(p.runs&&p.runs.length?p.runs:[{t:p.text,col:''}]).filter(r=>r.t!=='');const kids=rs.map((r,i)=>{let tx=r.t.replace(/\s+/g,' ');if(i===0)tx=tx.replace(/^\s+/,'');if(i===rs.length-1)tx=tx.replace(/\s+$/,'');const o={text:tx,rightToLeft:rtl,size:sz,sizeComplexScript:sz,bold:!!p.bold,boldComplexScript:!!p.bold,font:(pfn?{ascii:pfn,hAnsi:pfn,cs:pfn}:FONT)};if(r.col)o.color=r.col;return new TextRun(o)});const o={bidirectional:rtl,spacing:{after:120},children:kids};if(p.align==='center')o.alignment=AlignmentType.CENTER;else if(p.align==='both')o.alignment=AlignmentType.BOTH;else if(rtl)o.alignment=AlignmentType.BOTH;return new Paragraph(o)};
  const pageSize=(w,h,m)=>({page:{size:{width:Math.round(w*20),height:Math.round(h*20)},margin:{top:m,bottom:m,left:m,right:m}}});
  if(c.o.mode==='layout'){
   const {pages,notes:nn}=await pagesWithOcr(pdf,(p,m)=>c.prog(p*.5,m),false,c.files[0]);if(nn.stop)notes.stop=nn.stop;
   const r=await layoutDocx(pdf,pages,(p,m)=>c.prog(.5+.5*p,m),notes);
   if(!r.textBoxes)throw new Error(t('مقدرناش نقرأ أي نص من الملف. جرّب "نفس الشكل بالحرف" أو OCR.','Could not read any text from the file. Try "Exact look" or OCR.'));
   notes.ok.push(t(`الشكل زي الأصل (الصور والألوان والخلفيات والزخارف) والنص قابل للتعديل والبحث: ${r.textBoxes} سطر، كل سطر في مربع نص ثابت في مكانه.`,`The page keeps the original look (images, colors, backgrounds, decoration) and the text is editable and searchable: ${r.textBoxes} lines, each in a text box fixed at its place.`));
   {const mm=pages.map((p,i)=>[i+1,p.miss||0]).filter(x=>x[1]>0);
    if(mm.length)notes.warn.push(t(`الصفحات ${mm.map(x=>x[0]).join('، ')}: فيها حروف الملف نفسه مش مسجّل لها حرف في جدول الحروف، فمقدرناش نعرفها وسيبنا مكانها فاضي. راجع النص.`,`Pages ${mm.map(x=>x[0]).join(', ')}: the file itself has glyphs with no character assigned in its font table, so they could not be identified and were left out. Please proofread.`));}
   {const la=pages.map((p2,i2)=>[i2+1,lamAlefLeft((p2.paras||[]).map(q=>q.text||'').join(' '))]).filter(x=>x[1]>0);
    if(la.length)notes.warn.push(t(`الصفحات ${la.map(x=>x[0]).join('، ')}: فيها ${la.reduce((a2,x)=>a2+x[1],0)} حالة لام-ألف مقلوبة (زي «األزمات» بدل «الأزمات») — الملف بيرسم اللام والألف بترتيب مقلوب. راجع النص.`,`Pages ${la.map(x=>x[0]).join(', ')}: ${la.reduce((a2,x)=>a2+x[1],0)} lam-alef cases are inverted (like «األزمات» instead of «الأزمات») - the file draws the lam and the alef in reversed order. Check the text.`));}
   if(nn.fixed.length)notes.ok.push(t(`الصفحات ${nn.fixed.join('، ')}: ترميز الخط كان مكسور فاستخرجنا النص من خريطة الحروف داخل الخط، بالتشكيل.`,`Pages ${nn.fixed.join(', ')}: broken font encoding, text recovered from the font's glyph map, diacritics kept.`));
   notes.warn.push(t('النص في وورد بياخد نفس خط الأصل لو الخط متاح على جهازك (زي Noto Naskh Arabic)؛ لو مش متاح، وورد بيستبدله بخط تاني فشكل الحروف هيختلف. الخلفية (صورة الصفحة) فيها شكل الخط الأصلي. لو عدّلت كلمة، النص بيظهر بنفس الخط فوق مكان الخط الأصلي المطموس، فلو غيّرت طول السطر ممكن يتزحزح.','The text keeps the original font when it is installed on your machine (e.g. Noto Naskh Arabic); otherwise Word substitutes one and letter shapes differ. The page picture behind shows the original lettering with the text areas cleared. If you edit a line, it stays in its own box, so a much longer line may overflow its box.'));
   if(r.imgOnly.length)notes.warn.push(t(`الصفحات ${r.imgOnly.join('، ')}: ممسوحة/OCR فاتحطت كصورة بس، من غير نص قابل للتعديل. استخدم "نص قابل للتعديل" أو OCR لها.`,`Pages ${r.imgOnly.join(', ')}: scanned or OCR pages are picture-only here, with no editable text. Use "Editable text" or OCR for them.`));
   {const rk=textRisk(pages);if(rk.n)notes.warn.push(riskNote(rk));}
   return {res:[{name:base(c.files[0].name)+'-editable.docx',blob:r.blob}],notes}}
  if(c.o.mode==='img'){
   for(let n=1;n<=pdf.numPages;n++){c.prog((n-1)/pdf.numPages,t(`صفحة ${n} من ${pdf.numPages}`,`Page ${n} of ${pdf.numPages}`));const pg=await pdf.getPage(n);const vp=pg.getViewport({scale:1});const cv=await renderPage(pdf,n,2);const data=await u8(cv,'image/jpeg',.88);
    sections.push({properties:pageSize(vp.width,vp.height,0),children:[new Paragraph({spacing:{after:0,before:0},children:[new ImageRun({data,type:'jpg',transformation:{width:Math.round(vp.width*1.3333),height:Math.round(vp.height*1.3333)},floating:{horizontalPosition:{relative:D.HorizontalPositionRelativeFrom.PAGE,offset:0},verticalPosition:{relative:D.VerticalPositionRelativeFrom.PAGE,offset:0},behindDocument:true,allowOverlap:true,wrap:{type:D.TextWrappingType.NONE}}})]})]});cv.width=cv.height=1}
   notes.ok.push(t('شكل كل صفحة مطابق للأصل بالحرف (الخطوط والألوان والصور والزخارف).','Every page looks identical to the original (fonts, colors, images, decoration).'));
   notes.warn.push(t('الصفحات صور: النص مش قابل للتعديل ولا للنسخ. لو عايز تعدّل استخدم "نص قابل للتعديل".','Pages are images: the text cannot be edited or copied. For editing use "Editable text".'));
  }else{
   const {pages,notes:nn}=await pagesWithOcr(pdf,c.prog,c.o.mode==='ocr',c.files[0]);if(nn.stop)notes.stop=nn.stop;
    let paras=0,tblCount=0;
    const mkTable=(tb,pfn)=>{
      const D2=docx;const {Table,TableRow,TableCell,WidthType,Paragraph:PP,TextRun:TR}=D2;
      const rows=tb.rows.map(r=>{
        const cells=[];
        for(let ci=0;ci<tb.n;ci++){
          const sg=(r.cells&&r.cells[ci])||{t:''};
          const tx=String(sg.t||'').replace(/\s+/g,' ').trim();
          const sz=Math.max(16,Math.min(80,Math.round((r.h||10)*2)));
          const pw=(tb.w&&tb.w[ci]!=null)?tb.w[ci]:Math.round(100/tb.n);
          cells.push(new TableCell({width:{size:Math.round(pw/100*9360),type:WidthType.DXA},children:[new PP({bidirectional:true,spacing:{before:0,after:0},children:[new TR({text:tx,rightToLeft:true,size:sz,font:FONT})]})]}));
        }
        return new TableRow({children:cells});
      });
      const cw=(tb.w&&tb.w.length===tb.n)?tb.w.map(p2=>Math.round(p2/100*9360)):null;
      const to={rows,visuallyRightToLeft:true,width:{size:100,type:WidthType.PERCENTAGE}};
      if(cw){to.columnWidths=cw}
      return new Table(to);
    };
    for(const pg of pages){
      const kids=[];
      if(pg.tbls&&pg.tbls.length){
        const done=new Set();
        for(const L of pg.lines||[]){
          if(L.tbl!==undefined){
            if(!done.has(L.tbl)){done.add(L.tbl);kids.push(mkTable(pg.tbls[L.tbl],pg.fn));tblCount++}
            continue;
          }
          paras++;kids.push(mkPara({text:L.text,runs:L.runs,h:L.h},pg.fn));
        }
        if(!done.size&&!kids.length)for(const p2 of pg.paras){paras++;kids.push(mkPara(p2,pg.fn))}
      }else{
        for(const p2 of pg.paras){paras++;kids.push(mkPara(p2,pg.fn))}
      }
      if(!kids.length)kids.push(new Paragraph({}));
      sections.push({properties:pageSize(pg.w,pg.h,720),children:kids});
    }
   if(!paras&&!tblCount)throw new Error(t('مقدرناش نقرأ أي نص من الملف','Could not read any text from the file'));
   const N=pages.length,good=N-nn.ocr.length-nn.fixed.length;
   if(nn.fixed.length)notes.ok.push(t(`الصفحات ${nn.fixed.join('، ')}: ترميز الخط كان مكسور (كان هيطلع رموز) فاستخرجنا النص الأصلي من خريطة الحروف داخل الخط نفسه، بدون OCR وبالتشكيل.`,`Pages ${nn.fixed.join(', ')}: the font encoding was broken (text would come out as symbols), so the original text was recovered from the font's own glyph map. No OCR, diacritics kept.`));
   if(good)notes.ok.push(t(`${good} من ${N} صفحة: النص اتاخد مباشرة من الملف (بالتشكيل زي ما هو).`,`${good} of ${N} pages: text taken directly from the file (diacritics kept as they are).`));
   notes.ok.push(t('الفقرات وترتيب الأسطر واتجاه العربي (يمين لشمال) والمحاذاة (توسيط/ضبط) وحجم الخط والخط العريض.','Paragraphs, line order, Arabic right-to-left direction, alignment (center/justified), font size and bold.'));
   if(nn.ocr.length){if(c.o.mode==='ocr')notes.warn.push(t('كل الصفحات اتقرت بالـOCR.','All pages were read with OCR.'));else{const enc=nn.enc,scan=nn.ocr.filter(p=>!enc.includes(p));
     if(enc.length)notes.warn.push(t(`الصفحات ${enc.join('، ')}: النص المضمّن في الملف بخط بترميز غير سليم (كان هيطلع رموز) فاتقرت بالـOCR.`,`Pages ${enc.join(', ')}: the embedded text uses a broken font encoding (it would come out as symbols), so these pages were read with OCR.`));
     if(scan.length)notes.warn.push(t(`الصفحات ${scan.join('، ')}: صورة أو ممسوحة ضوئيًا (مفيش نص) فاتقرت بالـOCR.`,`Pages ${scan.join(', ')}: image or scanned (no text), read with OCR.`))}
    notes.warn.push(t('صفحات الـOCR: التشكيل بيضيع وممكن تظهر أخطاء حروف صغيرة. الآيات والأحاديث لازم تتراجع على الأصل قبل الاعتماد.','OCR pages: diacritics are lost and small letter errors can appear. Quran verses and hadith must be checked against the source before use.'))}
   notes.warn.push(t('الصور والألوان والجداول والزخارف والهيدر والفوتر المرسوم مش بيتنقلوا. لشكل مطابق اختار "نفس الشكل بالحرف".','Images, colors, tables, decoration and drawn headers/footers are not carried over. For an identical look choose "Exact look".'))}
  {const rk=textRisk([{paras:[{text:riskTxt}]}]);if(rk.n)notes.warn.push(riskNote(rk));}
  c.prog(.97,t('تجميع ملف وورد…','Building the Word file…'));const blob=await Packer.toBlob(new Document({sections}));return {res:[{name:base(c.files[0].name)+'.docx',blob}],notes}}},
{id:'word-to-pdf',cat:'conv',ic:I('word-to-pdf'),col:'#e0e7ff',n:['وورد إلى PDF','Word to PDF'],d:['حوّل ملف Word (docx) إلى PDF.','Convert a Word (.docx) file to PDF.'],accept:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 short:['النص جوّه الملف قابل للتحديد والنسخ والبحث، والشكل زي ملف الوورد.','The text inside the PDF can be selected, copied and searched, and the layout matches the Word file.'],
 note:['بيدعم ملفات .docx فقط (احفظ الملف القديم .doc كـ docx الأول). الصفحة بتترسم صورة عشان العربي يظهر صح، وفوقها طبقة نص مخفية بتخلي النص قابل للتحديد والنسخ والبحث. **لو فيه كلمة إنجليزية جوّه جملة عربية، حروفها بتطلع مقلوبة عند النسخ:** `test` تطلع `tset`، و`Word` تطلع `droW`، و`PDF` تطلع `FDP`. الشكل على الصفحة صح — اللي بيتأثر النسخ والبحث.','Supports .docx only (save old .doc files as docx first). Each page is drawn as a picture so Arabic renders correctly, with an invisible text layer on top that makes the text selectable, copyable and searchable. **An English word inside an Arabic sentence comes out with its letters reversed when copied:** `test` becomes `tset`, `Word` becomes `droW`, `PDF` becomes `FDP`. The page looks right; what is affected is copying and search.'],
 steps:[['ارفع ملف docx','Add a .docx file'],['اضغط تحويل','Press Convert'],['نزّل PDF','Download the PDF']],
 async run(c){await Promise.all([lib('mammoth'),lib('h2c'),lib('pdflib')]);const f=c.files[0];if(!/\.docx$/i.test(f.name))throw new Error(t('الملف لازم يكون .docx','File must be .docx'));
  c.prog(.05,t('قراءة الملف','Reading file'));
  {let L=null;try{L=await docxLayout(f)}catch(e){console.warn('docxLayout',e)}
   if(L&&L.pages.length){
    const W=L.pw*TW,H=L.ph*TW,PTW=L.pw/20,PTH=L.ph/20;
    const box=document.createElement('div');box.id='w2p';
    box.style.cssText='position:absolute;left:-20000px;top:0;width:'+W+'px;padding:'+(L.mt*TW)+'px '+(L.mr*TW)+'px '+(L.mb*TW)+'px '+(L.ml*TW)+'px;background:#fff;color:#000;font:16px/1.75 "Segoe UI",Tahoma,"Noto Sans Arabic",Arial,sans-serif;box-sizing:border-box';
    document.body.appendChild(box);
    try{
      const d=await PDFLib_();const notes={ok:[],warn:[]};
      for(let i=0;i<L.pages.length;i++){
        c.prog(.1+.85*i/L.pages.length,t(`صفحة ${i+1} من ${L.pages.length}`,`Page ${i+1} of ${L.pages.length}`));
        box.style.height='auto';box.innerHTML='<style>#w2p p{unicode-bidi:plaintext}#w2p img{max-width:100%}</style>'+L.pages[i].join('');
        await new Promise(r=>setTimeout(r,30));
        const natural=box.scrollHeight;
        const capH=Math.max(H,natural);
        box.style.height=capH+'px';
        await new Promise(r=>setTimeout(r,20));
        const cv=await html2canvas(box,{scale:2,backgroundColor:'#fff',logging:false,onclone:(dc)=>{const b=dc.getElementById('w2p');if(b)b.style.left='0'}});
        const k=capH>H?H/capH:1;
        const drawW=W*0.75*k, drawH=capH*0.75*k;
        const img=await d.embedJpg(await u8(cv,'image/jpeg',.92));
        const pg=d.addPage([PTW,PTH]);
        pg.drawImage(img,{x:(PTW-drawW)/2,y:PTH-drawH,width:drawW,height:drawH});
        cv.width=cv.height=1;
        try{
          if(!AFONT){await lib('fontkit');if(window.fontkit)d.registerFontkit(window.fontkit);const fb=await fetch('/pdf-tools-ar/lib/Amiri-Regular.ttf').then(r=>r.arrayBuffer());AFONT=await d.embedFont(fb,{subset:true})}
          const td=document.createElement('div');td.innerHTML=L.pages[i].join('');
          td.style.cssText='position:absolute;left:-20000px;top:0;width:'+W+'px;font:16px/1.75 "Segoe UI",Tahoma,"Noto Sans Arabic",Arial,sans-serif';
          document.body.appendChild(td);
          const lines=(td.innerText||td.textContent||'').split('\n').map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);
          td.remove();
          const lh=Math.max(9,Math.min(14,(PTH-30)/Math.max(1,lines.length)));let ty=PTH-14;
          const col=PDFLib.rgb(0,0,0);
          for(const ln of lines){
            if(ty<14)break;
            const v=w2pPrep(ln);
            let wid=10;try{wid=AFONT.widthOfTextAtSize(v,10)}catch(e){wid=v.length*5}
            try{pg.drawText(v,{x:Math.max(8,PTW-18-Math.min(wid,PTW-36)),y:ty,size:10,font:AFONT,color:col,opacity:0})}catch(e){}
            ty-=lh;
          }
        }catch(e){console.warn('text layer',e)}

      }
      notes.ok.push(t(`الصفحات بمقاس الملف الأصلي وهوامشه، وفواصل الصفحات زي ما هي: ${L.pages.length} صفحة.`,`Pages keep the file's own size, margins and page breaks: ${L.pages.length} page(s).`));
      notes.ok.push(t('وفيه طبقة نص مخفية، فتقدر تحدّد النص وتنسخه وتدوّر عليه. لو فيه كلمة إنجليزية جوّه جملة عربية ممكن تطلع مقلوبة.','An invisible text layer lets you select, copy and search the text. An English word inside an Arabic sentence may come out reversed.'));
      return {res:[{name:base(f.name)+'.pdf',blob:await saveDoc(d)}],notes};
    }finally{box.remove()}
   }}
  let r;try{r=await mammoth.convertToHtml({arrayBuffer:await buf(f)})}catch(e){throw new Error(t('تعذر قراءة ملف الوورد','Could not read the Word file'))}
  let html=r.value||'';const notes={ok:[],warn:[]};
  const plain=x=>x.replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
  if(plain(html).length<20){
   const raw=await docxRaw(f);
   if(raw&&raw.pages.length){
    const PX=9525;const cont=document.createElement('div');cont.id='w2pp';
    cont.style.cssText='position:absolute;left:-20000px;top:0;background:#fff';
    cont.innerHTML=raw.pages.map(pg=>{const w=pg.w/PX,h=pg.h/PX;
      const boxes=pg.boxes.map(b=>{const fs=b.sz?Math.max(6,Math.round(b.sz/2*1.333)):16;
        const col=b.col&&b.col!=='auto'?`color:#${b.col};`:'';
        const van=b.van==='ctr'?'display:flex;flex-direction:column;justify-content:center;':b.van==='b'?'display:flex;flex-direction:column;justify-content:flex-end;':'';
        return `<div style="position:absolute;left:${(b.x/PX).toFixed(1)}px;top:${(b.y/PX).toFixed(1)}px;width:${(b.w/PX).toFixed(1)}px;height:${(b.h/PX).toFixed(1)}px;font-size:${fs}px;line-height:${(b.h/PX).toFixed(1)}px;overflow:hidden;direction:${b.rtl?'rtl':'ltr'};${col}${van}${b.bold?'font-weight:700;':''}${b.jc==='center'?'text-align:center;':b.jc==='both'?'text-align:justify;':b.jc==='right'?'text-align:right;':''}white-space:pre-wrap">${esc(b.text)}</div>`}).join('');
      return `<div class="w2pg" style="position:relative;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;background:#fff url('${pg.img.data}') 0 0/100% 100% no-repeat">${boxes}</div>`}).join('');
    document.body.appendChild(cont);
    try{await new Promise(r=>setTimeout(r,120));
     const d=await PDFLib_();const nodes=[...cont.querySelectorAll('.w2pg')];
     for(let i=0;i<nodes.length;i++){c.prog(.1+.8*i/nodes.length,t(`صفحة ${i+1} من ${nodes.length}`,`Page ${i+1} of ${nodes.length}`));
      const cv=await html2canvas(nodes[i],{scale:2,backgroundColor:'#fff',logging:false});
      const img=await d.embedJpg(await u8(cv,'image/jpeg',.9));const W=595.28,H=Math.max(1,W*cv.height/cv.width);const p=d.addPage([W,H]);p.drawImage(img,{x:0,y:0,width:W,height:H});cv.width=cv.height=1}
     notes.ok.push(t('الملف صفحاته محفوظة كصور جوه وورد والنص جوه مربعات نص، فركّبنا كل صفحة زي ما هي والنص في مكانه.','The .docx keeps its pages as pictures with the text in text boxes, so each page was rebuilt as it is, with the text in place.'));
     notes.warn.push(t('الصفحات بتطلع صور، فالنص مش قابل للتحديد، والخط بيبقى Arial مش خط الأصل.','Pages come out as pictures, so text is not selectable, and the font is Arial rather than the original.'));
     return {res:[{name:base(f.name)+'.pdf',blob:await saveDoc(d)}],notes}}
    finally{cont.remove()}}
   if(raw&&raw.text){
    html=raw.paras.map(x=>{const st=(x.bold?'font-weight:700;':'')+(x.sz?`font-size:${Math.round(x.sz/2*1.1)}px;`:'')+(x.jc==='center'?'text-align:center;':x.jc==='both'?'text-align:justify;':'');
     return `<p dir="${x.rtl?'rtl':'auto'}" style="${st}">${esc(x.t)}</p>`}).join('');
    notes.warn.push(t('النص في الملف كان جوه مربعات نص، فاتحول لفقرات عادية (الشكل مش هيبقى مطابق للأصل بالحرف).','The text sat in text boxes, so it was rebuilt as normal paragraphs (the layout will not match the original exactly).'));
   }else if(raw&&raw.allImgs.length){
    const d=await PDFLib_();
    for(let k=0;k<raw.allImgs.length;k++){const im=raw.allImgs[k];const ab=await (await fetch(im.data)).arrayBuffer();const emb=im.mime==='image/png'?await d.embedPng(ab):await d.embedJpg(ab);const W=595.28,H=Math.max(1,W*emb.height/emb.width);const p=d.addPage([W,H]);p.drawImage(emb,{x:0,y:0,width:W,height:H})}
    notes.warn.push(t('الملف كان صور بس، فكل صورة اتحولت لصفحة.','The file held only pictures, so each one became a page.'));
    return {res:[{name:base(f.name)+'.pdf',blob:await saveDoc(d)}],notes}}
   else throw new Error(t('مفيش نص ولا صور في الملف ده','No text or pictures found in this file'))}
  const W=794,H=1123,M=56;const box=document.createElement('div');box.id='w2p';
  box.style.cssText=`position:absolute;left:-20000px;top:0;width:${W}px;padding:${M}px;background:#fff;color:#000;font:16px/1.6 "Segoe UI",Tahoma,"Noto Sans Arabic",Arial,sans-serif;box-sizing:border-box`;
  box.innerHTML='<style>#w2p p,#w2p h1,#w2p h2,#w2p h3,#w2p li,#w2p td{unicode-bidi:plaintext}#w2p p{margin:0 0 10px}#w2p img{max-width:100%}#w2p table{border-collapse:collapse;width:100%}#w2p td,#w2p th{border:1px solid #999;padding:4px}</style>'+html;
  document.body.appendChild(box);
  try{await Promise.all([...box.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})));
   if(!plain(box.innerHTML).length&&!box.querySelector('img'))throw new Error(t('مفيش محتوى ظاهر في الملف ده','Nothing visible to convert in this file'));
   const full=box.scrollHeight;const blocks=[...box.children].filter(e=>e.tagName!=='STYLE').map(e=>({top:e.offsetTop,bot:e.offsetTop+e.offsetHeight}));
   const breaks=[0];let start=0;while(start+H<full-1){let end=start+H;const fit=blocks.filter(b=>b.bot<=end&&b.bot>start+H*.3).map(b=>b.bot);if(fit.length)end=Math.max(...fit);breaks.push(end);start=end}
   if(breaks[breaks.length-1]<full)breaks.push(full);
   const d=await PDFLib_();const pages=breaks.length-1;
   for(let i=0;i<pages;i++){c.prog(.1+.85*i/pages,t(`صفحة ${i+1} من ${pages}`,`Page ${i+1} of ${pages}`));const y=breaks[i],h=Math.max(1,breaks[i+1]-y);
    const cv=await html2canvas(box,{scale:2,y,height:h,windowWidth:W,backgroundColor:'#fff',onclone:(doc)=>{const b=doc.getElementById('w2p');if(b)b.style.left='0'}});
    const img=await d.embedJpg(await u8(cv,'image/jpeg',.9));const p=d.addPage([595.28,841.89]);const w=595.28,hh=h*595.28/W;p.drawImage(img,{x:0,y:841.89-hh,width:w,height:hh});cv.width=cv.height=1}
   return {res:[{name:base(f.name)+'.pdf',blob:await saveDoc(d)}],notes}}
  finally{box.remove()}}},
{id:'arabic-repair',cat:'conv',ic:I('check'),col:'#fef9c3',n:['إصلاح نص PDF عربي','Repair Arabic PDF text'],d:['يصلّح طبقة النص في ملفات PDF القديمة اللي النص فيها بيطلع رموز أو مربعات، من غير ما شكل الصفحة يتغير.','Rebuilds the text layer of old PDFs whose text comes out as symbols or boxes, without changing how the page looks.'],accept:PDF,
 steps:[['ارفع الملف','Add a PDF'],['اضغط إصلاح','Press Repair'],['نزّل الملف','Download']],
 note:['بيصلّح ملفات PDF القديمة اللي نصها بيطلع رموز أو مربعات (زي ملفات PDFCreator وGhostscript وأكروبات القديم). ترتيب التواريخ والأرقام في النص المستخرج ممكن يطلع مش مثالي — ده سلوك المكتبة نفسها، والناتج مطابق لمرجعها الرسمي. راجع الأرقام قبل ما تعتمد عليها.','Fixes old PDFs whose text comes out as symbols or boxes (PDFCreator, Ghostscript and old Acrobat files). Dates and numbers in the extracted text can come out in an imperfect order - that is the library\'s own behaviour, and the output matches its official reference. Check numbers before relying on them.'],
 async run(c){c.prog(.08,t('قراءة الملف…','Reading the file…'));await lib('arabicRepair');const AR=window.ArabicRepair;
  if(!AR||typeof AR.repairTextLayer!=='function')throw new Error(t('مكوّن الإصلاح مش اتحمّل. جرّب تحدّث الصفحة.','The repair component did not load. Reload the page and try again.'));
  c.prog(.25,t('بندوّر على جدول الحروف البايظ…','Looking for broken character maps…'));
  const out=await AR.repairTextLayer(new Uint8Array(await buf(c.files[0])));
  if(!out||!out.bytes)throw new Error(t('الملف ده مش من النوع اللي الأداة بتصلّحه: يا إما طبقة نصه سليمة أصلًا، يا إما محمي بباسورد أو تالف. مفيش حاجة نصلحها — ومش بنطلع نسخة مزيّفة عشان تبان إنها اشتغلت. لو عايز تقرا النص، استخدم «PDF إلى نص».','This file is not the kind this tool repairs: its text layer is already fine, or the file is password-protected or damaged. Nothing to repair — and we do not hand back a pretend copy. To read the text, use PDF to Text.'));
  c.prog(.9,t('تجهيز الملف…','Preparing the file…'));
  const fs2=out.fonts||[];const fl=fs2.map(f=>f.name+' ('+f.codes+')').join(' · ');
  const notes={ok:[t('اتصلح جدول الحروف في '+fs2.length+' خط'+(fl?' — '+fl:'')+'. شكل الصفحات زي ما هو، اللي اتغير إن النص بقى قابل للنسخ والبحث.','Rebuilt the character map for '+fs2.length+' font'+(fs2.length===1?'':'s')+(fl?' — '+fl:'')+'. The pages look the same; what changed is that the text is copyable and searchable now.')],
    warn:[t('الإصلاح بيخص طبقة النص بس. راجع النص بعد الإصلاح — خصوصًا التشكيل والأرقام — قبل ما تعتمد عليه.','The repair only touches the text layer. Check the text after repair — especially diacritics and numbers — before relying on it.')]};
  return {res:[{name:base(c.files[0].name)+'-arabic-fixed.pdf',blob:new Blob([out.bytes],{type:'application/pdf'})}],notes}}},
{id:'ocr',cat:'conv',ic:I('ocr'),col:'#d1fae5',n:['استخراج النص (OCR)','OCR - Image/PDF to Text'],d:['حوّل صور أو PDF ممسوح لنص عربي أو إنجليزي تقدر تنسخه.','Extract Arabic or English text from images or scanned PDFs.'],accept:PDF+','+IMG,multi:false,
 opts:[{id:'lang',type:'select',ar:'لغة النص',en:'Language',def:'ara+eng',ch:[['ara+eng','عربي + إنجليزي','Arabic + English'],['ara','عربي','Arabic'],['eng','إنجليزي','English']]},pagesOpt()],
 note:['أول مرة بس: بيتحمّل محرّك القراءة (حوالي ١٢ ميجا) — على نت بطيء ممكن ياخد وقت. أبطأ في الملفات الكبيرة. دقة العربي المقاسة ٣٧–٣٨٪ والتشكيل والأرقام مش موثوقين، راجع النص بعد الاستخراج (التشكيل مش بيتقرا).','First time only: the reading engine is downloaded (about 12 MB) - on a slow connection that takes a while. It is slower on large files. Arabic accuracy depends on image clarity; review the result (diacritics are not read).'],
 steps:[['ارفع صورة أو PDF','Add an image or PDF'],['اختار اللغة','Choose the language'],['انسخ النص أو نزّله','Copy or download the text']],
 async run(c){const f=c.files[0];const isPdf=/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name);let canv=[];
  if(isPdf){const pdf=await openJs(f);const idx=c.o.pages?.trim()?parseRanges(c.o.pages,pdf.numPages):Array.from({length:pdf.numPages},(_,i)=>i);canv=idx.map(i=>async()=>renderPage(pdf,i+1,OCRSCALE))}
  else canv=[async()=>imageToCanvas(f,3000)];
  c.prog(.06,t('أول مرة بس: بنحمّل محرّك القراءة (حوالي ١٢ ميجا) — ممكن ياخد وقت على نت بطيء','First time only: downloading the reading engine (about 12 MB) - it can take a while on a slow connection'));
  const out=await ocrCanvases(canv,c.o.lang,c.prog);
  const oconf=(out.conf||[]).filter(x=>x>0);const oavg=oconf.length?Math.round(oconf.reduce((x,y)=>x+y,0)/oconf.length):0;
  const ocrWarn=oavg?t(`القراءة الضوئية على الملف ده دقتها ${oavg}% — يعني التشكيل والأرقام في النص مش موثوقين. راجع النص قبل ما تعتمد عليه.`,`Optical reading on this file scored ${oavg}% — so diacritics and numbers in the text are not reliable. Check the text before relying on it.`):t('محرّك القراءة مش بيرجّع رقم ثقة للملف ده — راجع النص قبل ما تعتمد عليه، وخصوصًا التشكيل والأرقام.','The reading engine returned no confidence score for this file — check the text before relying on it, especially diacritics and numbers.');
  const text=fixOcr(out.join('\n\n'));if(!text.trim())throw new Error(t('مقدرناش نلاقي نص. جرّب صورة أوضح.','No text found. Try a clearer image.'));
  await lib('docx');const {Document,Packer,Paragraph,TextRun}=docx;const rtl=isRtl(text);
  const doc=new Document({sections:[{children:text.split(/\n+/).map(l=>new Paragraph({bidirectional:rtl,children:[new TextRun({text:l,rightToLeft:rtl,font:'Arial',size:28})]}))}]});
  return {res:[{name:base(f.name)+'.txt',blob:new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'})},{name:base(f.name)+'.docx',blob:await Packer.toBlob(doc)}],text,notes:{warn:[ocrWarn]}}}},
{id:'searchable-pdf',cat:'conv',ic:I('ocr'),col:'#e0f2fe',n:['PDF قابل للبحث','Searchable PDF'],d:['حوّل صور أو PDF ممسوح لملف PDF تقدر تبحث فيه وتنسخ النص منه، ومعاه النص كملف نصي.','Turn images or a scanned PDF into a searchable PDF you can search and copy from, plus the text as a file.'],accept:PDF+','+IMG,multi:false,
 opts:[{id:'lang',type:'select',ar:'لغة النص',en:'Language',def:'ara+eng',ch:[['ara+eng','عربي + إنجليزي','Arabic + English'],['ara','عربي','Arabic'],['eng','إنجليزي','English']]},{id:'deskew',type:'select',ar:'تصحيح ميل الصفحة',en:'Straighten the page',def:'1',ch:[['1','صحّح الميل تلقائيًا (أفضل للتصوير بالموبايل)','Straighten automatically (best for phone photos)'],['0','من غير تصحيح','No straightening']]},{id:'crop',type:'select',ar:'نطاق القراءة',en:'Reading range',def:'0',ch:[['0','الصفحة كلها','Whole page'],['1','حدد الجزء المهم (أفضل للجداول والبطاقات)','Pick the important part (best for tables and cards)']]},pagesOpt()],
 note:['الناتج PDF فيه صورة الصفحة + طبقة نص مخفية فوقها: تقدر تبحث فيه وتنسخ منه، ومعه النص كملف txt وWord. خط اليد مش بيتقرا، ودقة النص المطبوع في صور الموبايل حوالي ٨٠–٨٥٪ من الكلمات — راجع النص قبل ما تعتمد عليه.','The result is a PDF with the page image plus an invisible text layer you can search and copy, with the text as txt and Word. Handwriting is not read; printed text in mobile photos comes out at about 80-85% of words - proofread before relying on it.'],
 steps:[['ارفع صورة أو PDF ممسوح','Add an image or a scanned PDF'],['اختار اللغة','Choose the language'],['نزّل الـPDF القابل للبحث','Download the searchable PDF']],
 async run(c){const f=c.files[0];const isPdf=/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name);let canv=[];
  if(isPdf){const pdf=await openJs(f);const idx=c.o.pages?.trim()?parseRanges(c.o.pages,pdf.numPages):Array.from({length:pdf.numPages},(_,i)=>i);canv=idx.map(i=>async()=>renderPage(pdf,i+1,SPSCALE))}
  else canv=[async()=>imageToCanvas(f,3000)];
  await lib('tess');await lib('pdflib');await lib('docx');
  c.prog(.04,t('بنحمّل محرّك القراءة (أول مرة بس)…','Loading the reading engine (first time only)…'));
  const worker=await Tesseract.createWorker(c.o.lang,1,{workerPath:'/pdf-tools-ar/lib/worker.min.js',corePath:'/pdf-tools-ar/lib/tess/',langPath:'/pdf-tools-ar/lib/tess/lang',gzip:true});
  await worker.setParameters({user_defined_dpi:String(Math.round(SPSCALE*72))});
  const texts=[],parts=[],confs=[];
  let region=null;
  if(c.o.crop==='1'){c.prog(.07,t('اختار الجزء المهم…','Pick the important part…'));const first=await canv[0]();region=await pickRegion(first)}
  try{for(let i=0;i<canv.length;i++){
    c.prog(.08+.85*i/canv.length,t(`قراءة صفحة ${i+1} من ${canv.length}…`,`Reading page ${i+1} of ${canv.length}…`));
    let cv=await canv[i]();
    if(c.o.deskew!=='0'){const ang=deskewAngle(cv);if(Math.abs(ang)>=0.5)cv=rotateCanvas(cv,ang)}
    if(region)cv=cropCanvas(cv,region,1800);
    const url=cv.toDataURL('image/jpeg',.95);
    const r=await worker.recognize(url,{},{pdf:true});
    texts.push((r.data.text||'').trim());parts.push(r.data.pdf);if(r.data&&typeof r.data.confidence==='number')confs.push(Math.round(r.data.confidence));cv.width=cv.height=1;
  }}finally{await worker.terminate()}
  c.prog(.95,t('تجميع الـPDF…','Building the PDF…'));
  const doc=await PDFLib.PDFDocument.create();
  for(const bytes of parts){const src=await PDFLib.PDFDocument.load(bytes,{ignoreEncryption:true,updateMetadata:false});const ps=await doc.copyPages(src,src.getPageIndices());ps.forEach(p=>doc.addPage(p))}
  const pdfBytes=await doc.save();
  const text=fixOcr(texts.join('\n\n'));if(!text.trim())throw new Error(t('مقدرناش نلاقي نص في الملف ده. جرّب صورة أوضح أو صفحة تانية.','No text found in this file. Try a clearer image or another page.'));
  const {Document,Packer,Paragraph,TextRun}=docx;const rtl=isRtl(text);
  const wdoc=new Document({sections:[{children:text.split(/\n+/).map(l=>new Paragraph({bidirectional:rtl,children:[new TextRun({text:l,rightToLeft:rtl,font:'Arial',size:28})]}))}]});
  const savg=confs.length?Math.round(confs.reduce((x,y)=>x+y,0)/confs.length):0;
  const sWarn=savg?t(`القراءة الضوئية على الملف ده دقتها ${savg}% — يعني التشكيل والأرقام في النص مش موثوقين. راجع النص قبل ما تعتمد عليه.`,`Optical reading on this file scored ${savg}% — so diacritics and numbers in the text are not reliable. Check the text before relying on it.`):t('محرّك القراءة مش بيرجّع رقم ثقة للملف ده — راجع النص قبل ما تعتمد عليه، وخصوصًا التشكيل والأرقام.','The reading engine returned no confidence score for this file — check the text before relying on it, especially diacritics and numbers.');
  return {res:[{name:base(f.name)+'-searchable.pdf',blob:new Blob([pdfBytes],{type:'application/pdf'})},{name:base(f.name)+'.txt',blob:new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'})},{name:base(f.name)+'.docx',blob:await Packer.toBlob(wdoc)}],text,notes:{warn:[sWarn]}}}},
{id:'pdf-to-text',cat:'conv',ic:I('pdf-to-text'),col:'#ecfccb',n:['PDF إلى نص','PDF to Text'],d:['استخرج النص من PDF في ملف TXT.','Extract the text from a PDF into a TXT file.'],accept:PDF,
 steps:[['ارفع الملف','Add a PDF'],['اضغط استخراج','Press Extract'],['انسخ أو نزّل النص','Copy or download the text']],
 async run(c){c.prog(.02,t('قراءة الملف…','Reading the file…'));const pdf=await openJs(c.files[0]);c.prog(.05,t('استخراج النص…','Extracting the text…'));const {pages,notes:nn}=await pagesWithOcr(pdf,c.prog,false,c.files[0]);const text=pages.map(p=>p.paras.map(x=>x.text).join('\n')).join('\n\n');
  if(!text.trim())throw new Error(t('مفيش نص في الملف.','No text found.'));
  const notes={ok:[t('النص اتاخد مباشرة من الملف حيث أمكن.','Text was taken directly from the file where possible.')],warn:[]};if(nn.stop)notes.stop=nn.stop;
  /* a font whose glyphs map to Latin codes shows up as Latin letters stuck inside Arabic words */
  {const mix=(text.match(/(?<=[\u0600-\u06FF])[A-Za-z](?![A-Za-z0-9])|(?<![A-Za-z0-9])[A-Za-z](?=[\u0600-\u06FF])/g)||[]).length;
   if(mix>0)notes.warn.push(t(`لقينا حروف أو تشكيل مش متحقّق في الناتج (${mix} موضع فيه حرف لاتيني جوّه كلمة عربية) — ده عيب في جدول حروف الملف نفسه. راجع النص قبل ما تستخدمه.`,`We found unverified characters in the output (${mix} places where a Latin letter sits inside an Arabic word) — the file's own character table is at fault. Proofread before using it.`));}
  /* broken words: if many output words are a single letter, the text is cut up and must not be presented as reliable */
  {const ws=text.split(/\s+/).filter(x=>x);const brk=ws.length?ws.filter(x=>x.length===1&&/[\u0600-\u06FF]/.test(x)).length/ws.length:0;
   if(brk>0.05)notes.warn.push(t(`النص المستخرج مش موثوق — ${Math.round(brk*100)}% من الكلمات مقطوعة (كلمة من حرف واحد). الملف ده بيرسم الحروف متباعدة، فالكلمات بتتقسم. جرّب «PDF قابل للبحث» أو راجع النص كلمة كلمة قبل ما تعتمد عليه.`,`The extracted text is not reliable - ${Math.round(brk*100)}% of the words are cut up (a word of one letter). This file draws its letters far apart, so words get split. Try Searchable PDF or check the text word by word before relying on it.`));}
  /* two or more English words side by side can come out in reversed word order, because the file itself draws them that way */
  if(/[A-Za-z]{2,}[ \t]+[A-Za-z]{2,}/.test(text))notes.warn.push(t('لو السطر فيه أكتر من كلمة إنجليزية متجاورة، ترتيبهم ممكن يطلع مقلوب زي ما هو مرسوم في الملف نفسه — راجع النص قبل ما تعتمد عليه.','If a line has two or more English words next to each other, their order can come out the way the file itself draws it — check the text before relying on it.'));
  notes.warn.push(t('التشكيل ممكن يتحرك حرف في بعض الملفات (الحروف نفسها بتفضل صح) — راجع النص لو التشكيل مهم.','Diacritics can shift by one letter in some files (the letters themselves stay correct) — proofread if diacritics matter.'));
  {const mm=pages.map((p,i)=>[i+1,p.miss||0]).filter(x=>x[1]>0);
   if(mm.length)notes.warn.push(t(`الصفحات ${mm.map(x=>x[0]).join('، ')}: فيها حروف الملف نفسه مش مسجّل لها حرف في جدول الحروف، فمقدرناش نعرفها وسيبنا مكانها فاضي. راجع النص.`,`Pages ${mm.map(x=>x[0]).join(', ')}: the file itself has glyphs with no character assigned in its font table, so they could not be identified and were left out. Please proofread.`))}
   {const la=pages.map((p2,i2)=>[i2+1,lamAlefLeft((p2.paras||[]).map(q=>q.text||'').join(' '))]).filter(x=>x[1]>0);
    if(la.length)notes.warn.push(t(`الصفحات ${la.map(x=>x[0]).join('، ')}: فيها ${la.reduce((a2,x)=>a2+x[1],0)} حالة لام-ألف مقلوبة (زي «األزمات» بدل «الأزمات») — الملف بيرسم اللام والألف بترتيب مقلوب. راجع النص.`,`Pages ${la.map(x=>x[0]).join(', ')}: ${la.reduce((a2,x)=>a2+x[1],0)} lam-alef cases are inverted (like «األزمات» instead of «الأزمات») - the file draws the lam and the alef in reversed order. Check the text.`));}
  if(nn.ocr.length)notes.warn.push(t(`الصفحات ${nn.ocr.join('، ')} اتقرت بالـOCR (النص المضمّن تالف أو الصفحة صورة): التشكيل بيضيع وراجع النص.`,`Pages ${nn.ocr.join(', ')} were read with OCR (embedded text unusable or the page is an image): diacritics are lost, please proofread.`));
  return {res:[{name:base(c.files[0].name)+'.txt',blob:new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'})}],text,notes}}},
{id:'image-converter',cat:'img',ic:I('image-converter'),col:'#fce7f3',n:['تحويل وضغط الصور','Image Converter & Compressor'],d:['حوّل بين JPG وPNG وWebP وصغّر الحجم والأبعاد.','Convert between JPG, PNG and WebP, shrink size and dimensions.'],accept:IMG,multi:true,min:1,
 opts:[{id:'fmt',type:'select',ar:'الصيغة',en:'Format',def:'jpg',ch:[['jpg','JPG','JPG'],['png','PNG','PNG'],['webp','WebP','WebP']]},{id:'q',type:'number',ar:'الجودة (10-100)',en:'Quality (10-100)',def:80},{id:'maxw',type:'number',ar:'أقصى عرض/ارتفاع بالبكسل (فاضي = الأصلي)',en:'Max width/height in px (empty = original)',def:''}],
 steps:[['ارفع الصور','Add images'],['اختار الصيغة والجودة','Pick format and quality'],['نزّل الصور','Download']],
 async run(c){const res=[];let i=0;const mt={jpg:'image/jpeg',png:'image/png',webp:'image/webp'}[c.o.fmt];
  for(const f of c.files){const cv=await imageToCanvas(f,+c.o.maxw>0?+c.o.maxw:20000);const b=await toBlob(cv,mt,Math.min(1,Math.max(.1,(+c.o.q||80)/100)));res.push({name:base(f.name)+'.'+c.o.fmt,blob:b});c.prog(++i/c.files.length,f.name);cv.width=cv.height=1}return res}}
,{id:'privacy',cat:'opt',ic:I('lock'),col:'#dcfce7',n:['تنظيف بيانات الملف','Clean file metadata'],d:['شيل اسم المؤلف واسم البرنامج والتواريخ المخزّنة جوه الملف.','Remove the author, the software and the stored dates from inside the file.'],accept:PDF,
 opts:[],
 steps:[['ارفع الملف','Add the file'],['شوف اللي جواه','See what is inside'],['نزّل النسخة النظيفة','Download the clean copy']],
 async run(c){
   const b0=await buf(c.files[0]);
   await lib('pdflib');
   const d=await PDFLib.PDFDocument.load(b0,{ignoreEncryption:true,updateMetadata:false});
   const g=k=>{try{const v=d[k]();return v?String(v):''}catch(e){return ''}};
   const info={author:g('getAuthor'),creator:g('getCreator'),title:g('getTitle')};
   const raw=new TextDecoder('latin1').decode(b0);
   const cnt=k=>(raw.match(new RegExp(k.replace(/\//g,'\\/'),'g'))||[]).length;
   const flags=[['/JavaScript','جافاسكريبت جوه الملف','JavaScript inside the file'],['/EmbeddedFiles','ملفات مرفقة جوه الملف','embedded files'],['/AcroForm','نموذج قابل للتعبئة','a fillable form']].map(x=>[x[1],x[2],cnt(x[0])]).filter(x=>x[2]>0);
   const notes={ok:[],warn:[]};
   const had=[['المؤلف','author',info.author],['البرنامج اللي كتب الملف','the software that wrote it',info.creator],['العنوان','title',info.title]].filter(x=>x[2]);
   if(had.length)notes.ok.push(t('اتشال من الملف: '+had.map(x=>x[0]+' «'+x[2]+'»').join('، '),'Removed from the file: '+had.map(x=>x[1]+' "'+x[2]+'"').join(', ')));
   else notes.ok.push(t('الملف مكانش فيه اسم مؤلف ولا عنوان مخزّن.','The file had no stored author or title.'));
   notes.warn.push(t('سطر Producer بيفضل وبيكتب «pdf-tools» — مفيش طريقة نخفيه.','The Producer line stays and reads "pdf-tools"; there is no way to hide it.'));
   if(flags.length)notes.warn.push(t('حاجات تانية موجودة ومش بتتشال بالأداة دي: '+flags.map(x=>x[0]).join('، '),'Other things present that this tool does not remove: '+flags.map(x=>x[1]).join(', ')));
   d.setAuthor('');d.setTitle('');d.setSubject('');d.setCreator('');d.setProducer('pdf-tools');
   try{d.setCreationDate(new Date(0));d.setModificationDate(new Date(0))}catch(e){}
   try{const M=PDFLib.PDFName.of('Metadata');if(d.catalog.get(M))d.catalog.delete(M)}catch(e){}
   return {res:[{name:base(c.files[0].name)+'-clean.pdf',blob:await saveDoc(d)}],notes};
 }},

{id:'inspect',cat:'opt',ic:I('info'),col:'#e0f2fe',n:['فحص خصوصية الملف','File privacy check'],d:['شوف اللي جوه ملفك قبل ما تبعته: المؤلف والبرنامج والمرفقات والجافاسكريبت.','See what is inside your file before you send it: author, software, attachments, JavaScript.'],accept:PDF,
 opts:[],
 steps:[['ارفع الملف','Add the file'],['اقرا التقرير','Read the report'],['نزّل التقرير','Download the report']],
 async run(c){
   const b0=await buf(c.files[0]);
   await lib('pdflib');
   const d=await PDFLib.PDFDocument.load(b0,{ignoreEncryption:true,updateMetadata:false});
   const g=k=>{try{const v=d[k]();return v?String(v):''}catch(e){return ''}};
   const raw=new TextDecoder('latin1').decode(b0);
   const cnt=k=>(raw.match(new RegExp(k.replace(/\//g,'\\/'),'g'))||[]).length;
   const rows=[
     [t('المؤلف','Author'),g('getAuthor')||t('مش مخزّن','not stored')],
     [t('البرنامج اللي كتب الملف','Creator software'),g('getCreator')||t('مش مخزّن','not stored')],
     [t('البرنامج اللي صدّر الملف','Producer'),g('getProducer')||t('مش مخزّن','not stored')],
     [t('العنوان','Title'),g('getTitle')||t('مش مخزّن','not stored')],
     [t('الموضوع','Subject'),g('getSubject')||t('مش مخزّن','not stored')],
     [t('تاريخ الإنشاء','Created'),String(d.getCreationDate()||t('مش مخزّن','not stored'))],
     [t('آخر تعديل','Last modified'),String(d.getModificationDate()||t('مش مخزّن','not stored'))],
     [t('عدد الصفحات','Pages'),String(d.getPageCount())],
   ];
   const chk=[['/JavaScript',t('جافاسكريبت جوه الملف','JavaScript inside the file')],['/EmbeddedFiles',t('ملفات مرفقة جوه الملف','Embedded files')],['/AcroForm',t('نموذج قابل للتعبئة','Fillable form')],['/Annots',t('تعليقات وملاحظات','Comments and annotations')],['/Metadata',t('بيانات XMP','XMP metadata')]];
   const found=chk.map(x=>[x[1],cnt(x[0])]);
   const notes={ok:[],warn:[]};
   const has=found.filter(x=>x[1]>0);
   if(has.length)notes.warn.push(t('الملف فيه: '+has.map(x=>x[0]).join('، ')+'. التقرير فيه التفاصيل.','The file contains: '+has.map(x=>x[0]).join(', ')+'. The report has the details.'));
   else notes.ok.push(t('مفيش مرفقات ولا جافاسكريبت ولا نماذج جوه الملف.','No attachments, JavaScript or forms inside the file.'));
   notes.warn.push(t('ده فحص لبيانات الملف مش لمحتوى الصفحات: النص المخفي بالرسم أو الصور مش بيتكشف هنا.','This checks the file metadata, not the page content: text hidden by drawing or images is not detected here.'));
   const L=[t('تقرير فحص الخصوصية','Privacy check report'),'====================',t('الملف','File')+': '+c.files[0].name,''];
   for(const r of rows)L.push(r[0]+': '+r[1]);
   L.push('','-- '+t('حاجات موجودة جوه الملف','Present inside the file')+' --');
   for(const f of found)L.push(f[0]+': '+(f[1]?t('موجود','present')+' ('+f[1]+')':t('مش موجود','absent')));
   L.push('','-- '+t('ملاحظات','Notes')+' --',t('الملف اتعالج على جهازك ومش بيترفع.','The file was processed on your device and never uploaded.'));
   return {res:[{name:base(c.files[0].name)+'-privacy.txt',blob:new Blob([L.join('\n')],{type:'text/plain;charset=utf-8'})}],notes};
 }},

{id:'lock',cat:'opt',ic:I('lock'),col:'#fee2e2',n:['قفل PDF بكلمة سر','Password-protect a PDF'],d:['حط كلمة سر على الملف بتشفير AES-256، والملف مش بيسيب جهازك.','Put a password on the file with AES-256 encryption; the file never leaves your device.'],accept:PDF,
 opts:[{id:'pw',type:'password',ar:'كلمة السر',en:'Password',req:true}],
 steps:[['ارفع الملف','Add the PDF'],['اكتب كلمة السر','Type the password'],['نزّل الملف المقفول','Download the locked file']],
 async run(c){
   const pw=String(c.o.pw||'');
   if(pw.length<4)throw new Error(t('كلمة السر لازم ٤ حروف على الأقل.','The password must be at least 4 characters.'));
   c.prog(.1,t('بنحمّل أداة التشفير…','Loading the encryption tool…'));
   if(!window.Module)await new Promise((ok,bad)=>{const sc=document.createElement('script');sc.src='/pdf-tools-ar/lib/qpdf.js';sc.onload=ok;sc.onerror=bad;document.head.appendChild(sc)});
   const qpdf=await window.Module({locateFile:x=>x.endsWith('.js')?'/pdf-tools-ar/lib/qpdf.js':'/pdf-tools-ar/lib/qpdf.wasm'});
   const f=c.files[0];
   c.prog(.5,t('بنقفل الملف…','Encrypting the file…'));
   try{qpdf.FS.mkdir('/in')}catch(e){}
   try{qpdf.FS.mkdir('/out')}catch(e){}
   const src=new Uint8Array(await buf(f));
   qpdf.FS.writeFile('/in/'+f.name, src);
   let rc=0;
   try{rc=qpdf.callMain(['/in/'+f.name,'--encrypt',pw,pw,'256','--','/out/locked.pdf'])}catch(e){throw new Error(t('مقدرناش نقفل الملف: ','Could not encrypt the file: ')+(e&&e.message?e.message:String(e)))}
   let out;
   try{out=qpdf.FS.readFile('/out/locked.pdf')}catch(e){throw new Error(t('المكتبة مكتبتش ملف ناتج (كود '+rc+').','The library produced no output file (code '+rc+').'))}
   if(!out||out.length<100)throw new Error(t('الملف الناتج فاضي.','The output file is empty.'));
   const notes={ok:[],warn:[]};
   notes.ok.push(t('الملف اتقفل بتشفير AES-256 (qpdf). عشان تفتحه في أي قارئ هيتطلب كلمة السر.','The file was encrypted with AES-256 (qpdf). Any reader will ask for the password to open it.'));
   notes.warn.push(t('كلمة السر مش بتتخزن عندنا ومش بتتبعت لأي سيرفر، والتشفير كله حصل جوه متصفحك. لو نسيتها مفيش طريقة نفتح الملف.','The password is not stored or sent anywhere; the encryption happened inside your browser. If you lose it, the file cannot be opened.'));
   return {res:[{name:base(f.name)+'-locked.pdf',blob:new Blob([out],{type:'application/pdf'})}],notes};
 }},
{id:'unlock',cat:'opt',ic:I('lock'),col:'#fef9c3',n:['فك قفل PDF بكلمة السر','Remove a PDF password'],d:['افتح ملف PDF بيكلمة السر بتاعتك ونزّل نسخة من غير حماية. الملف مش بيسيب جهازك.','Open your own PDF with its password and download a copy without the protection. The file never leaves your device.'],accept:PDF,
 note:['الأداة دي بتفتح ملفك انت بكلمة السر بتاعتك. مش بتكسر حماية ملف مش بتاعك، ومفيش طريقة تفتح ملف من غير كلمة السر بتاعته.','This opens your own file with your own password. It does not break protection on someone else\'s file, and no file can be opened without its password.'],
 opts:[{id:'pw',type:'password',ar:'كلمة السر',en:'Password',req:true}],
 steps:[['ارفع الملف','Add the PDF'],['اكتب كلمة السر','Type its password'],['نزّل النسخة المفتوحة','Download the unlocked copy']],
 async run(c){
  const pw=String(c.o.pw||'');
  if(!pw)throw new Error(t('اكتب كلمة السر الأول.','Type the password first.'));
  const f=c.files[0];
  c.prog(.05,t('بنتأكد إن الملف مقفول…','Checking whether the file is protected…'));
  await lib('pdfjs');
  const bytes=new Uint8Array(await buf(f));
  let enc=false;
  try{const d=await pdfjsLib.getDocument({data:bytes.slice(0)}).promise;await d.destroy()}catch(e){if(e&&e.name==='PasswordException')enc=true;else throw e}
  if(!enc)throw new Error(t('الملف ده أصلًا مش مقفول بكلمة سر، فمفيش حاجة تتشال.','This file is not password-protected, so there is nothing to remove.'));
  c.prog(.15,t('بنحمّل أداة فك القفل…','Loading the unlock tool…'));
  if(!window.Module)await new Promise((ok,bad)=>{const sc=document.createElement('script');sc.src='/pdf-tools-ar/lib/qpdf.js';sc.onload=ok;sc.onerror=bad;document.head.appendChild(sc)});
  const qpdf=await window.Module({locateFile:x=>x.endsWith('.js')?'/pdf-tools-ar/lib/qpdf.js':'/pdf-tools-ar/lib/qpdf.wasm'});
  c.prog(.45,t('بنفتح الملف…','Opening the file…'));
  try{qpdf.FS.mkdir('/in')}catch(e){}
  try{qpdf.FS.mkdir('/out')}catch(e){}
  qpdf.FS.writeFile('/in/'+f.name,bytes);
  let rc=0;
  try{rc=qpdf.callMain(['/in/'+f.name,'--password='+pw,'--decrypt','--','/out/open.pdf'])}catch(e){}
  let out=null;
  try{out=qpdf.FS.readFile('/out/open.pdf')}catch(e){}
  if(!out||out.length<100)throw new Error(t('مقدرناش نفتح الملف. أرجح حاجة إن كلمة السر غلط — راجعها وجرّب تاني.','Could not open the file. The password is most likely wrong — check it and try again.'));
  c.prog(.9,t('بنتأكد إن النسخة بقت من غير حماية…','Confirming the copy is unprotected…'));
  let stillLocked=true;
  try{const d2=await pdfjsLib.getDocument({data:out.slice(0)}).promise;await d2.destroy();stillLocked=false}catch(e){}
  if(stillLocked)throw new Error(t('النسخة الناتجة لسه مقفولة، فمش هنسلّمها. جرّب ملف تاني أو كلمة سر تانية.','The result is still protected, so it will not be handed over. Try another file or another password.'));
  const notes={ok:[],warn:[]};
  const info=t('الملف اتفك قفله ونسخة من غير كلمة سر جاهزة.','The file was unlocked and an unprotected copy is ready.');
  notes.warn.push(t('النسخة الجديدة مفيهاش حماية، فخد بالك من مكان ما تحفظها أو تبعتها.','The new copy has no protection, so be careful where you save or send it.'));
  return {res:[{name:base(f.name)+'-unlocked.pdf',blob:new Blob([out],{type:'application/pdf'})}],info,notes};
 }},
];
async function PDFLib_(){await lib('pdflib');return PDFLib.PDFDocument.create()}
const byId=Object.fromEntries(T.map(x=>[x.id,x]));

/* ---------- UI state ---------- */
let S={tool:null,files:[],o:{},state:null,result:null,busy:false,err:''};
const home=()=>{S.tool=null};

function routeId(){const b=document.body.dataset.tool;if(b&&byId[b])return b;const h=location.hash.replace('#/','').replace('#','');return byId[h]?h:null}
function setMeta(tool){
  const brand=t('أدوات PDF','PDF Tools');
  if(tool){document.title=`${tool.n[lang==='ar'?0:1]} - ${t('مجانًا أونلاين','free online')} | ${brand}`}
  else document.title=t('أدوات PDF مجانية: دمج وتقسيم وضغط وتحويل PDF إلى وورد','Free PDF tools: merge, split, compress, convert PDF to Word');
}
function head(){
  document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
  $('#brand').textContent=t('أدوات PDF','PDF Tools');
  const sel=$('#langsel');
  if(sel){const cur=sel.value;const allow=(document.body.dataset.langs||'').split(',').filter(Boolean);const LS=allow.length?LANGS.filter(l=>allow.includes(l[0])):LANGS;sel.innerHTML=LS.map(l=>`<option value="${l[0]}"${l[0]===(cur||lang)?' selected':''}>${l[1]}</option>`).join('');sel.value=lang}
  $('#foot').innerHTML=`${t('جميع الحقوق محفوظة','All rights reserved')} © ${t('يوسف شتا','Yossef Sheta')} · ${t('ملفاتك بتتعالج على جهازك ومش بتترفع لأي سيرفر','Your files are processed on your device and never uploaded')}<br><span style="display:inline-block">${t('بنعدّ عدد الزوار يوميًا من غير كوكيز ومن غير ما نخزّن الـIP','We count daily visitors — no cookies, no IP stored.')}</span>`;
}
function render(){
  head();const tool=S.tool?byId[S.tool]:null;setMeta(tool);
  const app=$('#app');app.innerHTML=tool?toolView(tool):homeView();
  if(tool)bindTool(tool);else bindHome();
}
function homeView(){
  const li=lang==='ar'?0:1;
  let h=`<section class="hero">${HAS_SEO?'':H1(t('كل أدوات PDF في مكان واحد. مجانًا.','Every PDF tool in one place. Free.'))}<p>${t('دمج وتقسيم وضغط وتحويل PDF إلى وورد والعكس، وصور إلى PDF، وOCR وأكتر. من غير تسجيل، وبحد أقصى ١٠٠ ميجا و٣٠٠ صفحة للملف، وملفاتك مبتسيبش جهازك.','Merge, split, compress, convert PDF to Word and back, images to PDF, OCR and more. No sign-up, no limits, and your files never leave your device.')}</p>
  <div class="badges"><span class="badge">${I('ok')} ${t('مجاني 100%','100% free')}</span><span class="badge">${I('lock')} ${t('بدون رفع ملفات','No uploads')}</span><span class="badge">${I('phone')} ${t('شغال على الموبايل','Works on mobile')}</span><span class="badge">${I('globe')} ${t('١٠ لغات','10 languages')}</span></div>
  <div class="detect" id="detect"><label class="dtpick" id="dtpick">${I('folder')}<span>${t('ارمي ملف وهنقولك أنسب أداة','Drop a file and we will pick the right tool')}</span></label><input id="dfile" type="file" hidden><div class="dtres" id="dtres" hidden></div></div>
  <input class="search" id="q" type="search" placeholder="${t('ابحث عن أداة... (مثلًا: دمج)','Search tools... (e.g. merge)')}"></section><div id="list">`;
  h+=listHTML('');h+='</div>';
  h+=`<div class="why"><div><b>${I('lock')} ${t('خصوصية حقيقية','Real privacy')}</b>${t('المعالجة كلها جوه المتصفح. الملف مش بيترفع ولا بيتخزّن في أي مكان.','All processing happens in your browser. Files are never uploaded or stored.')}</div><div><b>${I('inf')} ${t('بحد واضح','Clear limits')}</b>${t('الحد ١٠٠ ميجا و٣٠٠ صفحة للملف، ومفيش حد يومي ولا حساب ولا إعلانات مزعجة.','No daily caps, no account, no pop-ups.')}</div><div><b>${I('phone')} ${t('لأي جهاز','Any device')}</b>${t('بيشتغل على الموبايل والكمبيوتر وبدون تثبيت.','Works on phone and computer, no install.')}</div></div>`;
  return h;
}
function listHTML(q){
  const li=lang==='ar'?0:1;q=q.trim().toLowerCase();let h='';
  for(const c of catOrder){
    const ts=T.filter(x=>x.cat===c&&(!q||(x.n.join(' ')+x.d.join(' ')).toLowerCase().includes(q)));if(!ts.length)continue;
    h+=`<h2 class="cat">${C[c][li]}</h2><div class="grid">`+ts.map(x=>`<a class="tool" href="${U('/'+x.id+'/')}" data-id="${x.id}"><div class="ic" style="background:${x.col}">${x.ic}</div><h3>${esc(x.n[li])}</h3><p>${esc(x.d[li])}</p></a>`).join('')+'</div>';
  }
  return h||`<p style="text-align:center;color:var(--mut)">${t('مفيش أداة بالاسم ده','No matching tool')}</p>`;
}
function bindHome(){
  $('#q').addEventListener('input',e=>{$('#list').innerHTML=listHTML(e.target.value);bindLinks()});bindLinks();
  const df=$('#dfile');if(df)df.addEventListener('change',e=>{const l=[...e.target.files];if(l.length)detectFiles(l)});
  const dp=$('#dtpick');if(dp){['dragover','dragenter'].forEach(ev=>dp.addEventListener(ev,e=>{e.preventDefault();dp.classList.add('over')}));['dragleave','drop'].forEach(ev=>dp.addEventListener(ev,e=>{e.preventDefault();dp.classList.remove('over')}));dp.addEventListener('drop',e=>{const l=[...(e.dataTransfer&&e.dataTransfer.files)||[]];if(l.length)detectFiles(l)})}
}
function bindLinks(){document.querySelectorAll('a[data-id]').forEach(a=>a.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey)return;e.preventDefault();go(a.dataset.id)}))}
function go(id){
  S={tool:id,files:[],o:{},state:null,result:null,busy:false,err:''};
  history.pushState({},'',U(id?'/'+id+'/':'/'));render();window.scrollTo(0,0);
}
window.addEventListener('popstate',()=>{const p=location.pathname.replace(/\//g,'');S={tool:byId[p]?p:null,files:[],o:{},state:null,result:null,busy:false,err:''};render()});
{const sel=$('#langsel');if(sel)sel.addEventListener('change',()=>{const nl=sel.value;try{localStorage.setItem('lang',nl)}catch(e){};const p=location.pathname.replace(/^\/(ar|en|fr|es|de|tr|id|pt|ru|hi)(\/|$)/,'/');location.href=(nl==='ar'?'':'/'+nl)+p;});}

function toolView(x){
  const li=lang==='ar'?0:1;const rel=T.filter(y=>y.id!==x.id&&(y.cat===x.cat)).slice(0,6);const more=rel.length<6?T.filter(y=>y.id!==x.id&&y.cat!==x.cat).slice(0,6-rel.length):[];
  let h=HAS_SEO?'<div class="box" id="work"></div>':`<div class="crumb"><a href="${U('/')}">${t('كل الأدوات','All tools')}</a> › ${esc(x.n[li])}</div><div class="toolhead">${H1(x.ic+" "+esc(x.n[li]))}<p>${esc(x.d[li])}</p></div><div class="box" id="work"></div>`;
  h+=`<h2 class="cat">${t('إزاي تستخدمها','How to use it')}</h2><ol class="steps">${x.steps.map(s=>`<li>${esc(s[li])}</li>`).join('')}</ol>`;
  h+=`<h2 class="cat">${t('أدوات تانية','More tools')}</h2><div class="rel">${[...rel,...more].map(y=>`<a href="${U('/'+y.id+'/')}" data-id="${y.id}">${y.ic} ${esc(y.n[li])}</a>`).join('')}</div>`;
  return h;
}
function bindTool(x){drawWork(x);bindLinks()}

async function detectFiles(list){
  const box=$('#dtres');if(!box)return;box.hidden=false;
  box.innerHTML=`<div class="dtmsg">${t('بقرأ الملف…','Reading the file...')}</div>`;
  let rec;
  try{rec=await analyzeFiles(list)}catch(e){rec={reason:t('مش قادر أقرا الملف ده.','I could not read this file.'),best:null,alts:[]}}
  let h=`<div class="dtmsg">${esc(rec.reason)}</div>`;
  if(rec.best){const b=byId[rec.best];
    h+=`<div class="dtrow"><span class="dtlbl">${t('أنسب أداة:','Best tool:')}</span><button class="btn sm dtgo" data-go="${rec.best}">${b.ic} ${esc(b.n[lang==='ar'?0:1])}</button></div>`;
    const alts=(rec.alts||[]).filter(id=>byId[id]);
    if(alts.length)h+=`<div class="dtrow"><span class="dtlbl">${t('خيارات تانية:','Other options:')}</span>${alts.map(id=>`<button class="btn sm sec dtgo" data-go="${id}">${byId[id].ic} ${esc(byId[id].n[lang==='ar'?0:1])}</button>`).join('')}</div>`;
  }
  box.innerHTML=h;
  box.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>handoff(b.dataset.go,list));
}
async function analyzeFiles(list){
  const f=list[0];const name=(f.name||'').toLowerCase();const li=lang==='ar'?0:1;
  if(/\.docx?$/.test(name))return{reason:t('ملف Word، تقدر تحوّله PDF على طول.','Word file. You can convert it to PDF right away.'),best:'word-to-pdf',alts:[]};
  const isImg=/^image\//.test(f.type||'')||/\.(jpe?g|png|webp|gif|bmp)$/.test(name);
  if(isImg){
    if(list.length>1)return{reason:t('مجموعة صور، تنفع تتحوّل PDF واحد أو تتغيّر صيغتها.','Several images. They can become one PDF or change format.'),best:'jpg-to-pdf',alts:['image-converter']};
    return{reason:t('دي صورة، تنفع تتغيّر صيغتها أو تتحوّل PDF.','This is an image. Change its format or turn it into a PDF.'),best:'image-converter',alts:['jpg-to-pdf']};
  }
  if(!/\.pdf$/.test(name)&&!/pdf/i.test(f.type||''))return{reason:t('النوع ده مش مدعوم هنا.','This file type is not supported here.'),best:null,alts:[]};
  if(f.size>100*1024*1024)return{reason:t('الملف أكبر من ١٠٠ ميجا، لازم تصغّره الأول.','This file is over 100 MB and has to be reduced first.'),best:null,alts:[]};
  let pdf;
  await lib('pdfjs');
  try{pdf=await pdfjsLib.getDocument({data:new Uint8Array(await buf(f))}).promise}
  catch(e){const nm=String((e&&e.name)||'');
    if(/Password/i.test(nm))return{reason:t('الملف عليه كلمة سر. شيلها من أي قارئ PDF الأول وحمّل نسخة بدونها، مفيش عندنا أداة فك حماية.','This file is password protected. Remove the password in any PDF reader first; we do not have an unlock tool.'),best:null,alts:[]};
    return{reason:t('مش قادر أفتح الملف، ممكن يكون تالف.','I could not open the file; it may be damaged.'),best:null,alts:[]};
  }
  if((pdf.numPages||0)>300)return{reason:t('الملف فيه '+pdf.numPages+' صفحة، أكتر من حد الـ٣٠٠ صفحة، الأفضل تقسيمه الأول.','This PDF has '+pdf.numPages+' pages, over the 300-page limit. Split it first.'),best:'split',alts:['compress']};
  let txt='';const n=Math.min(3,pdf.numPages||1);
  for(let i=1;i<=n;i++){try{const pg=await pdf.getPage(i);const tc=await pg.getTextContent();txt+=tc.items.map(x=>x.str||'').join('')}catch(e){}}
  const hasText=txt.replace(/\s/g,'').length>20;
  if(!hasText)return{reason:t('الملف ممسوح ضوئيًا (مفيش نص جوّه)، الأفضل تقرا بالـOCR.','Scanned file with no text layer. OCR is the best choice.'),best:'ocr',alts:['compress']};
  if(f.size>5*1024*1024)return{reason:t('الملف كبير، الأفضل تضغطه الأول وبعدين تشتغل عليه.','Large file. Compress it first, then work on it.'),best:'compress',alts:['pdf-to-word']};
  return{reason:t('الملف فيه نص سليم، تقدر تحوّله Word أو تستخرج النص.','This PDF has a text layer. Convert it to Word or extract the text.'),best:'pdf-to-word',alts:['pdf-to-text']};
}
function handoff(id,files){
  const x=byId[id];if(!x)return;
  go(id);
  S.files=[];S.result=null;S.state=null;S.err='';
  addFiles(x,files);
  setTimeout(()=>{const w=$('#work');if(w)w.scrollIntoView({behavior:'smooth',block:'start'})},120);
}
/* ---------- thumbnails (2026-12-20): file grid + all-pages result preview ---------- */
const THSCALE=.34;
function lazyPaint(host,sel,fn,limit){
  const items=[...host.querySelectorAll(sel)];
  const cap=limit||0;
  (async()=>{
    for(let k=0;k<items.length;k++){
      const el=items[k];
      if(cap&&k>=cap)break;
      if(el.dataset.done)continue;el.dataset.done='1';
      try{const n=await fn(el);if(n)el.appendChild(n)}catch(e){el.innerHTML='<span class="sz">—</span>'}
      await new Promise(r=>setTimeout(r,0));
    }
  })();
}
function fitThumb(el,node,max){
  node.style.maxWidth='100%';node.style.maxHeight=(max||110)+'px';node.style.height='auto';node.style.display='block';node.style.margin='0 auto';node.style.borderRadius='6px';
  return node;
}
async function fileThumb(f){
  if(/^image\//.test(f.type||'')){const img=new Image();img.loading='lazy';img.alt='';img.src=URL.createObjectURL(f);return fitThumb(null,img,110)}
  const pdf=await openJs(f);return fitThumb(null,await renderPage(pdf,1,.42),110);
}
function openBig(srcCanvas,label){
  const old=document.getElementById('bigbox');if(old)old.remove();
  const box=document.createElement('div');box.id='bigbox';box.className='bigbox';
  const inner=document.createElement('div');inner.className='biginner';
  const c2=document.createElement('canvas');c2.width=srcCanvas.width;c2.height=srcCanvas.height;
  c2.getContext('2d').drawImage(srcCanvas,0,0);c2.className='bigcv';
  const cap=document.createElement('div');cap.className='bigcap';cap.textContent=label||'';
  const x=document.createElement('button');x.className='bigx';x.type='button';x.innerHTML='✕';
  inner.appendChild(c2);inner.appendChild(cap);inner.appendChild(x);box.appendChild(inner);document.body.appendChild(box);
  const close=()=>box.remove();
  x.onclick=close;box.onclick=e=>{if(e.target===box)close()};
  document.addEventListener('keydown',function esc(e){if(e.key==='Escape'){close();document.removeEventListener('keydown',esc)}});
}
function drawWork(x){
  const w=$('#work');const li=lang==='ar'?0:1;
  const accept=x.accept;
  let h='';
  if(!S.files.length||(x.multi&&true)){
    h+=`<label class="drop" id="drop"><div class="big">${I('folder',44)}</div><b>${x.multi?t('اختار الملفات أو اسحبها هنا','Choose files or drop them here'):t('اختار الملف أو اسحبه هنا','Choose a file or drop it here')}</b><small>${t('الملفات مبتتحمّلش على أي سيرفر','Files stay on your device')}</small><small>${t('الحد الأقصى للملف: ١٠٠ ميجا و٣٠٠ صفحة','Max per file: 100 MB and 300 pages')}</small><input id="file" type="file" accept="${accept}" ${x.multi?'multiple':''} hidden></label>${/image\//.test(accept)?`<div class="pickalt"><button type="button" id="pickalt">${t('مش بتفتح معاك؟ اختار من ملفات الجهاز','Picker not opening? Choose from device files')}</button></div>`:''}`;
  }
  if(S.files.length){
    const wantTh=(accept===IMG)||x.id==='merge'||x.id==='image-converter';
    if(wantTh){
      h+=`<div class="thumbs fth" id="fth">${S.files.map((f,i)=>`<div class="th" data-i="${i}"><div class="thbox" data-th="${i}"></div><div class="thnm" title="${esc(f.name)}">${esc(f.name)}</div><div class="sz" dir="ltr">${fmtSize(f.size)}</div><div class="btns">${x.multi&&S.files.length>1?`<button class="ib" data-up="${i}">${I('up')}</button><button class="ib" data-dn="${i}">${I('down')}</button>`:''}<button class="ib" data-rm="${i}">${I('x')}</button></div></div>`).join('')}</div>`;
    } else {
      h+=`<ul class="files">${S.files.map((f,i)=>`<li><span class="nm">${esc(f.name)}</span><span class="sz" dir="ltr">${fmtSize(f.size)}</span>${x.multi&&S.files.length>1?`<button class="ib" data-up="${i}">${I('up')}</button><button class="ib" data-dn="${i}">${I('down')}</button>`:''}<button class="ib" data-rm="${i}">${I('x')}</button></li>`).join('')}</ul>`;
    }
  }
  h+=`<div class="err" id="err">${esc(S.err||'')}</div>`;
  if(S.files.length){
    if(x.custom)h+=`<div id="custom"></div>`;
    if(x.opts)h+=`<div class="opts" id="opts"></div>`;
    if(x.id==='split')h+=`<div id="pgpick"></div>`;
    h+=`<div class="prog" id="prog"><i></i></div><div class="msg" id="msg"></div>`;
    const need=x.min||1;
    h+=`<div class="act"><button class="btn big" id="run" ${S.files.length<need?'disabled':''}>${x.id==='organize'?t('حفظ الملف','Save PDF'):x.id==='edit'?t('نزّل الملف الجديد','Download the new PDF'):t('ابدأ: ','Start: ')+esc(x.n[li])}</button></div>`;
    if(x.min>1&&S.files.length<x.min)h+=`<p class="crumb" style="text-align:center">${t('أضف ملف تاني على الأقل','Add at least one more file')}</p>`;
    if(x.short)h+=`<p class="crumb" style="margin:10px 0 0;padding:10px 12px;border-radius:10px;background:#fffbeb;border:1px solid #fcd34d;color:#92400e;font-weight:600;line-height:1.7">${I('warn')} ${esc(x.short[li])}</p>`;
    if(x.note)h+=`<p class="crumb">${I('info')} ${esc(x.note[li])}</p>`;
  }
  h+=`<div id="result"></div>`;
  w.innerHTML=h;
  const inp=$('#file');if(inp){inp.addEventListener('change',e=>{addFiles(x,[...e.target.files]);if(inp.dataset.alt){inp.accept=inp.dataset.alt;delete inp.dataset.alt}});const pa=$('#pickalt');if(pa)pa.onclick=()=>{if(inp.accept!==''){inp.dataset.alt=inp.accept;inp.accept=''}inp.click()};const dz=$('#drop');
    ['dragover','dragenter'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('over')}));['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('over')}));dz.addEventListener('drop',e=>addFiles(x,[...e.dataTransfer.files]))}
  w.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{S.files.splice(+b.dataset.rm,1);S.result=null;S.state=null;drawWork(x)});
  w.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{const i=+b.dataset.up;if(i>0){[S.files[i-1],S.files[i]]=[S.files[i],S.files[i-1]];drawWork(x)}});
  w.querySelectorAll('[data-dn]').forEach(b=>b.onclick=()=>{const i=+b.dataset.dn;if(i<S.files.length-1){[S.files[i+1],S.files[i]]=[S.files[i],S.files[i+1]];drawWork(x)}});
  const fth=$('#fth');if(fth)lazyPaint(fth,'.thbox[data-th]',el=>fileThumb(S.files[+el.dataset.th]));
  if(x.id==='split')paintPagePicker();
  if(S.files.length){drawOpts(x);const r=$('#run');r&&(r.onclick=()=>run(x));if(x.custom&&!S.state){const rb=$('#run');if(rb&&x.custom==='organize')rb.disabled=true;initCustom(x)}else if(x.custom)mountCustom(x)}
  if(S.result)showResult();
}
/* visual page picker for split (2026-12-20): tap pages instead of typing ranges */
async function paintPagePicker(){
  const host=$('#pgpick');if(!host)return;
  const f=S.files[0];if(!f||S.o.mode!=='ranges'){host.innerHTML='';return}
  host.innerHTML=`<div class="crumb" id="pgph">${t('جرّب تحدد الصفحات بالعين — هنكتب النطاقات لوحده','Pick pages by eye - the ranges are filled for you')}…</div>`;
  let pdf;try{pdf=await openJs(f)}catch(e){host.innerHTML='';return}
  const n=pdf.numPages;
  host.innerHTML=`<div class="pvl">${t('اختار الصفحات — اضغط على الصفحة','Pick pages - tap a page')}</div><div class="thumbs" id="pgrid">${Array.from({length:n},(_,k)=>`<div class="th pg" data-p="${k+1}"><div class="thbox" data-pg="${k+1}"></div><div class="sz" dir="ltr">${k+1}</div></div>`).join('')}</div><p class="crumb" id="pgsel"></p>`;
  const sel=new Set();
  const upd=()=>{
    [...host.querySelectorAll('.pg')].forEach(c=>c.classList.toggle('on',sel.has(+c.dataset.p)));
    const arr=[...sel].sort((a,b)=>a-b);
    const ranges=[];for(const v of arr){const last=ranges[ranges.length-1];if(last&&v===last[1]+1)last[1]=v;else ranges.push([v,v])}
    const txt=ranges.map(([a,b])=>a===b?String(a):a+'-'+b).join(', ');
    const inp=$('#o_ranges');if(inp){inp.value=txt;S.o.ranges=txt}
    const out=$('#pgsel');if(out)out.textContent=txt?(t('النطاقات: ','Ranges: ')+txt):t('مفيش صفحات مختارة','No pages picked');
  };
  host.querySelectorAll('.pg').forEach(card=>{
    card.onclick=()=>{const p=+card.dataset.p;if(sel.has(p))sel.delete(p);else sel.add(p);upd()};
  });
  lazyPaint(host,'.thbox[data-pg]',async el=>{const cv=await renderPage(pdf,+el.dataset.pg,.3);el.appendChild(fitThumb(null,cv,120));return null},40);
  upd();
}
function addFiles(x,list){
  list=list.filter(f=>f&&f.size>=0);if(!list.length)return;
  const okPdf=/pdf/i.test(x.accept);
  list=list.filter(f=>{if(x.accept===PDF)return /pdf$/i.test(f.type)||/\.pdf$/i.test(f.name);if(x.id==='jpg-to-pdf'||x.id==='image-converter')return /^image\//.test(f.type)||/\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name);return true});
  if(!list.length){S.err=t('نوع الملف غير مناسب للأداة دي','This file type does not fit this tool');drawWork(x);return}
  S.err='';S.result=null;
  if(x.multi)S.files.push(...list);else{S.files=[list[0]];S.state=null}
  drawWork(x);
}
function readOpts(x){
  const o={};(x.opts||[]).forEach(p=>{const el=$('#o_'+p.id);if(!el)return;o[p.id]=p.type==='checkbox'?el.checked:el.value});return o;
}
function drawOpts(x){
  const el=$('#opts');if(!el)return;const li=lang==='ar'?0:1;
  (x.opts||[]).forEach(p=>{if(S.o[p.id]===undefined)S.o[p.id]=p.def!==undefined?String(p.def):''});
  const paint=()=>{
    el.innerHTML=x.opts.filter(p=>!p.show||p.show(S.o)).map(p=>{
      const lab=`<label for="o_${p.id}">${esc(lang==='ar'?p.ar:p.en)}${p.req?' *':''}</label>`;
      const hint=p.hint?`<div class="hint">${esc(p.hint[li])}</div>`:'';let ctl;
      if(p.type==='select')ctl=`<select id="o_${p.id}">${p.ch.map(c=>`<option value="${c[0]}" ${S.o[p.id]==c[0]?'selected':''}>${esc(c[li+1])}</option>`).join('')}</select>`;
      else ctl=`<input id="o_${p.id}" type="${p.type}" value="${esc(S.o[p.id])}" ${p.ph?`placeholder="${esc(p.ph)}"`:''} ${p.type==='text'?'dir="auto"':''} ${p.type==='number'?'inputmode="numeric"':''}>`;
      return `<div>${lab}${ctl}${hint}</div>`}).join('');
    x.opts.forEach(p=>{const e=$('#o_'+p.id);if(e)e.addEventListener('input',()=>{S.o[p.id]=e.value;if(p.type==='select'&&x.opts.some(q=>q.show))paint();if(x.id==='split')paintPagePicker()})});
  };paint();if(x.id==='split')paintPagePicker();
}
function setProg(p,m){const pr=$('#prog');if(!pr)return;pr.style.display='block';pr.firstElementChild.style.width=Math.round(Math.min(1,Math.max(0,p))*100)+'%';if(m!==undefined)$('#msg').textContent=m}
async function run(x){
  if(S.busy)return;S.busy=true;S.err='';S.result=null;$('#result').innerHTML='';$('#err').textContent='';const btn=$('#run');btn.disabled=true;
  setProg(.02,t('جارٍ التجهيز...','Preparing...'));
  try{
    const o={...S.o,...readOpts(x)};
    {const MAXF=100*1024*1024;
     for(const f of S.files)if(f.size>MAXF)throw new Error(t(`الملف «${f.name}» أكبر من ١٠٠ ميجا. الموقع كله بيشتغل جوه متصفحك، فمش هينفع نعالج حجم زي ده — قسّمه الأول بأداة «تقسيم PDF» أو صغّره بـ«ضغط PDF».`,`"${f.name}" is over 100 MB. The site runs entirely inside your browser, so it cannot handle that size - split it first with Split PDF or shrink it with Compress PDF.`))}
    for(const p of x.opts||[])if(p.req&&!String(o[p.id]||'').trim())throw new Error(t('املأ الحقل المطلوب: ','Fill the required field: ')+(lang==='ar'?p.ar:p.en));
    let r=await x.run({files:S.files,o,state:S.state,prog:(p,m)=>setProg(p,m)});
    if(Array.isArray(r))r={res:r};
    S.result=r;setProg(1,'');$('#prog').style.display='none';trackConv(x.id);
  }catch(e){console.error(e);S.err=(e&&e.message)||String(e)}
  S.busy=false;
  if(S.err){$('#err').textContent=S.err;$('#prog').style.display='none';$('#msg').textContent=''}
  btn.disabled=false;
  if(S.result)showResult();
}
/* one line per SUCCESSFUL conversion, tool name only - no file, no person (Yossef, 2026-12-20) */
function trackConv(tool){
  try{
    if(navigator.webdriver||window.__nt)return;
    void(0)&&navigator.sendBeacon('/__c',JSON.stringify({t:tool,w:0}));
  }catch(e){}
}
function urlFor(b){const u=URL.createObjectURL(b);return u}
/* editable output name (Yossef, 2026-12-20): the visitor picks the file name on the result card.
   Illegal characters are dropped, an empty name falls back to the tool default, and the extension is
   always the tool's own - a wrong extension would hand the visitor a file that will not open. */
const BADNAME=/[\/\\:*?"<>|]+/g;
function normName(raw,def,ext){
  const strip=n=>String(n||'').replace(BADNAME,' ').replace(/\s+/g,' ').trim().replace(/\.[A-Za-z0-9]{1,6}$/,'').trim();
  let n=strip(raw); if(!n)n=strip(def); if(!n)n='file';
  return n.slice(0,80)+(ext||'');
}
function showResult(){
  const r=S.result;const box=$('#result');if(!box||!r)return;const li=lang==='ar'?0:1;
  const many=r.res.length>1;const nf=n=>n.toLocaleString(lang==='ar'?'ar-EG':'en-US');
  let h='<div class="res">';
  h+=`<div class="reshead"><span class="okic">${I('ok')}</span><div><h3>${t('تم! ملفك جاهز','Done! Your file is ready')}</h3><p class="rsub">${nf(r.res.length)} ${many?t('ملفات جاهزة للتنزيل','files ready to download'):t('ملف جاهز للتنزيل','file ready to download')}</p></div></div>`;
  /* the "this file may be missing letters" warning is a separate card, not part of the success card: success and
     warning must not share one green block (result-screen pass, 2026-12-16) */
  const warnLines=[].concat((r.notes&&r.notes.stop)||[],(r.notes&&r.notes.warn)||[]);
  const stopH=warnLines.length?'<div class="stopcard"><div class="stopbox">'+warnLines.map(x=>I('warn')+' '+esc(x)).join('<br>')+'</div></div>':'';
  if(r.info)h+=`<p class="rinfo">${esc(r.info)}</p>`;
  if(r.notes&&(r.notes.ok||[]).length){
    const okL=r.notes.ok;
    const risky=warnLines.some(x=>String(x).indexOf('لقينا حروف أو تشكيل')>=0);
    h+='<p class="rsum">'+I('check')+' '+esc(risky?t('الملف جاهز للتنزيل — بس راجع التحذير تحت قبل ما تستخدمه.','The file is ready to download — but read the warning below before you use it.'):t('الملف جاهز — التنسيق العربي محفوظ. راجع التشكيل والأرقام بعينك قبل ما تعتمد عليه.','File ready - the Arabic layout is kept. Check the diacritics and the numbers yourself before relying on it.'))+'</p>';
    h+='<details class="rnotes"><summary>'+esc(t('تفاصيل','Details'))+'</summary>'+okL.map(x=>`<p>${I('check')} ${esc(x)}</p>`).join('')+'</details>';}
  const first=r.res[0];
  r.res.forEach(f=>{if(!f._u)f._u=urlFor(f.blob);
    const fx=(f.name.match(/\.[A-Za-z0-9]{1,6}$/)||['.pdf'])[0].toLowerCase();
    h+=`<div class="dlrow"><div class="dlmeta"><span class="sz" dir="ltr">${fmtSize(f.blob.size)}</span></div><label class="fnamewrap"><span class="fnl">${t('اسم الملف — تقدر تغيّره','File name - you can change it')}</span><input class="fname" dir="auto" value="${esc(f.name)}" data-def="${esc(f.name)}" data-ext="${esc(fx)}" maxlength="90" autocomplete="off" spellcheck="false" aria-label="${t('اسم الملف','File name')}"></label><a class="btn big dl" href="${f._u}" download="${esc(f.name)}">${I('dl')} ${t('تنزيل','Download')}</a></div>`});
  if(first){
    if(!first._u)first._u=urlFor(first.blob);
    if(/\.pdf$/i.test(first.name))h+=`<div class="prev"><span class="pvl">${t('معاينة الصفحات — اضغط على أي صفحة تكبّرها','Page previews - tap any page to enlarge')}</span><div class="thumbs" id="resprev"></div></div>`;
    else if(/^image\//.test(first.blob.type||''))h+=`<div class="prev"><img alt="${t('معاينة','Preview')}" src="${first._u}"></div>`;
  }
  if(many)h+=`<div class="act"><button class="btn" id="zip">${I('zip')} ${t('تنزيل الكل ZIP','Download all as ZIP')}</button></div>`;
  if(r.text)h+=`<textarea dir="auto" readonly id="txt">${esc(r.text)}</textarea><div class="act"><button class="btn sec" id="cp">${I('copy')} ${t('نسخ النص','Copy text')}</button><button class="btn sec" id="dlt">${I('dl')} ${t('تنزيل النص','Download text')}</button><span class="cnt" dir="ltr">${nf(r.text.length)} ${t('حرف','characters')}</span></div>`;
  h+=`<p class="privacy">${I('lock')} ${t('الملف اتعالج جوه متصفحك — مفيش حاجة اتبعتت لأي سيرفر','Processed inside your browser - nothing was sent to any server')}</p>`;
  h+=`<div class="act"><button class="btn sec" id="again">${t('ابدأ من جديد','Start over')}</button></div>`;
  h+='</div>'+stopH;box.innerHTML=h;
  box.querySelectorAll('.dlrow').forEach(row=>{
    const inp=row.querySelector('.fname'),a=row.querySelector('a.dl');if(!inp||!a)return;
    const ext=inp.dataset.ext||'',def=inp.dataset.def||inp.value;
    const sync=()=>{const v=normName(inp.value,def,ext);a.setAttribute('download',v);inp.dataset.final=v};
    inp.addEventListener('input',()=>{const c=inp.value.replace(BADNAME,' ');if(c!==inp.value){const p=inp.selectionStart;inp.value=c;try{inp.setSelectionRange(p-1,p-1)}catch(e){}}sync()});
    const commit=()=>{const v=normName(inp.value,def,ext);inp.value=v;sync()};
    inp.addEventListener('blur',commit);inp.addEventListener('change',commit);
    sync();
  });
  const z=$('#zip');if(z)z.onclick=async()=>{z.disabled=true;await lib('jszip');const zip=new JSZip();const nm=[...box.querySelectorAll('.fname')].map(i=>i.dataset.final||i.value);r.res.forEach((f,i)=>zip.file(nm[i]||f.name,f.blob));const b=await zip.generateAsync({type:'blob'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=(base(S.files[0]?.name||'files'))+'.zip';document.body.appendChild(a);a.click();a.remove();z.disabled=false};
  const cp=$('#cp');if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText(r.text)}catch(e){$('#txt').select();document.execCommand('copy')}cp.innerHTML=I('check')+' '+t('اتنسخ','Copied')};
  const dt=$('#dlt');if(dt)dt.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([r.text],{type:'text/plain;charset=utf-8'}));a.download=(base(S.files[0]?.name||'text'))+'.txt';document.body.appendChild(a);a.click();a.remove()};
  const ag=$('#again');if(ag)ag.onclick=()=>{S.files=[];S.result=null;S.state=null;S.err='';render()};
  (async()=>{const grid=$('#resprev');if(!grid||!first)return;
    try{
      const pdf=await openJs(first.blob);const n=pdf.numPages;
      grid.innerHTML=Array.from({length:n},(_,k)=>`<div class="th pagecard" data-p="${k+1}"><div class="thbox" data-pg="${k+1}"></div><div class="sz" dir="ltr">${k+1} / ${n}</div></div>`).join('');
      lazyPaint(grid,'.thbox[data-pg]',async el=>{
        const num=+el.dataset.pg;const cv=await renderPage(pdf,num,THSCALE);el.appendChild(fitThumb(null,cv,150));
        const card=el.closest('.pagecard');card.style.cursor='zoom-in';
        card.onclick=async()=>{const big=await renderPage(pdf,num,.9);openBig(big,(lang==='ar'?'صفحة ':'Page ')+num+' / '+n)};
        return null;
      });
      // lazyPaint appends the node fn returns; renderPage already appended through fitThumb
    }catch(e){const p=grid.closest('.prev');if(p)p.remove()}})();
  box.scrollIntoView({behavior:'smooth',block:'nearest'});
}

/* ---------- custom UIs: organize + sign ---------- */
async function initCustom(x){
  const host=$('#custom');
  if(x.custom==='organize'){
    host.innerHTML=`<p class="crumb">${t('جارٍ تحميل الصفحات...','Loading pages...')}</p>`;
    try{const pdf=await openJs(S.files[0]);S.state={pages:[],thumbs:[]};
      for(let n=1;n<=pdf.numPages;n++){const cv=await renderPage(pdf,n,.35);S.state.pages.push({i:n-1,rot:0,del:false});S.state.thumbs[n-1]=cv}
      mountCustom(x)}catch(e){S.err=e.message;host.innerHTML='';$('#err').textContent=S.err}
  }else if(x.custom==='edit'){
    host.innerHTML=`<p class="crumb">${t('جارٍ فتح الصفحات...','Opening pages...')}</p>`;
    try{
      const pdf=await openJs(S.files[0]);
      /* pages are rasterised one at a time, on the page you are looking at: keeping every page as a canvas
         would exhaust memory on a phone with a long PDF */
      S.state={pdf,n:pdf.numPages,cv:null,cvPage:-1,texts:[],cur:0,sel:-1};
      mountCustom(x);
    }catch(e){S.err=e.message;host.innerHTML='';$('#err').textContent=S.err}
  }else{S.state=makeSigPad();mountCustom(x)}
}
function mountCustom(x){
  const host=$('#custom');if(!host)return;const rb=$('#run');if(rb&&S.files.length)rb.disabled=false;
  if(x.custom==='organize'){
    const st=S.state;host.innerHTML=`<p class="hint2">${t('رتّب الصفحات بالأسهم، أو دوّرها أو احذفها، وبعدين اضغط «حفظ الملف».','Arrange the pages with the arrows, rotate or delete them, then press "Save PDF".')} <button class="btn" id="saveTop" style="margin-top:8px;display:block;width:100%">${t('حفظ الملف','Save PDF')}</button></p><div class="thumbs" id="th"></div>`;
    {const sb=$('#saveTop');if(sb)sb.onclick=()=>{const r=$('#run');if(r&&!r.disabled)r.click()}}
    const paint=()=>{const th=$('#th');th.innerHTML='';st.pages.forEach((p,k)=>{const d=document.createElement('div');d.className='th'+(p.del?' del':'');const cv=st.thumbs[p.i];const c2=document.createElement('canvas');c2.width=cv.width;c2.height=cv.height;c2.getContext('2d').drawImage(cv,0,0);c2.style.transform=`rotate(${p.rot}deg)`;
      const wrap=document.createElement('div');wrap.style.cssText='height:'+Math.round(Math.max(cv.width,cv.height)*(120/Math.max(cv.width,cv.height))*1)+'px;display:flex;align-items:center;justify-content:center;overflow:hidden';c2.style.maxHeight='120px';wrap.appendChild(c2);d.appendChild(wrap);
      d.insertAdjacentHTML('beforeend',`<div>${k+1}</div><div class="btns"><button class="ib" data-a="l">${I('left')}</button><button class="ib" data-a="r">${I('right')}</button><button class="ib" data-a="rot">⟳</button><button class="ib" data-a="del">${p.del?I('undo'):I('remove')}</button></div>`);
      d.querySelectorAll('button').forEach(b=>b.onclick=()=>{const a=b.dataset.a;if(a==='rot')p.rot=(p.rot+90)%360;else if(a==='del')p.del=!p.del;else{const j=a==='l'?k-1:k+1;if(j>=0&&j<st.pages.length)[st.pages[j],st.pages[k]]=[st.pages[k],st.pages[j]]}paint()});th.appendChild(d)})};paint();
  }else if(x.custom==='edit'){
    mountEditor(host);
  }else{
    host.innerHTML=`<p class="crumb">${t('ارسم توقيعك بصوابعك أو الماوس:','Draw your signature with your finger or mouse:')}</p>`;host.appendChild(S.state.cv);host.insertAdjacentHTML('beforeend',`<button class="btn sec sm" id="clr" style="margin-top:8px">${t('مسح','Clear')}</button>`);$('#clr').onclick=()=>S.state.clear();
  }
}
/* ---------- text-on-PDF editor (2026-12-21) ----------
   v1 writes NEW text on top of a page and saves a new PDF. It never rewrites the original text:
   the text layer inside a PDF is not always real text, and the original font is often not embedded. */
function mountEditor(host){
  const st=S.state;if(!st||!st.pdf)return;
  const ensure=async()=>{
    if(st.cv&&st.cvPage===st.cur)return st.cv;
    st.cv=await renderPage(st.pdf,st.cur+1,.9);st.cvPage=st.cur;return st.cv;
  };
  const paint=async()=>{
    const n=st.n;
    host.innerHTML=`<div class="edwrap"><div class="edbar">
      <button class="btn sec sm" id="edPrev" ${st.cur===0?'disabled':''}>‹</button>
      <span class="crumb" style="margin:0">${st.cur+1} / ${n}</span>
      <button class="btn sec sm" id="edNext" ${st.cur===n-1?'disabled':''}>›</button>
      <button class="btn sm" id="edAdd">${t('أضف نص','Add text')}</button>
      </div><div class="edpage" id="edpage"><p class="crumb" style="padding:10px">${t('جارٍ تحميل الصفحة...','Loading page...')}</p></div>
      <div id="edpanel"></div></div>`;
    const pg=$('#edpage');
    let cv;try{cv=await ensure()}catch(e){pg.innerHTML='';$('#err').textContent=e.message||String(e);return}
    pg.innerHTML='';
    const img=new Image();img.src=cv.toDataURL('image/png');img.className='edimg';pg.appendChild(img);
    img.style.display='block';img.style.maxWidth='100%';img.style.height='auto';
    /* the page is drawn at a fixed pixel size and shown scaled down, so box text must be scaled the same way;
       a percentage font-size would resolve against the parent's font size, not the page height */
    const fit=()=>{const k=(img.clientWidth||cv.width)/cv.width;pg.querySelectorAll('.edbox').forEach(el=>{const tt=st.texts[+el.dataset.i];if(tt)el.style.fontSize=Math.max(8,tt.size*k)+'px'})};
    img.addEventListener('load',fit);if(img.complete)fit();host._fit=fit;
    st.texts.forEach((t,i)=>{
      if(t.page!==st.cur+1)return;
      const b=document.createElement('div');b.dataset.i=i;b.className='edbox'+(st.sel===i?' on':'');
      b.style.left=(t.x/cv.width*100)+'%';b.style.top=(t.y/cv.height*100)+'%';
      b.style.color=t.color||'#111';b.dir='rtl';b.textContent=t.text||t_('نص','Text');
      let drag=null;
      b.addEventListener('pointerdown',e=>{st.sel=i;drag={dx:e.clientX-b.getBoundingClientRect().left,dy:e.clientY-b.getBoundingClientRect().top};b.setPointerCapture(e.pointerId);e.preventDefault()});
      b.addEventListener('pointermove',e=>{
        if(!drag)return;const r=pg.getBoundingClientRect();
        t.x=Math.max(0,Math.min(cv.width,(e.clientX-r.left-drag.dx)/r.width*cv.width));
        t.y=Math.max(0,Math.min(cv.height,(e.clientY-r.top-drag.dy)/r.height*cv.height));
        b.style.left=(t.x/cv.width*100)+'%';b.style.top=(t.y/cv.height*100)+'%';
      });
      b.addEventListener('pointerup',()=>{drag=null;panel()});
      pg.appendChild(b);
    });
    const panel=()=>{
      const p=$('#edpanel');const t=st.texts[st.sel];
      if(!t){p.innerHTML=`<p class="crumb">${t_('اضغط «أضف نص» واكتب اللي عايزه، بعدين اسحب النص لمكانه.','Tap "Add text", type, then drag it into place.')}</p>`;return}
      p.innerHTML=`<div class="edpanel">
        <label>${t_('النص','Text')}<textarea id="edText" rows="2" dir="rtl">${esc(t.text)}</textarea></label>
        <div class="edrow">
          <label>${t_('الحجم','Size')}<input id="edSize" type="number" min="6" max="120" value="${t.size}"></label>
          <label>${t_('اللون','Colour')}<input id="edColor" type="color" value="${t.color||'#111111'}"></label>
          <button class="btn sec sm" id="edDel">${t_('حذف','Delete')}</button>
        </div></div>`;
      /* typing must not repaint the page: rebuilding the DOM would drop the caret after one character */
      const live=()=>pg.querySelector('.edbox[data-i="'+st.sel+'"]');
      $('#edText').addEventListener('input',e=>{t.text=e.target.value;const b=live();if(b)b.textContent=t.text||t_('نص','Text')});
      $('#edSize').addEventListener('input',e=>{t.size=Math.max(6,Math.min(120,+e.target.value||16));if(host._fit)host._fit()});
      $('#edColor').addEventListener('input',e=>{t.color=e.target.value;const b=live();if(b)b.style.color=t.color});
      $('#edDel').addEventListener('click',()=>{st.texts.splice(st.sel,1);st.sel=-1;paint()});
    };
    $('#edPrev').onclick=()=>{st.cur--;st.sel=-1;paint()};
    $('#edNext').onclick=()=>{st.cur++;st.sel=-1;paint()};
    $('#edAdd').onclick=()=>{
      st.texts.push({page:st.cur+1,x:cv.width*.5,y:cv.height*.25,size:Math.round(cv.height/40),color:'#111111',text:t_('اكتب هنا','Type here')});
      st.sel=st.texts.length-1;paint();
      setTimeout(()=>{const ta=$('#edText');if(ta){ta.focus();ta.select()}},80);
    };
    fit();panel();
  };
  paint();
}
function t_(a,b){return t(a,b)}
function makeSigPad(){
  const cv=document.createElement('canvas');cv.className='sigpad';cv.width=1040;cv.height=360;const x=cv.getContext('2d');x.lineWidth=7;x.lineCap='round';x.lineJoin='round';x.strokeStyle='#111';
  const st={cv,dirty:false,clear(){x.clearRect(0,0,cv.width,cv.height);st.dirty=false},trim(){
    const d=x.getImageData(0,0,cv.width,cv.height).data;let a=cv.width,b=cv.height,c=0,e=0;for(let yy=0;yy<cv.height;yy++)for(let xx=0;xx<cv.width;xx++)if(d[(yy*cv.width+xx)*4+3]>10){if(xx<a)a=xx;if(xx>c)c=xx;if(yy<b)b=yy;if(yy>e)e=yy}
    const o=document.createElement('canvas');const w=c-a+12,h=e-b+12;o.width=w;o.height=h;o.getContext('2d').drawImage(cv,a-6,b-6,w,h,0,0,w,h);return o}};
  let down=false;const pos=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
  cv.addEventListener('pointerdown',e=>{down=true;cv.setPointerCapture(e.pointerId);const [px,py]=pos(e);x.beginPath();x.moveTo(px,py);x.lineTo(px+.1,py+.1);x.stroke();st.dirty=true;e.preventDefault()});
  cv.addEventListener('pointermove',e=>{if(!down)return;const [px,py]=pos(e);x.lineTo(px,py);x.stroke();e.preventDefault()});
  ['pointerup','pointercancel'].forEach(ev=>cv.addEventListener(ev,()=>{down=false}));
  return st;
}

/* ---------- language data ---------- */
function localizeData(){
  if(lang==='ar'||lang==='en')return;
  for(const x of T){
    if(x.n)x.n[1]=t(x.n[0],x.n[1]);
    if(x.d)x.d[1]=t(x.d[0],x.d[1]);
    if(x.short)x.short[1]=t(x.short[0],x.short[1]);
    if(x.note)x.note[1]=t(x.note[0],x.note[1]);
    if(x.steps)x.steps.forEach(st=>{st[1]=t(st[0],st[1])});
    if(x.opts)x.opts.forEach(o=>{if(o.hint)o.hint[1]=t(o.hint[0],o.hint[1]);if(o.ch)o.ch.forEach(c=>{c[1]=t(c[0],c[1])})});
  }
  for(const k in C)C[k][1]=t(C[k][0],C[k][1]);
}
/* ---------- boot ---------- */
localizeData();
S.tool=routeId();
if(!S.tool){const h=location.hash.replace('#/','').replace('#','');if(byId[h])S.tool=h}
render();

/* ---- name glyphs the font's own tables never mapped: match the glyph outline against the
   original font's cmap + substitution tables (bundled signatures) ---- */
const FONTSIG={"naskh":{"1,48,432,543,34,0,0":"ا","-1,475,758,-9,0,1,0":"أ","-1,432,789,34,-246,1,0":"إ","-1,279,897,-9,0,1,253":"ٲ","-1,524,769,-58,0,1,0":"ٲ","-1,216,909,54,-238,1,253":"ٳ","-1,432,777,34,-234,1,0":"ٳ","-1,507,670,-41,0,1,0":"آ","-1,497,713,-31,0,1,0":"ٱ","-1,235,716,76,0,1,293":"اٴ","-1,432,738,34,0,1,0":"اٴ","1,42,765,280,70,0,817":"ٮ","1,33,317,228,-8,0,292":"ٮ","1,26,233,374,-8,0,275":"ٮ","-1,765,547,70,-90,1,817":"ټ","-1,385,527,-8,-80,1,360":"ټ","-1,278,638,-8,-71,1,275":"ټ","-1,765,505,70,0,1,817":"ٽ","-1,385,495,-8,0,1,360":"ٽ","-1,325,615,-8,0,1,343":"ٽ","-1,615,839,68,-286,1,666":"ڿ","-1,691,780,-8,-222,1,666":"ڿ","-1,610,780,-8,-222,1,636":"ڿ","-1,615,862,68,-286,1,666":"ځ","-1,691,581,-8,0,1,666":"ځ","-1,610,581,-8,0,1,636":"ځ","-1,615,920,68,-286,1,666":"ڂ","-1,691,639,-8,0,1,666":"ڂ","-1,610,639,-8,0,1,636":"ڂ","-1,615,883,68,-286,1,666":"څ","-1,691,602,-8,0,1,666":"څ","-1,610,602,-8,0,1,636":"څ","-1,457,488,34,-90,1,474":"ډ","-1,457,595,34,-197,1,474":"ڊ","-1,457,852,34,-197,1,474":"ڋ","-1,457,634,34,0,1,474":"ڏ","-1,457,636,34,0,1,474":"ڐ","-1,457,614,34,0,1,474":"ۮ","-1,441,778,-20,-204,1,390":"ڒ","-1,441,611,-20,-270,1,390":"ړ","-1,441,729,-20,-388,1,404":"ڔ","-1,441,772,-20,-431,1,390":"ڕ","-1,441,926,-20,-388,1,404":"ږ","-1,441,729,-20,-204,1,404":"ڗ","-1,441,779,-20,-204,1,404":"ڙ","-1,441,757,-20,-204,1,390":"ۯ","-1,965,730,68,-262,1,1017":"ښ","-1,688,675,-8,-207,1,663":"ښ","-1,615,675,-8,-207,1,658":"ښ","-1,965,522,68,-262,1,1017":"ڛ","-1,688,505,-8,-245,1,663":"ڛ","-1,615,585,-8,-245,1,658":"ڛ","-1,688,719,-8,-207,1,663":"ۺ","-1,615,719,-8,-207,1,658":"ۺ","-1,688,757,-8,-245,1,663":"ڜ","-1,615,757,-8,-245,1,658":"ڜ","-1,1048,619,68,-262,1,1099":"ڝ","-1,803,554,-8,-197,1,778":"ڝ","-1,726,554,-8,-197,1,786":"ڝ","-1,1048,894,68,-262,1,1099":"ڞ","-1,803,632,-8,0,1,778":"ڞ","-1,726,632,-8,0,1,786":"ڞ","-1,1048,850,68,-262,1,1099":"ۻ","-1,803,795,-8,-207,1,778":"ۻ","-1,726,795,-8,-207,1,786":"ۻ","-1,750,671,42,0,1,775":"ڟ","-1,654,671,-8,0,1,629":"ڟ","-1,617,671,-8,0,1,660":"ڟ","-1,474,909,68,-286,1,477":"ڠ","-1,439,623,-8,0,1,414":"ڠ","-1,487,623,-8,0,1,505":"ڠ","-1,474,865,68,-286,1,477":"ۼ","-1,439,786,-8,-207,1,414":"ۼ","-1,487,786,-8,-207,1,505":"ۼ","2,61,766,391,68,0,817":"ڡ","-1,766,598,68,-207,1,817":"ڢ","-1,412,581,-8,-207,1,387":"ڢ","-1,377,671,-8,-207,1,420":"ڢ","-1,766,787,68,-207,1,817":"ڣ","-1,412,778,-8,-207,1,387":"ڣ","-1,377,868,-8,-207,1,420":"ڣ","-1,766,636,68,-245,1,817":"ڥ","-1,412,619,-8,-245,1,387":"ڥ","-1,377,709,-8,-245,1,420":"ڥ","2,50,412,374,-8,0,387":"ڡ","2,44,377,464,-8,0,420":"ڡ","2,60,591,610,68,-262,642":"ٯ","-1,591,809,68,-262,1,642":"ڧ","-1,591,853,68,-262,1,642":"ڨ","-1,716,677,67,0,1,776":"ػ","-1,487,677,-11,0,1,459":"ػ","-1,405,677,-8,0,1,415":"ػ","-1,716,899,67,-245,1,776":"ؼ","-1,484,899,-8,-245,1,459":"ؼ","-1,405,899,-8,-245,1,415":"ؼ","-1,716,753,67,0,1,776":"ڰ","-1,519,753,-43,0,1,459":"ڰ","-1,420,752,-23,0,1,415":"ڰ","-1,716,826,67,0,1,776":"ڴ","-1,519,826,-43,0,1,459":"ڴ","-1,422,826,-25,0,1,415":"ڴ","1,68,1073,519,9,0,1065":"ڪ","1,68,964,519,-8,0,938":"ڪ","1,60,844,519,-8,0,887":"ڪ","-1,716,654,67,0,1,776":"ګ","-1,484,654,-8,0,1,459":"ګ","-1,405,654,-8,0,1,415":"ګ","-1,685,671,68,0,1,736":"ڬ","-1,484,661,-8,0,1,459":"ڬ","-1,405,661,-8,0,1,415":"ڬ","-1,685,916,68,-245,1,736":"ڮ","-1,716,950,67,-197,1,776":"ڲ","-1,519,948,-43,-195,1,459":"ڲ","-1,422,947,-25,-195,1,415":"ڲ","1,56,574,671,53,0,610":"ل","1,31,285,622,164,66,518":"ل","-1,540,1155,68,-262,1,591":"ڵ","-1,272,893,-10,0,1,245":"ڵ","-1,178,893,-20,0,1,212":"ڵ","-1,285,844,164,66,1,518":"ڵ","-1,540,1124,68,-262,1,591":"ڶ","-1,270,862,-8,0,1,245":"ڶ","-1,574,865,53,0,1,610":"ڶ","-1,172,862,-10,0,1,212":"ڶ","-1,285,819,164,66,1,518":"ڶ","-1,540,1168,68,-262,1,591":"ڷ","-1,300,906,-38,0,1,245":"ڷ","-1,574,911,53,0,1,610":"ڷ","-1,256,906,-28,0,1,212":"ڷ","-1,338,845,164,66,1,518":"ڷ","-1,540,1158,68,-487,1,591":"ڸ","-1,271,916,-8,-245,1,245":"ڸ","-1,574,916,53,-245,1,610":"ڸ","4,56,291,916,-8,-245,352":"ڸ","-1,351,933,164,-245,1,518":"ڸ","-1,535,822,68,-449,1,585":"ڹ","-1,317,667,-8,-207,1,292":"ڹ","-1,233,787,-8,-207,1,275":"ڹ","-1,535,727,68,-354,1,585":"ڼ","-1,317,540,-8,-80,1,292":"ڼ","-1,233,651,-8,-71,1,275":"ڼ","-1,535,679,68,-262,1,585":"ڽ","-1,374,453,68,0,1,425":"ۂ","-1,420,622,-8,-219,1,395":"ۂ","-1,233,815,-8,-212,1,275":"ۂ","-1,634,673,17,0,1,634":"ۿ","-1,538,673,-8,0,1,513":"ۿ","-1,465,691,-8,-18,1,508":"ۿ","-1,374,417,68,0,1,425":"ۃ","-1,451,551,34,-203,1,468":"ۄ","-1,451,729,34,-203,1,468":"ۊ","-1,451,742,34,-203,1,468":"ۏ","-1,636,607,68,-261,1,687":"ێ","-1,385,693,-8,-197,1,360":"ێ","-1,316,813,-8,-197,1,343":"ێ","-1,636,593,68,-261,1,687":"ؽ","-1,385,670,-8,-195,1,360":"ؽ","-1,316,792,-8,-197,1,343":"ؽ","-1,641,523,63,-261,1,687":"ؾ","-1,385,644,-8,-197,1,360":"ؾ","-1,289,764,-8,-197,1,275":"ؾ","-1,643,572,61,-261,1,687":"ؿ","-1,385,701,-8,-197,1,360":"ؿ","-1,289,821,-8,-197,1,275":"ؿ","1,60,772,354,67,-261,822":"ۍ","-1,636,495,68,-402,1,687":"ؠ","-1,317,358,-8,-130,1,292":"ؠ","-1,233,495,-8,-121,1,275":"ؠ","-1,636,575,68,-482,1,687":"ۑ","-1,451,745,34,-203,1,468":"وٴ","-1,451,768,34,-203,1,468":"ۇٴ","-1,636,610,68,-261,1,687":"يٴ","-1,356,495,-8,0,1,332":"يٴ","-1,351,617,-8,0,1,352":"يٴ","-1,593,746,34,0,1,610":"لاٴ","-1,698,680,-71,0,1,610":"لݳ","-1,698,681,-71,0,1,610":"لݴ","-1,467,911,35,0,1,518":"لا﮶","-1,480,933,35,-245,1,518":"لا﮷","-1,593,916,34,-245,1,610":"لا﮷","-1,497,713,-31,0,1,518":"لٱ","-1,633,702,-6,0,1,610":"لٱ","2,74,800,671,68,0,952":"لله","-1,431,885,35,0,1,518":"لا﮲","-1,593,991,34,-245,1,610":"ڸاٴ","-1,698,925,-71,-245,1,610":"ڸݳ","-1,698,926,-71,-245,1,610":"ڸݴ","-1,431,922,35,-234,1,518":"لٳ","-1,593,912,34,-241,1,610":"لٳ","-1,431,738,35,0,1,518":"لاٴ","-1,431,910,35,0,1,518":"ڵا","-1,574,893,53,0,1,610":"ڵ","-1,152,297,3,390,1,222":"٬","1,4,197,327,2,-93,201":"٫","-1,162,174,154,140,1,449":"٠","-1,163,568,132,0,1,449":"١","-1,375,568,38,0,1,449":"٣","-1,288,455,86,60,1,449":"٥","-1,418,566,17,0,1,449":"٧","-1,419,566,18,0,1,449":"٨","-1,362,576,53,0,1,449":"۴","-1,360,578,47,7,1,449":"۵","-1,354,567,60,0,1,449":"۶","1,13,103,111,27,208,201":"٠","1,19,87,290,38,146,202":"١","1,35,161,292,37,146,265":"٢","1,57,195,291,37,146,306":"٣","1,46,164,306,32,145,269":"٤","2,31,147,233,24,177,245":"٥","1,24,186,297,10,145,285":"٦","1,31,213,291,5,146,279":"٧","1,33,215,290,4,146,279":"٨","2,32,169,300,22,146,277":"٩","1,55,190,296,37,146,298":"۴","2,41,185,296,24,150,291":"۵","1,38,184,291,30,146,284":"۶","1,50,356,591,82,-2,465":"۴","1,35,342,558,27,0,420":"۷","1,31,340,568,67,0,449":"٢","1,44,345,598,83,-2,449":"٤","1,27,386,580,27,-1,449":"٦","2,33,337,586,67,-1,449":"٩","-1,1074,256,34,-28,1,1138":"؀","-1,1580,273,32,-230,1,112":"؁","-1,1152,244,51,-30,1,1233":"؂","-1,1026,281,24,-194,1,50":"؃","-1,1118,1327,71,-271,1,189":"۝","-1,1834,576,54,-126,1,1918":"؄","3,53,128,280,-14,498,0":"ْٔ","3,50,144,295,-30,498,0":"ًٔ","3,61,188,255,-42,457,0":"ًّ","3,77,166,300,-52,498,0":"ٌٔ","3,92,230,280,-85,457,0":"ٌّ","3,48,132,275,23,-245,0":"ٍٕ","3,59,190,266,-14,316,0":"ٍّ","2,41,136,250,-22,498,0":"َٔ","2,46,184,219,-38,452,0":"َّ","3,60,140,300,-26,498,0":"ُٔ","3,75,185,280,-39,457,0":"ُّ","2,38,128,229,23,-199,0":"ِٕ","2,47,182,235,-8,363,0":"ِّ","2,50,165,324,-17,458,0":"ّٰ","-1,524,769,-58,0,1,518":"لٲ","-1,656,760,-29,0,1,610":"لٲ","-1,464,688,35,0,1,518":"ݪا","-1,593,671,34,0,1,610":"ݪا","-1,356,591,48,-2,1,449":"۴","1,37,375,583,47,0,449":"۷","1,41,229,379,52,-4,298":"۴","1,36,220,358,18,-3,269":"۷","1,24,299,434,34,100,0":"ا","-1,369,558,-36,100,1,0":"آ","-1,366,657,-33,100,1,0":"ٲ","-1,299,775,34,-241,1,0":"ٳ","-1,339,602,-6,100,1,0":"ٱ","-1,317,646,16,100,1,0":"أ","-1,299,780,34,-246,1,0":"إ","-1,299,646,34,100,1,0":"اٴ"},"naskhb":{"1,51,462,569,34,0,0":"ا","-1,503,758,-7,0,1,0":"أ","-1,462,812,34,-243,1,0":"إ","-1,288,896,17,9,1,288":"ٲ","-1,557,777,-61,0,1,0":"ٲ","-1,253,918,52,-238,1,288":"ٳ","-1,462,808,34,-239,1,0":"ٳ","-1,537,691,-41,0,1,0":"آ","-1,553,759,-57,0,1,0":"ٱ","-1,300,729,76,9,1,318":"اٴ","-1,462,728,34,0,1,0":"اٴ","1,42,765,323,70,0,817":"ٮ","1,33,317,261,-8,9,292":"ٮ","1,28,245,408,-8,9,275":"ٮ","-1,765,586,70,-98,1,817":"ټ","-1,385,572,-8,-88,1,360":"ټ","-1,277,682,-8,-78,1,275":"ټ","-1,765,543,70,0,1,817":"ٽ","-1,385,530,-8,9,1,360":"ٽ","-1,343,650,-8,9,1,343":"ٽ","-1,673,870,68,-291,1,724":"ڿ","-1,682,804,-8,-203,1,657":"ڿ","-1,623,804,-8,-203,1,649":"ڿ","-1,673,913,68,-291,1,724":"ځ","-1,682,635,-8,9,1,657":"ځ","-1,623,635,-8,9,1,649":"ځ","-1,673,940,68,-291,1,724":"ڂ","-1,682,662,-8,9,1,657":"ڂ","-1,623,662,-8,9,1,655":"ڂ","-1,673,908,68,-291,1,724":"څ","-1,682,630,-8,9,1,657":"څ","-1,623,630,-8,9,1,649":"څ","-1,468,548,34,-98,1,485":"ډ","-1,468,653,34,-203,1,485":"ڊ","-1,468,910,34,-203,1,485":"ڋ","-1,468,692,34,0,1,485":"ڏ","-1,468,698,34,0,1,485":"ڐ","-1,468,667,34,0,1,485":"ۮ","-1,446,810,-34,-195,1,395":"ڒ","-1,446,645,-34,-262,1,395":"ړ","-1,446,776,-34,-393,1,395":"ڔ","-1,446,774,-34,-391,1,395":"ڕ","-1,446,988,-34,-393,1,395":"ږ","-1,446,765,-34,-195,1,395":"ڗ","-1,446,826,-34,-195,1,395":"ڙ","-1,446,795,-34,-195,1,395":"ۯ","-1,988,795,68,-252,1,1039":"ښ","-1,722,766,-8,-223,1,697":"ښ","-1,657,766,-8,-223,1,700":"ښ","-1,988,557,68,-253,1,1039":"ڛ","-1,722,557,-8,-253,1,697":"ڛ","-1,657,636,-8,-253,1,700":"ڛ","-1,988,833,68,-252,1,1039":"ۺ","-1,722,804,-8,-223,1,697":"ۺ","-1,657,804,-8,-223,1,700":"ۺ","-1,988,834,68,-253,1,1039":"ڜ","-1,722,834,-8,-253,1,697":"ڜ","-1,657,834,-8,-253,1,700":"ڜ","-1,1136,652,68,-252,1,1187":"ڝ","-1,871,608,-8,-208,1,846":"ڝ","-1,752,608,-8,-208,1,795":"ڝ","-1,1136,911,68,-252,1,1187":"ڞ","-1,871,659,-8,0,1,846":"ڞ","-1,752,659,-8,0,1,795":"ڞ","-1,1136,873,68,-252,1,1187":"ۻ","-1,871,844,-8,-223,1,846":"ۻ","-1,752,844,-8,-223,1,795":"ۻ","-1,824,680,34,0,1,841":"ڟ","-1,731,671,-8,9,1,706":"ڟ","-1,650,671,-8,9,1,693":"ڟ","-1,505,970,69,-301,1,477":"ڠ","-1,473,660,-8,9,1,448":"ڠ","-1,499,660,-8,9,1,517":"ڠ","-1,505,932,69,-301,1,477":"ۼ","-1,473,854,-8,-223,1,448":"ۼ","-1,499,854,-8,-223,1,517":"ۼ","2,61,780,400,63,0,832":"ڡ","-1,780,623,63,-223,1,832":"ڢ","-1,437,623,-8,-223,1,412":"ڢ","-1,384,666,-8,-213,1,427":"ڢ","-1,780,857,63,-223,1,832":"ڣ","-1,437,857,-8,-223,1,412":"ڣ","-1,384,885,-8,-213,1,427":"ڣ","-1,780,653,63,-253,1,832":"ڥ","-1,437,653,-8,-253,1,412":"ڥ","-1,384,696,-8,-243,1,427":"ڥ","2,50,437,391,-8,9,412":"ڡ","2,46,384,444,-8,9,427":"ڡ","2,55,581,639,68,-252,632":"ٯ","-1,581,875,68,-252,1,632":"ڧ","-1,581,913,68,-252,1,632":"ڨ","-1,717,705,67,0,1,768":"ػ","-1,493,696,-8,9,1,467":"ػ","-1,433,696,-8,9,1,443":"ػ","-1,717,933,67,-253,1,768":"ؼ","-1,493,933,-8,-253,1,467":"ؼ","-1,433,933,-8,-253,1,443":"ؼ","-1,717,774,67,0,1,768":"ڰ","-1,493,771,-8,9,1,467":"ڰ","-1,433,759,-8,9,1,443":"ڰ","-1,717,852,67,0,1,768":"ڴ","-1,493,843,-8,9,1,467":"ڴ","-1,433,843,-8,9,1,443":"ڴ","1,69,1073,579,9,9,1065":"ڪ","1,68,964,579,-8,9,938":"ڪ","1,58,854,579,-8,9,887":"ڪ","-1,717,680,67,0,1,768":"ګ","-1,493,671,-8,9,1,467":"ګ","-1,433,671,-8,9,1,443":"ګ","-1,694,697,68,0,1,745":"ڬ","-1,493,687,-8,9,1,467":"ڬ","-1,433,687,-8,9,1,443":"ڬ","-1,694,950,68,-253,1,745":"ڮ","-1,717,971,67,-208,1,768":"ڲ","-1,493,965,-8,-196,1,467":"ڲ","-1,433,965,-8,-196,1,443":"ڲ","1,57,589,677,59,3,631":"ل","1,29,305,618,177,79,546":"ل","-1,567,1154,67,-252,1,617":"ڵ","-1,272,893,-10,9,1,245":"ڵ","-1,181,893,-23,9,1,217":"ڵ","-1,305,831,177,79,1,546":"ڵ","-1,567,1127,67,-252,1,617":"ڶ","-1,270,866,-8,9,1,245":"ڶ","-1,589,884,59,3,1,631":"ڶ","-1,182,866,-8,9,1,217":"ڶ","-1,305,818,177,79,1,546":"ڶ","-1,567,1165,67,-252,1,617":"ڷ","-1,307,904,-45,9,1,245":"ڷ","-1,589,924,59,3,1,631":"ڷ","-1,268,904,-30,9,1,217":"ڷ","-1,340,858,177,79,1,562":"ڷ","-1,567,1151,67,-471,1,617":"ڸ","-1,270,933,-8,-253,1,245":"ڸ","-1,589,933,59,-253,1,631":"ڸ","4,56,283,933,-8,-253,327":"ڸ","-1,335,950,177,-253,1,546":"ڸ","-1,548,840,68,-441,1,599":"ڹ","-1,317,732,-8,-223,1,292":"ڹ","-1,245,852,-8,-223,1,275":"ڹ","-1,548,751,68,-352,1,599":"ڼ","-1,317,597,-8,-88,1,292":"ڼ","-1,245,707,-8,-78,1,288":"ڼ","-1,548,689,68,-252,1,599":"ڽ","-1,380,515,68,9,1,431":"ۂ","-1,437,716,-8,-218,1,412":"ۂ","-1,245,903,-8,-231,1,275":"ۂ","-1,694,707,34,9,1,710":"ۿ","-1,582,707,-8,9,1,557":"ۿ","-1,473,725,-8,-9,1,516":"ۿ","-1,380,450,89,9,1,451":"ۃ","-1,454,582,51,-195,1,488":"ۄ","-1,454,802,64,-195,1,500":"ۊ","-1,454,800,51,-195,1,488":"ۏ","-1,639,607,68,-252,1,690":"ێ","-1,385,737,-8,-208,1,360":"ێ","-1,313,857,-11,-208,1,351":"ێ","-1,639,620,68,-252,1,690":"ؽ","-1,385,722,-8,-208,1,360":"ؽ","-1,319,842,-8,-208,1,343":"ؽ","-1,641,537,66,-252,1,690":"ؾ","-1,385,692,-8,-208,1,360":"ؾ","-1,277,812,-8,-208,1,275":"ؾ","-1,639,600,68,-252,1,690":"ؿ","-1,385,755,-8,-208,1,360":"ؿ","-1,283,875,-8,-208,1,275":"ؿ","1,61,782,416,68,-272,833":"ۍ","-1,639,544,68,-400,1,690":"ؠ","-1,317,408,-8,-138,1,292":"ؠ","-1,245,545,-8,-128,1,288":"ؠ","-1,639,615,68,-471,1,690":"ۑ","-1,454,799,51,-195,1,488":"وٴ","-1,454,804,51,-195,1,488":"ۇٴ","-1,639,638,68,-252,1,690":"يٴ","-1,394,577,-8,9,1,377":"يٴ","-1,399,705,-8,9,1,391":"يٴ","-1,614,733,34,3,1,631":"لاٴ","-1,731,763,-83,3,1,631":"لݳ","-1,732,762,-84,3,1,631":"لݴ","-1,483,937,34,0,1,546":"لا﮶","-1,478,950,34,-253,1,546":"لا﮷","-1,614,933,34,-253,1,631":"لا﮷","-1,553,759,-57,0,1,546":"لٱ","-1,665,733,-17,3,1,631":"لٱ","2,78,801,671,68,9,967":"لله","-1,731,890,-83,3,1,631":"ڵݳ","-1,732,890,-84,3,1,631":"ڵݴ","-1,462,897,34,0,1,546":"لا﮲","-1,731,884,-83,3,1,631":"ڶݳ","-1,732,884,-84,3,1,631":"ڶݴ","-1,731,924,-83,3,1,631":"ڷݳ","-1,732,924,-84,3,1,631":"ڷݴ","-1,614,989,34,-253,1,631":"ڸاٴ","-1,731,1019,-83,-253,1,631":"ڸݳ","-1,732,1018,-84,-253,1,631":"ڸݴ","-1,462,936,34,-239,1,546":"لٳ","-1,614,926,34,-246,1,631":"لٳ","-1,462,728,34,0,1,546":"لاٴ","-1,462,910,34,0,1,546":"ڵا","-1,589,890,59,3,1,631":"ڵ","-1,169,303,2,384,1,293":"٬","1,4,197,327,2,-84,201":"٫","-1,206,223,76,118,1,358":"٠","-1,190,598,77,0,1,343":"١","-1,404,598,43,0,1,488":"٣","-1,308,506,83,42,1,463":"٥","-1,468,595,19,1,1,488":"٧","-1,468,595,13,1,1,488":"٨","-1,400,615,53,-1,1,293":"۴","-1,386,633,57,-1,1,488":"۵","-1,377,584,60,10,1,488":"۶","1,15,131,144,26,194,209":"٠","1,17,105,308,38,147,198":"١","1,35,183,308,35,147,270":"٢","1,55,218,308,29,147,302":"٣","1,42,179,330,34,146,267":"٤","2,29,158,260,24,170,236":"٥","1,24,206,310,9,147,280":"٦","1,31,242,306,4,148,293":"٧","1,34,241,306,4,148,292":"٨","2,32,182,315,22,147,267":"٩","1,55,208,316,38,147,300":"۴","2,44,198,327,24,146,284":"۵","1,37,194,299,30,154,277":"۶","1,48,376,613,46,7,423":"۴","1,36,367,581,0,10,381":"۷","1,35,385,598,46,0,488":"٢","1,45,384,640,68,-1,488":"٤","1,25,425,604,26,0,488":"٦","2,35,358,612,82,-1,488":"٩","-1,1248,341,18,-45,1,1286":"؀","-1,1602,304,23,-227,1,125":"؁","-1,1285,300,39,-43,1,1344":"؂","-1,1254,326,10,-198,1,64":"؃","-1,1118,1327,71,-262,1,189":"۝","-1,2042,621,49,-137,1,2121":"؄","3,54,128,280,-14,507,0":"ْٔ","3,51,144,295,-30,507,0":"ًٔ","3,58,188,256,-42,465,0":"ًّ","3,78,166,300,-52,507,0":"ٌٔ","3,92,230,281,-85,465,0":"ٌّ","3,48,130,252,23,-213,0":"ٍٕ","3,61,190,266,-14,325,0":"ٍّ","2,41,136,249,-22,507,0":"َٔ","2,48,184,218,-38,461,0":"َّ","3,61,140,300,-26,507,0":"ُٔ","3,73,185,281,-39,465,0":"ُّ","2,38,128,229,23,-190,0":"ِٕ","2,48,182,235,-8,372,0":"ِّ","2,49,165,324,-17,467,0":"ّٰ","-1,557,777,-61,0,1,546":"لٲ","-1,680,804,-32,3,1,631":"لٲ","-1,465,697,34,0,1,540":"ݪا","-1,614,677,34,3,1,631":"ݪا","-1,376,613,70,7,1,488":"۴","1,36,385,620,49,1,488":"۷","1,42,242,393,29,5,293":"۴","1,33,235,372,0,7,293":"۷","1,23,320,454,34,102,0":"ا","-1,390,547,-36,102,1,0":"آ","-1,390,663,-36,102,1,0":"ٲ","-1,320,802,34,-246,1,0":"ٳ","-1,371,634,-17,102,1,0":"ٱ","-1,336,634,16,102,1,0":"أ","-1,320,799,34,-243,1,0":"إ","-1,320,634,32,102,1,0":"اٴ"},"sans":{"2,35,506,521,30,-5,486":"ە","-1,571,1117,10,-394,1,531":"ڠ","-1,473,756,0,-5,1,503":"ڠ","-1,571,728,0,-5,1,521":"ڠ","-1,675,521,30,-5,1,755":"ىه","-1,771,796,10,-393,1,831":"ىم","-1,919,729,30,-232,1,999":"ىن","-1,640,635,-25,-232,1,665":"ىر","-1,640,785,-25,-232,1,665":"ىز","2,59,356,945,-17,-5,289":"ٲ","-1,400,1010,-59,-296,1,291":"ٳ","-1,925,728,30,-232,1,1005":"بئ","1,8,592,690,10,0,622":"؆؇","-1,1372,808,30,-232,1,1352":"ۻ","-1,858,775,0,-204,1,903":"ۻ","-1,999,775,0,-204,1,949":"ۻ","-1,1314,589,30,-18,1,1389":"ضه","-1,1410,964,10,-393,1,1465":"ضم","-1,1564,803,30,-232,1,1639":"ضئ","-1,1279,803,-25,-232,1,1299":"ضز","-1,547,660,35,-191,1,532":"ڊ","-1,547,1038,35,-191,1,532":"ڋ","-1,547,790,35,-6,1,532":"ڐ","2,55,547,604,35,-135,532":"ډ","-1,547,775,35,-6,1,532":"ڏ","-1,547,791,35,-6,1,532":"ۮ","1,39,1113,360,30,-21,1093":"ٮ","1,16,219,408,0,-5,269":"ٮ","1,26,393,288,0,-5,343":"ٮ","2,62,1118,436,30,-21,1098":"ڡ","2,45,402,506,0,-5,447":"ڡ","2,49,545,420,0,-5,495":"ڡ","2,59,828,603,30,-272,808":"ٯ","-1,402,506,0,-5,1,447":"ٯ","-1,545,420,0,-5,1,495":"ٯ","-1,1118,626,30,-211,1,1098":"ڢ","-1,402,692,0,-191,1,447":"ڢ","-1,545,606,0,-191,1,495":"ڢ","-1,1118,828,30,-211,1,1098":"ڣ","-1,402,894,0,-191,1,447":"ڣ","-1,545,808,0,-191,1,495":"ڣ","5,98,1118,737,30,-322,1098":"ڥ","5,81,402,803,0,-302,447":"ڥ","5,85,545,717,0,-302,495":"ڥ","1,37,430,683,50,0,510":"۴","3,91,995,842,30,-21,975":"ڰ","3,65,465,826,-38,-5,412":"ڰ","3,80,596,826,-38,-5,508":"ڰ","5,103,995,994,30,-21,975":"ڴ","5,78,460,976,-38,-5,412":"ڴ","5,91,596,976,-38,-5,508":"ڴ","-1,995,1031,30,-210,1,975":"ڲ","-1,460,1010,-38,-189,1,412":"ڲ","-1,596,1010,-38,-189,1,508":"ڲ","-1,1128,1242,30,-421,1,1148":"گي","-1,571,1007,10,-394,1,531":"ۼ","-1,473,832,0,-191,1,503":"ۼ","-1,571,804,0,-191,1,521":"ۼ","-1,689,1156,10,-394,1,649":"ځ","-1,549,703,0,-5,1,589":"ځ","-1,687,703,0,-5,1,637":"ځ","-1,689,1122,10,-394,1,649":"څ","-1,549,669,0,-5,1,589":"څ","-1,687,669,0,-5,1,637":"څ","-1,689,1141,10,-394,1,649":"ڂ","-1,549,688,0,-5,1,589":"ڂ","-1,687,688,0,-5,1,637":"ڂ","-1,224,528,27,578,1,0":"ًٔ","-1,244,526,-22,578,1,0":"ُٔ","-1,311,536,-70,578,1,0":"ٌٔ","-1,226,422,-4,578,1,0":"َٔ","-1,195,508,27,578,1,0":"ْٔ","-1,224,373,25,-440,1,0":"ِٕ","-1,224,478,25,-545,1,0":"ٍٕ","-1,649,949,15,-217,1,614":"هٰ","-1,649,961,15,-217,1,614":"ۿ","-1,529,793,0,-8,1,574":"ۿ","-1,557,961,0,-217,1,507":"ۿ","-1,509,681,20,-5,1,479":"ۂ","-1,219,988,0,-188,1,269":"ۂ","-1,488,798,0,-269,1,438":"ۂ","2,47,389,819,72,-5,411":"اٴ","-1,482,853,40,-230,1,472":"وٴ","-1,756,673,30,-232,1,736":"يٴ","-1,350,819,0,-5,1,350":"يٴ","-1,393,650,0,-5,1,343":"يٴ","-1,942,751,30,-21,1,922":"ڬ","-1,422,817,0,-5,1,412":"ڬ","-1,558,817,0,-5,1,508":"ڬ","2,83,995,728,30,-21,975":"ګ","2,57,423,712,0,-5,412":"ګ","2,71,558,712,0,-5,508":"ګ","-1,942,1035,30,-321,1,922":"ڮ","-1,1128,939,30,-232,1,1148":"كئ","1,58,1086,586,55,-15,1091":"ڪ","1,38,713,576,0,-5,763":"ڪ","1,53,888,576,0,-5,838":"ڪ","-1,995,1028,30,-321,1,975":"ؼ","3,83,995,843,30,-21,975":"ػ","3,58,422,827,0,-5,412":"ػ","3,71,558,827,0,-5,508":"ػ","-1,1128,1128,30,-421,1,1148":"کي","-1,1255,786,30,-232,1,1325":"خئ","-1,750,946,30,-232,1,730":"ڶ","-1,202,921,0,-5,1,260":"ڶ","-1,350,921,0,-5,1,300":"ڶ","-1,609,896,40,-5,1,599":"ڶا","-1,477,896,40,0,1,582":"ڶا","-1,750,1001,30,-232,1,730":"ڷ","-1,250,1031,0,-5,1,260":"ڷ","-1,350,1031,0,-5,1,300":"ڷ","-1,609,1006,40,-5,1,599":"ڷا","-1,501,1001,40,0,1,582":"ڷا","-1,750,1246,30,-532,1,730":"ڸ","-1,247,1014,0,-300,1,260":"ڸ","-1,350,1014,0,-300,1,300":"ڸ","-1,609,1011,40,-297,1,599":"ڸا","-1,504,1011,40,-297,1,582":"ڸا","-1,750,1025,30,-232,1,730":"ڵ","-1,242,1055,0,-5,1,260":"ڵ","-1,350,1055,0,-5,1,300":"ڵ","-1,609,1055,40,-5,1,599":"ڵا","-1,481,1050,40,0,1,582":"ڵا","-1,477,714,40,0,1,582":"لا","-1,503,872,14,0,1,582":"لأ","-1,477,1017,40,-303,1,582":"لإ","-1,557,740,-40,0,1,678":"لآ","-1,1023,1107,10,-393,1,1091":"لىم","4,73,517,850,0,0,503":"لٱ","3,67,649,855,0,-5,599":"لٱ","2,79,649,881,0,-5,650":"لٲ","3,85,517,876,0,0,467":"لٲ","-1,649,1011,0,-297,1,599":"لٳ","-1,517,1011,0,-297,1,467":"لٳ","-1,1053,1107,10,-393,1,1121":"لپم","-1,908,946,30,-232,1,996":"لئ","-1,886,590,-25,-232,1,921":"مر","-1,886,785,-25,-232,1,921":"مز","-1,750,915,30,-418,1,730":"ڹ","-1,219,797,0,-191,1,269":"ڹ","-1,393,676,0,-191,1,343":"ڹ","3,79,750,895,30,-398,730":"ڼ","3,52,241,720,0,-114,299":"ڼ","3,64,423,607,0,-122,373":"ڼ","-1,750,839,30,-232,1,730":"ڽ","-1,925,838,30,-232,1,1005":"نئ","-1,945,708,30,-305,1,1035":"پى","-1,695,821,30,-305,1,785":"په","-1,791,796,10,-393,1,861":"پم","-1,939,802,30,-305,1,1029":"پن","-1,660,708,-25,-305,1,695":"پر","-1,945,824,30,-421,1,1035":"پي","-1,945,801,30,-305,1,1035":"پئ","-1,660,858,-25,-305,1,695":"پز","-1,828,805,30,-272,1,808":"ڧ","-1,828,915,30,-272,1,808":"ڨ","-1,402,818,0,-5,1,447":"ڨ","-1,545,732,0,-5,1,495":"ڨ","-1,471,899,-25,-232,1,396":"رٰ","-1,471,910,-25,-232,1,396":"ڙ","2,51,471,571,-25,-232,396":"ړ","-1,471,785,-25,-232,1,396":"ڗ","2,48,471,756,-25,-417,396":"ڕ","-1,471,911,-25,-232,1,396":"ۯ","-1,471,919,-25,-232,1,396":"ڒ","-1,1372,918,30,-232,1,1352":"ڞ","-1,858,699,0,-18,1,903":"ڞ","-1,999,699,0,-18,1,949":"ڞ","-1,1372,606,30,-232,1,1352":"ڝ","-1,858,576,0,-207,1,903":"ڝ","-1,999,576,0,-207,1,949":"ڝ","-1,1314,534,30,-18,1,1389":"صه","-1,1410,762,10,-393,1,1465":"صم","-1,1564,728,30,-232,1,1639":"صئ","-1,1279,785,-25,-232,1,1299":"صز","-1,1289,766,30,-232,1,1269":"ښ","-1,734,725,0,-191,1,784":"ښ","-1,900,725,0,-191,1,850":"ښ","-1,1289,645,30,-300,1,1269":"ڛ","-1,734,708,0,-305,1,784":"ڛ","-1,900,650,0,-305,1,850":"ڛ","-1,1286,796,10,-393,1,1346":"سم","-1,1440,728,30,-232,1,1520":"سئ","-1,1155,785,-25,-232,1,1180":"سز","1,24,389,683,30,0,459":"۷","-1,271,439,26,591,1,0":"ًّ","-1,1289,876,30,-232,1,1269":"ۺ","-1,734,835,0,-191,1,784":"ۺ","-1,900,835,0,-191,1,850":"ۺ","-1,1440,876,30,-232,1,1520":"شئ","-1,1155,876,-25,-232,1,1180":"شز","-1,861,727,20,-13,1,831":"ڟ","-1,632,719,0,-5,1,677":"ڟ","-1,760,719,0,-5,1,710":"ڟ","-1,759,1012,10,-394,1,719":"ڿ","-1,549,854,0,-300,1,589":"ڿ","-1,687,854,0,-300,1,637":"ڿ","-1,509,537,20,-5,1,479":"ۃ","4,87,1113,646,30,-146,1093":"ټ","4,64,267,727,0,-121,299":"ټ","4,74,393,608,0,-123,343":"ټ","-1,1113,631,30,-21,1,1093":"ٽ","4,52,267,721,0,-5,299":"ٽ","4,64,423,600,0,-5,373":"ٽ","-1,973,838,30,-232,1,1035":"تئ","-1,547,981,35,-6,1,532":"ذٰ","-1,723,721,30,-5,1,785":"ثه","-1,973,948,30,-232,1,1035":"ثئ","-1,541,864,40,-230,1,531":"ۇٴ","3,67,482,563,40,-232,472":"ۄ","-1,926,982,30,-232,1,1005":"ئئ","3,64,756,607,30,-431,736":"ؠ","3,40,239,602,0,-199,299":"ؠ","3,52,423,479,0,-196,373":"ؠ","1,43,890,426,10,-269,850":"ۍ","-1,756,694,30,-232,1,736":"ؿ","6,76,269,910,-2,-194,299":"ؿ","6,88,423,789,0,-194,373":"ؿ","-1,756,708,30,-532,1,736":"ۑ","-1,756,584,30,-232,1,736":"ؾ","5,64,269,800,-2,-194,299":"ؾ","5,76,423,679,0,-194,373":"ؾ","-1,756,718,30,-232,1,736":"ێ","4,60,261,934,-2,-194,299":"ێ","4,72,423,813,0,-194,373":"ێ","-1,756,710,30,-232,1,736":"ؽ","-1,247,926,-8,-194,1,269":"ؽ","-1,393,805,0,-194,1,343":"ؽ"},"sansb":{"2,32,609,593,27,-5,556":"ە","-1,642,1215,8,-394,1,570":"ڠ","-1,520,852,0,-5,1,557":"ڠ","-1,636,826,-4,-5,1,552":"ڠ","-1,796,593,27,-5,1,873":"ىه","-1,913,867,15,-393,1,978":"ىم","-1,1046,787,26,-231,1,1122":"ىن","-1,752,705,-35,-231,1,767":"ىر","-1,752,864,-35,-231,1,767":"ىز","2,57,410,977,-14,-5,316":"ٲ","-1,437,1045,-39,-313,1,318":"ٳ","-1,1041,823,26,-235,1,1117":"بئ","1,8,604,690,10,0,634":"؆؇","-1,1496,921,26,-243,1,1442":"ۻ","-1,935,924,0,-248,1,974":"ۻ","-1,1084,924,0,-248,1,1004":"ۻ","-1,1464,694,27,-18,1,1530":"ضه","-1,1581,1069,15,-393,1,1635":"ضم","-1,1709,907,26,-231,1,1774":"ضئ","-1,1420,907,-35,-231,1,1424":"ضز","-1,616,752,35,-235,1,571":"ڊ","-1,616,1128,35,-235,1,571":"ڋ","-1,616,852,35,-6,1,571":"ڐ","2,55,616,658,35,-141,571":"ډ","-1,616,856,35,-6,1,571":"ڏ","-1,616,818,35,-6,1,571":"ۮ","1,43,1190,409,32,-21,1142":"ٮ","1,18,267,479,0,-5,317":"ٮ","1,26,464,351,0,-5,384":"ٮ","2,63,1163,498,32,-21,1115":"ڡ","2,41,466,585,0,-5,505":"ڡ","2,45,609,483,0,-6,529":"ڡ","2,55,909,662,26,-272,855":"ٯ","-1,466,585,0,-5,1,505":"ٯ","-1,609,483,0,-6,1,529":"ٯ","-1,1163,725,32,-248,1,1115":"ڢ","-1,466,827,0,-247,1,505":"ڢ","-1,609,725,0,-248,1,529":"ڢ","-1,1163,966,32,-248,1,1115":"ڣ","-1,466,1068,0,-247,1,505":"ڣ","-1,609,966,0,-248,1,529":"ڣ","5,99,1163,767,32,-290,1115":"ڥ","5,77,466,869,0,-289,505":"ڥ","5,81,609,767,0,-290,529":"ڥ","-1,1240,1052,26,-231,1,1305":"فئ","1,35,472,690,24,0,519":"۴","3,87,1000,889,32,-21,952":"ڰ","3,65,508,873,-46,-5,454":"ڰ","3,76,629,873,-41,-5,508":"ڰ","5,102,1000,1049,32,-21,952":"ڴ","5,80,508,1028,-46,-5,454":"ڴ","5,88,629,1028,-41,-5,508":"ڴ","-1,1000,1121,32,-253,1,952":"ڲ","-1,508,1100,-46,-232,1,454":"ڲ","-1,629,1100,-41,-232,1,508":"ڲ","-1,1236,1331,26,-463,1,1254":"گي","-1,642,1106,8,-394,1,570":"ۼ","-1,520,972,0,-235,1,557":"ۼ","-1,636,946,-4,-235,1,552":"ۼ","-1,803,1268,16,-394,1,739":"ځ","-1,604,753,0,-5,1,629":"ځ","-1,734,753,0,-5,1,654":"ځ","-1,803,1245,16,-394,1,739":"څ","-1,604,790,0,-5,1,629":"څ","-1,734,790,0,-5,1,654":"څ","-1,803,1280,16,-394,1,739":"ڂ","-1,604,825,0,-5,1,629":"ڂ","-1,734,835,0,-5,1,654":"ڂ","-1,236,561,27,572,1,0":"ًٔ","-1,266,572,-11,572,1,0":"ُٔ","-1,348,583,-69,572,1,0":"ٌٔ","-1,236,456,9,572,1,0":"َٔ","-1,214,560,27,572,1,0":"ْٔ","-1,236,389,25,-438,1,0":"ِٕ","-1,236,494,25,-543,1,0":"ٍٕ","-1,755,1014,10,-220,1,685":"هٰ","-1,755,1010,10,-220,1,685":"ۿ","-1,602,832,0,-8,1,641":"ۿ","-1,651,1010,0,-220,1,571":"ۿ","-1,652,771,14,-5,1,586":"ۂ","-1,267,949,0,-191,1,317":"ۂ","-1,595,883,0,-269,1,515":"ۂ","2,46,569,837,59,-5,548":"اٴ","-1,576,920,28,-230,1,524":"وٴ","-1,854,753,26,-231,1,800":"يٴ","-1,368,837,0,-5,1,350":"يٴ","-1,464,668,0,-5,1,384":"يٴ","-1,1022,848,32,-22,1,974":"ڬ","-1,462,882,0,-5,1,454":"ڬ","-1,588,882,0,-5,1,508":"ڬ","2,77,1000,732,32,-21,952":"ګ","2,55,462,719,0,-5,454":"ګ","2,66,588,719,0,-5,508":"ګ","-1,1022,1076,32,-344,1,974":"ڮ","-1,1236,945,26,-231,1,1254":"كئ","1,55,1153,643,49,-15,1122":"ڪ","1,35,769,633,0,-5,813":"ڪ","1,47,980,633,0,-5,900":"ڪ","-1,1000,1055,32,-344,1,952":"ؼ","3,80,1000,866,32,-21,952":"ػ","3,58,462,850,0,-5,454":"ػ","3,66,588,848,0,-5,508":"ػ","-1,1236,1177,26,-463,1,1254":"کي","-1,1378,906,26,-231,1,1429":"خئ","-1,845,963,26,-231,1,791":"ڶ","-1,247,978,0,-5,1,297":"ڶ","-1,424,978,0,-5,1,344":"ڶ","-1,721,923,40,-5,1,681":"ڶا","-1,539,923,40,0,1,632":"ڶا","-1,845,1039,26,-231,1,791":"ڷ","-1,309,1088,0,-5,1,297":"ڷ","-1,424,1088,0,-5,1,344":"ڷ","-1,721,1037,40,-5,1,681":"ڷا","-1,555,1031,40,0,1,632":"ڷا","-1,845,1286,26,-554,1,791":"ڸ","-1,267,1055,-19,-323,1,297":"ڸ","-1,424,1057,0,-325,1,344":"ڸ","-1,721,1061,40,-329,1,681":"ڸا","-1,554,1065,40,-329,1,632":"ڸا","-1,845,1005,26,-231,1,791":"ڵ","-1,282,1054,0,-5,1,297":"ڵ","-1,424,1054,0,-5,1,344":"ڵ","-1,721,1036,40,-5,1,681":"ڵا","-1,539,1031,40,0,1,632":"ڵا","-1,539,736,40,0,1,632":"لا","-1,565,890,14,0,1,662":"لأ","-1,539,1045,40,-309,1,632":"لإ","-1,619,776,-40,0,1,732":"لآ","-1,1210,1125,15,-393,1,1275":"لىم","4,68,579,874,0,0,588":"لٱ","3,69,761,879,0,-5,681":"لٱ","2,79,761,915,0,-5,711":"لٲ","3,78,579,910,0,0,499":"لٲ","-1,761,1041,0,-309,1,681":"لٳ","-1,579,1045,0,-309,1,499":"لٳ","-1,1252,1125,15,-393,1,1317":"لپم","-1,1021,963,26,-231,1,1097":"لئ","-1,1017,648,-35,-231,1,1032":"مر","-1,1017,864,-35,-231,1,1032":"مز","-1,859,1017,26,-461,1,805":"ڹ","-1,267,940,0,-235,1,317":"ڹ","-1,464,831,0,-235,1,384":"ڹ","3,75,859,959,26,-403,805":"ڼ","3,57,299,829,0,-124,359":"ڼ","3,62,489,708,0,-122,409":"ڼ","-1,859,945,26,-231,1,805":"ڽ","-1,280,812,-13,-338,1,317":"ڽ","-1,464,684,0,-338,1,384":"ڽ","-1,1041,936,26,-231,1,1117":"نئ","-1,1073,802,26,-328,1,1159":"پى","-1,828,916,27,-328,1,915":"په","-1,945,867,15,-393,1,1020":"پم","-1,1078,884,26,-328,1,1164":"پن","-1,784,802,-35,-328,1,809":"پر","-1,1073,937,26,-463,1,1159":"پي","-1,1073,916,26,-328,1,1159":"پئ","-1,784,961,-35,-328,1,809":"پز","-1,909,903,26,-272,1,855":"ڧ","-1,909,1013,26,-272,1,855":"ڨ","-1,466,936,0,-5,1,505":"ڨ","-1,609,834,0,-6,1,529":"ڨ","-1,1240,1043,26,-231,1,1305":"قئ","-1,565,869,-35,-231,1,450":"رٰ","-1,565,969,-35,-231,1,450":"ڙ","2,49,565,614,-35,-231,450":"ړ","-1,565,855,-35,-231,1,450":"ڗ","2,45,565,800,-35,-417,450":"ڕ","-1,565,935,-35,-231,1,450":"ۯ","-1,565,862,-35,-231,1,450":"ڒ","-1,1496,1019,26,-231,1,1442":"ڞ","-1,935,804,0,-18,1,974":"ڞ","-1,1084,804,0,-18,1,1004":"ڞ","-1,1496,685,26,-245,1,1442":"ڝ","-1,935,685,0,-250,1,974":"ڝ","-1,1084,685,0,-250,1,1004":"ڝ","-1,1464,606,27,-18,1,1530":"صه","-1,1581,828,15,-393,1,1635":"صم","-1,1709,819,26,-231,1,1774":"صئ","-1,1420,864,-35,-231,1,1424":"صز","-1,1493,862,26,-232,1,1439":"ښ","-1,900,865,0,-235,1,950":"ښ","-1,1099,865,0,-235,1,1019":"ښ","-1,1493,947,26,-537,1,1439":"ڛ","-1,900,800,0,-328,1,950":"ڛ","-1,1099,738,0,-328,1,1019":"ڛ","-1,1546,865,15,-393,1,1611":"سم","-1,1674,819,26,-231,1,1750":"سئ","-1,1385,864,-35,-231,1,1400":"سز","1,21,457,691,30,0,530":"۷","-1,271,464,26,591,1,0":"ًّ","-1,1493,972,26,-232,1,1439":"ۺ","-1,900,975,0,-235,1,950":"ۺ","-1,1099,975,0,-235,1,1019":"ۺ","-1,1674,971,26,-231,1,1750":"شئ","-1,1385,971,-35,-231,1,1400":"شز","-1,921,803,20,-13,1,861":"ڟ","-1,698,805,0,-5,1,737":"ڟ","-1,842,805,0,-5,1,762":"ڟ","-1,823,1135,16,-394,1,759":"ڿ","-1,604,1013,0,-338,1,629":"ڿ","-1,734,1018,0,-333,1,654":"ڿ","-1,652,629,14,-5,1,586":"ۃ","4,91,1190,729,32,-152,1142":"ټ","4,65,339,826,0,-130,359":"ټ","4,77,464,700,0,-123,384":"ټ","-1,1190,724,32,-21,1,1142":"ٽ","4,55,325,819,0,-5,359":"ٽ","4,62,489,700,0,-5,409":"ٽ","-1,1113,927,26,-231,1,1159":"تئ","-1,616,1112,35,-6,1,571":"ذٰ","-1,857,820,27,-5,1,915":"ثه","-1,1102,1046,26,-231,1,1159":"ثئ","-1,607,920,-3,-230,1,524":"ۇٴ","-1,576,874,28,-230,1,524":"ۏ","-1,576,865,28,-230,1,524":"ۊ","3,68,570,704,34,-301,524":"ۄ","-1,1041,1069,26,-231,1,1117":"ئئ","3,62,854,687,26,-446,800":"ؠ","3,43,299,693,0,-219,359":"ؠ","3,50,489,570,0,-224,409":"ؠ","1,43,994,479,10,-269,924":"ۍ","-1,854,796,26,-231,1,800":"ؿ","6,79,328,1052,0,-237,359":"ؿ","6,86,489,933,0,-237,409":"ؿ","-1,854,795,26,-554,1,800":"ۑ","-1,280,802,-13,-328,1,317":"ۑ","-1,464,674,0,-328,1,384":"ۑ","-1,854,654,26,-231,1,800":"ؾ","5,67,339,933,0,-237,359":"ؾ","5,74,489,814,0,-237,409":"ؾ","-1,854,762,26,-231,1,800":"ێ","4,63,315,970,0,-237,359":"ێ","4,70,489,899,0,-237,409":"ێ","-1,854,757,26,-231,1,800":"ؽ","-1,311,1013,-28,-237,1,317":"ؽ","-1,464,904,0,-237,1,384":"ؽ"}};
function sfntTables(u8){const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);const t={};const nt=dv.getUint16(4);
  for(let i=0;i<nt;i++){const o=12+16*i;const tag=String.fromCharCode(u8[o],u8[o+1],u8[o+2],u8[o+3]);t[tag]=dv.getUint32(o+8)}return {dv,t}}
/* Exact glyph bounds of a CFF (Type 2 charstring) glyph inside an OpenType file: {w,h,xmin,ymin} or null */
function cffBounds(u8,gid){
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  const n=dv.getUint16(4);let cffOff=-1;
  for(let i=0;i<n;i++){const o=12+16*i;if(String.fromCharCode(u8[o],u8[o+1],u8[o+2],u8[o+3])==='CFF '){cffOff=dv.getUint32(o+8);break}}
  if(cffOff<0)return null;
  const b=cffOff;
  const idx=(p)=>{const cnt=dv.getUint16(p);if(!cnt)return {n:0,end:p+2,at:()=>[0,0]};const os=u8[p+2];
    const rd=q=>{let v=0;for(let k=0;k<os;k++)v=v*256+u8[q+k];return v};const base=p+3+(cnt+1)*os-1;
    return {n:cnt,end:base+rd(p+3+cnt*os),at:i=>[base+rd(p+3+i*os),base+rd(p+3+(i+1)*os)]}};
  const hdr=u8[b+2];const nameI=idx(b+hdr),topI=idx(nameI.end),strI=idx(topI.end),gsI=idx(strI.end);
  const dict=(s,e)=>{const d={};let st=[],p=s;while(p<e){const c=u8[p];
    if(c<=21){let op=c;p++;if(c===12){op=1200+u8[p];p++}d[op]=st;st=[]}
    else if(c===28){st.push(dv.getInt16(p+1));p+=3}else if(c===29){st.push(dv.getInt32(p+1));p+=5}
    else if(c===30){p++;let s2='';while(p<e){const x=u8[p++];const a=x>>4,bb=x&15;const f=v=>v<10?v:v===10?'.':v===11?'E':v===12?'E-':v===14?'-':'';s2+=f(a);if(a===15)break;s2+=f(bb);if(bb===15)break}st.push(parseFloat(s2)||0)}
    else if(c>=32&&c<=246){st.push(c-139);p++}else if(c>=247&&c<=250){st.push((c-247)*256+u8[p+1]+108);p+=2}
    else if(c>=251&&c<=254){st.push(-(c-251)*256-u8[p+1]-108);p+=2}else p++}return d};
  const [ts,te]=topI.at(0);const top=dict(ts,te);
  if(top[1230]) return null; /* CID-keyed: not handled */
  const csI=idx(b+top[17][0]);if(gid<0||gid>=csI.n)return null;
  let lsI={n:0,at:()=>[0,0]};const pr=top[18];
  if(pr){const pd=dict(b+pr[1],b+pr[1]+pr[0]);if(pd[19])lsI=idx(b+pr[1]+pd[19][0])}
  const bias=nn=>nn<1240?107:nn<33900?1131:32768;
  let x=0,y=0,minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;const stack=[];let nstems=0,open=false,done=false,wid=false;
  const add=(px,py)=>{if(px<minx)minx=px;if(px>maxx)maxx=px;if(py<miny)miny=py;if(py>maxy)maxy=py};
  const cub=(x0,y0,x1,y1,x2,y2,x3,y3)=>{add(x3,y3);
    for(const [a0,a1,a2,a3,isx] of [[x0,x1,x2,x3,1],[y0,y1,y2,y3,0]]){
      const A=-a0+3*a1-3*a2+a3,B=2*(a0-2*a1+a2),C=a1-a0;const ts=[];
      if(Math.abs(A)<1e-9){if(Math.abs(B)>1e-9)ts.push(-C/B)}else{const D=B*B-4*A*C;if(D>=0){const s=Math.sqrt(D);ts.push((-B+s)/(2*A),(-B-s)/(2*A))}}
      for(const t of ts){if(t<=0||t>=1)continue;const m=1-t;const v=m*m*m*a0+3*m*m*t*a1+3*m*t*t*a2+t*t*t*a3;
        const o0=isx?[x0,x1,x2,x3]:[y0,y1,y2,y3];
        const px=isx?v:m*m*m*x0+3*m*m*t*x1+3*m*t*t*x2+t*t*t*x3,py=isx?m*m*m*y0+3*m*m*t*y1+3*m*t*t*y2+t*t*t*y3:v;add(px,py)}}};
  const mv=(dx,dy)=>{x+=dx;y+=dy;add(x,y)};
  const ln=(dx,dy)=>{x+=dx;y+=dy;add(x,y)};
  const cv=(a,b2,c,d,e,f)=>{const x1=x+a,y1=y+b2,x2=x1+c,y2=y1+d,x3=x2+e,y3=y2+f;cub(x,y,x1,y1,x2,y2,x3,y3);x=x3;y=y3};
  const run=(s,e,depth)=>{let p=s;
    while(p<e&&!done){const c=u8[p++];
      if(c>=32||c===28){
        if(c===28){stack.push(dv.getInt16(p));p+=2}else if(c<=246)stack.push(c-139);else if(c<=250){stack.push((c-247)*256+u8[p]+108);p++}
        else if(c<=254){stack.push(-(c-251)*256-u8[p]-108);p++}else{stack.push(dv.getInt32(p)/65536);p+=4}continue}
      switch(c){
        case 1:case 3:case 18:case 23:{if(!wid&&stack.length%2){stack.shift()}wid=true;nstems+=stack.length>>1;stack.length=0;break}
        case 19:case 20:{if(!wid&&stack.length%2){stack.shift()}wid=true;nstems+=stack.length>>1;stack.length=0;p+=(nstems+7)>>3;break}
        case 21:{if(!wid&&stack.length>2)stack.shift();wid=true;mv(stack[0],stack[1]);stack.length=0;break}
        case 22:{if(!wid&&stack.length>1)stack.shift();wid=true;mv(stack[0],0);stack.length=0;break}
        case 4:{if(!wid&&stack.length>1)stack.shift();wid=true;mv(0,stack[0]);stack.length=0;break}
        case 5:{for(let i=0;i+1<stack.length;i+=2)ln(stack[i],stack[i+1]);stack.length=0;break}
        case 6:case 7:{let h=c===6;for(let i=0;i<stack.length;i++){if(h)ln(stack[i],0);else ln(0,stack[i]);h=!h}stack.length=0;break}
        case 8:{for(let i=0;i+5<stack.length;i+=6)cv(stack[i],stack[i+1],stack[i+2],stack[i+3],stack[i+4],stack[i+5]);stack.length=0;break}
        case 24:{let i=0;for(;i+7<stack.length;i+=6)cv(stack[i],stack[i+1],stack[i+2],stack[i+3],stack[i+4],stack[i+5]);ln(stack[i],stack[i+1]);stack.length=0;break}
        case 25:{let i=0;for(;i+7<stack.length;i+=2)ln(stack[i],stack[i+1]);cv(stack[i],stack[i+1],stack[i+2],stack[i+3],stack[i+4],stack[i+5]);stack.length=0;break}
        case 26:{let i=0,dx1=0;if(stack.length%2){dx1=stack[0];i=1}for(;i+3<stack.length;i+=4){cv(dx1,stack[i],stack[i+1],stack[i+2],0,stack[i+3]);dx1=0}stack.length=0;break}
        case 27:{let i=0,dy1=0;if(stack.length%2){dy1=stack[0];i=1}for(;i+3<stack.length;i+=4){cv(stack[i],dy1,stack[i+1],stack[i+2],stack[i+3],0);dy1=0}stack.length=0;break}
        case 30:case 31:{let h=c===31,i=0;while(i+3<stack.length){const last=(stack.length-i===5);
          if(h)cv(stack[i],0,stack[i+1],stack[i+2],last?stack[i+4]:0,stack[i+3]);else cv(0,stack[i],stack[i+1],stack[i+2],stack[i+3],last?stack[i+4]:0);h=!h;i+=4}stack.length=0;break}
        case 10:{const k=stack.pop()+bias(lsI.n);if(k>=0&&k<lsI.n){const [a,e2]=lsI.at(k);run(a,e2,depth+1)}break}
        case 29:{const k=stack.pop()+bias(gsI.n);if(k>=0&&k<gsI.n){const [a,e2]=gsI.at(k);run(a,e2,depth+1)}break}
        case 11:return;
        case 14:done=true;return;
        default:stack.length=0}
    }};
  const [cs,ce]=csI.at(gid);run(cs,ce,0);
  if(minx>maxx)return null;
  return {w:Math.round(maxx-minx),h:Math.round(maxy-miny),xmin:Math.round(minx),ymin:Math.round(miny)};
}

/* CFF/OpenType fonts (PyMuPDF, many Noto OTF files) have no glyf outlines: sign them by exact bounds + advance and look them
   up in a table derived from the TrueType reference keys (same design, so bounds and advance agree) */
const BBCACHE=new Map();
function sigHit(ftab,sg){
  if(!sg)return undefined;
  if(sg.charCodeAt(0)!==99/* c */||sg.slice(0,4)!=='cff:')return ftab[sg];
  let bb=BBCACHE.get(ftab);
  if(!bb){bb=new Map();const dup=new Set();
    for(const k in ftab){const p=k.split(',');const key=p[0]==='-1'?[p[1],p[2],p[3],p[4],p[6]].join(','):[p[2],p[3],p[4],p[5],p[6]].join(',');
      if(bb.has(key)&&bb.get(key)!==ftab[k])dup.add(key);else bb.set(key,ftab[k])}
    for(const k of dup)bb.delete(k);BBCACHE.set(ftab,bb)}
  return bb.get(sg.slice(4));
}
function glyphSigStr(u8,gid){const {dv,t}=sfntTables(u8);
  if(t.head&&t.hhea&&t.hmtx&&!t.glyf&&t['CFF ']){const nH=dv.getUint16(t.hhea+34);const adv=gid<nH?dv.getUint16(t.hmtx+4*gid):dv.getUint16(t.hmtx+4*(nH-1));
    let r=null;try{r=cffBounds(u8,gid)}catch(e){}
    return r?('cff:'+r.w+','+r.h+','+r.xmin+','+r.ymin+','+adv):('0,0,0,0,0,0,'+adv)}
  if(!t.head||!t.loca||!t.glyf||!t.hhea||!t.hmtx)return '';
  const ilf=dv.getInt16(t.head+50),nH=dv.getUint16(t.hhea+34);let a,c;
  if(ilf===0){a=dv.getUint16(t.loca+2*gid)*2;c=dv.getUint16(t.loca+2*gid+2)*2}else{a=dv.getUint32(t.loca+4*gid);c=dv.getUint32(t.loca+4*gid+4)}
  const adv=gid<nH?dv.getUint16(t.hmtx+4*gid):dv.getUint16(t.hmtx+4*(nH-1));
  if(c<=a||c>u8.length)return '0,0,0,0,0,0,'+adv;
  const g=t.glyf+a;if(g+10>u8.length)return '';
  const nc=dv.getInt16(g),xmin=dv.getInt16(g+2),ymin=dv.getInt16(g+4),xmax=dv.getInt16(g+6),ymax=dv.getInt16(g+8);
  const w=xmax-xmin,h=ymax-ymin;
  if(nc<0){/* field 6 was the first component's flags, which a re-encoded subset (Skia/Chrome) writes differently from the reference font; all reference keys hold 1, so it is pinned to 1 */return '-1,'+w+','+h+','+xmin+','+ymin+',1,'+adv}
  let npts=0;if(nc>0&&g+10+2*nc<=u8.length)npts=dv.getUint16(g+10+2*(nc-1))+1;
  return nc+','+npts+','+w+','+h+','+xmin+','+ymin+','+adv}
function sigFamily(base){const n=String(base||'').replace(/^[A-Z]{6}\+/,'').toLowerCase();
  if(/naskh/.test(n))return /bold/.test(n)?'naskhb':'naskh';
  if(/sans/.test(n)&&/arabic/.test(n))return /bold/.test(n)?'sansb':'sans';
  return ''}

window.__app={sigHit,cffBounds,glyphSigStr,FONTSIG,sigFamily,T,S,go,fixPageText,extractPages,repairFonts,glyphItems,glyphsToItems,pageIsBroken,lib,fontGidMap,glyphToText,parseToUni,pagesWithOcr,layoutDocx,markBad,fontLigMap,parseCoverage,glyphSigStr,FONTSIG,sigFamily,sfntTables};
})();
