const $=s=>document.querySelector(s), main=$('main'),q=$('#q'),back=$('#back'),edit=$('#edit'),search=$('#search'),heading=$('h1')
const pencil=edit.innerHTML, nodes=new Map(), stack=[]
const pages=new Map()
let roots,bar,pins,editing=false,drag=null,timer
const name=n=>n.title||n.url||'名称未設定'
function el(tag,parent,cls='',label=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=label;parent.append(e);return e
}
function tell(s){
 const t=$('#notice');clearTimeout(timer);t.hidden=false;t.textContent=s
 timer=setTimeout(()=>t.hidden=true,2000)
}
function save(){
 chrome.storage.local.set({pins}).catch(()=>tell('お気に入りを保存できませんでした'))
 render(true)
}
function toggle(id){
 pins=pins.includes(id)?pins.filter(x=>x!==id):[...pins,id];save()
}
async function launch(n,e){
 try{
  if(!/^(https?|ftp|file|chrome):/i.test(n.url))return tell('この種類のリンクには対応していません')
  const background=e.ctrlKey||e.metaKey||e.button===1
  await chrome.tabs.create({url:n.url,active:!background})
  if(!background)window.close()
 }catch{tell('このリンクを開けませんでした')}
}
function tile(grid,n,favorite){
 const b=el('button',grid,'tile'),ico=el('span',b,'icon'),label=name(n)
 b.title=label+(n.url&&n.title?'\n'+n.url:'')
 ico.ariaHidden='true'
 if(n.url){
  const fallback=()=>{
   const hue=[...label].reduce((a,c)=>(a*31+c.codePointAt(0))%360,0)
   ico.style.background='hsl('+hue+' 65% 91%)';ico.style.color='hsl('+hue+' 60% 33%)'
   ico.textContent=Array.from(label.replace(/^https?:\/\/(www\.)?/,'').trim())[0]?.toUpperCase()||'★'
  }
  const u=new URL(chrome.runtime.getURL('/_favicon/'));u.searchParams.set('pageUrl',n.url);u.searchParams.set('size','64')
  const im=el('img',ico);im.alt='';im.loading='lazy';im.onerror=fallback;im.src=u.href
 }else{ico.classList.add('folder');ico.textContent=n.children.length}
 el('span',b,'label',label)
 if(editing){
  const selected=pins.includes(n.id)
  el('mark',b,selected?'selected':'',selected?'✓':'＋')
  b.ariaPressed=String(selected)
  if(favorite){
   b.draggable=true
   b.ondragstart=e=>{drag=n.id;e.dataTransfer.setData('text/plain',drag)}
   b.ondragend=()=>{drag=null}
   b.ondragover=e=>{if(drag){e.preventDefault();b.classList.add('over')}}
   b.ondragleave=()=>b.classList.remove('over')
   b.ondrop=e=>{
    e.preventDefault();if(!drag)return
    const i=pins.indexOf(n.id);pins.splice(pins.indexOf(drag),1);pins.splice(i,0,drag);drag=null;save()
   }
  }
 }
 b.onclick=e=>{
  if(editing)return toggle(n.id)
  if(n.url)return launch(n,e)
  stack.push({id:n.id,scroll:main.scrollTop,query:q.hidden?null:q.value})
  q.hidden=true;q.value='';render()
 }
 b.onauxclick=e=>{if(e.button===1&&n.url&&!editing)launch(n,e)}
 b.oncontextmenu=e=>{e.preventDefault();const had=pins.includes(n.id);toggle(n.id);tell(had?'お気に入りから外しました':'お気に入りに追加しました')}
}
function section(title,items,favorite=false){
 const box=el('section',main)
 if(title)el('h2',box,'',title)
 if(favorite&&editing)el('p',box,'','クリックで追加・解除。ドラッグで並べ替え。')
 if(!items.length){el('p',box,'',favorite?(editing?'下の一覧から選んでください':'鉛筆ボタンでお気に入りを選べます'):'項目がありません');return}
 const grid=el('div',box,'grid')
 const key=JSON.stringify([favorite,stack.at(-1)?.id,title,q.value,editing])
 let count=0
 function more(){
  const end=count?count+60:pages.get(key)||60
  for(const n of items.slice(count,end))tile(grid,n,favorite)
  count=end
  if(count>60)pages.set(key,count)
  if(count<items.length){
   const btn=el('button',box,'','さらに表示（残り'+(items.length-count)+'件）')
   btn.style.cssText='padding:12px;width:100%'
   btn.onclick=()=>{btn.remove();more()}
  }
 }
 more()
}
const norm=s=>s.normalize('NFKC').toLowerCase()
function render(keep=false){
 const pos=keep?main.scrollTop:0,folder=nodes.get(stack.at(-1)?.id)
 main.replaceChildren()
 back.hidden=!stack.length&&q.hidden;search.hidden=heading.hidden=!q.hidden
 heading.textContent=editing?'お気に入りを編集':folder?name(folder):'お気に入り'
 heading.title=heading.textContent
 edit.innerHTML=editing?'完了':pencil
 edit.title=editing?'編集を終了':'お気に入りを編集'
 if(q.hidden&&(editing||!folder))section('',pins.map(id=>nodes.get(id)).filter(Boolean),true)
 if(!q.hidden){
  const words=norm(q.value).trim().split(/\s+/)
  const hits=[...nodes.values()].filter(n=>{const s=norm(name(n)+' '+(n.url||''));return words.every(w=>s.includes(w))})
  section('検索結果　'+hits.length+'件',hits)
 }else if(folder)section(editing?name(folder):'',folder.children)
 else{
  const show=n=>editing||!pins.includes(n.id)
  const other=roots.filter(n=>n!==bar&&show(n))
  if(other.length)section('フォルダ',other)
  const rest=bar?.children.filter(show)||[]
  if(rest.length)section(name(bar),rest)
 }
 main.scrollTop=pos
}
edit.onclick=()=>{editing=!editing;render()}
search.onclick=()=>{q.hidden=false;render();q.focus()}
q.oninput=e=>{if(!e.isComposing)render()}
q.oncompositionend=()=>render()
back.onclick=()=>{
 if(!q.hidden){q.value='';q.hidden=true;render();return}
 const prev=stack.pop();if(!prev)return
 q.hidden=prev.query===null;q.value=prev.query||'';render();main.scrollTop=prev.scroll
}
document.onkeydown=e=>{
 if(!roots||e.isComposing)return
 if((e.ctrlKey&&e.key==='f')||(e.key==='/'&&q.hidden)){e.preventDefault();search.onclick()}
 if(e.key==='Escape'&&(editing||!back.hidden)){e.preventDefault();if(!q.hidden)back.click();else if(editing)edit.click();else back.click()}
 if(e.key==='Enter'&&e.target===q&&!editing)main.querySelector('.tile')?.click()
}
async function init(){
 const [tree,prefs]=await Promise.all([chrome.bookmarks.getTree(),chrome.storage.local.get('pins')])
 roots=tree[0].children
 function index(n){nodes.set(n.id,n);n.children?.forEach(index)}
 roots.forEach(index)
 bar=roots.find(n=>n.folderType==='bookmarks-bar')||roots.find(n=>n.id==='1')||roots[0]
 pins=prefs.pins?.filter(id=>nodes.has(id))??(bar?.children||[]).slice(0,9).map(n=>n.id)
 render()
}
init().catch(()=>tell('ブックマークを読み込めませんでした'))
