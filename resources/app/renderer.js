const $=id=>document.getElementById(id)
let state,tab='discover',msgTimer
function message(s,err=false){$('status').textContent=s;$('status').className=err?'error':'';clearTimeout(msgTimer);msgTimer=setTimeout(()=>{$('status').textContent=state?.note||'就绪';$('status').className=''},6000)}
async function call(n,a){const r=await window.flux.call(n,a);if(r?.error){message(r.error,true);return false}return r||true}
function layout(){const r=$('screen').getBoundingClientRect();call('layout',tab==='discover'&&state?.page?{x:Math.ceil(r.x),y:Math.ceil(r.y),width:Math.floor(r.width),height:Math.floor(r.height)}:null)}
new ResizeObserver(layout).observe($('screen'))
function change(t){tab=t;$('archive').hidden=t!=='past';document.querySelector('main').classList.toggle('browsing',t==='past');if(t==='past')loadHistory();for(const k of ['discover','queue','past','guide'])$(k).classList.toggle('sel',k===t);$('find').hidden=t!=='discover';$('tasks').hidden=t!=='queue';$('docs').hidden=t!=='guide';layout()}
function el(parent,tag,cls,s){const n=document.createElement(tag);n.className=cls;n.textContent=s||'';parent.append(n);return n}
function button(p,s,f,c=''){el(p,'button',c,s).onclick=f}
async function add(hit){const r=await call('add',{s:$('link').value.trim(),q:$('quality').value,hit,sub:$('subs').checked,cover:$('cover').checked});if(r){change('queue');message('已加入 '+r.added+' 项'+(r.skipped?'，跳过 '+r.skipped+' 项 · '+r.why:''))}}
async function nativeSave(hit){if(await call(hit?'native':'current',hit)){change('queue');message('已加入当前视频，按网页原画质保存')}}
$('current').onclick=()=>nativeSave()
function scan(){change('discover');call('load',$('link').value.trim())}
$('link').onkeydown=e=>{if(e.key==='Enter'&&e.ctrlKey)add()}
$('reset').onclick=()=>call('reset')
$('dismiss').onclick=()=>{$('analysis').hidden=true;layout()}
$('probe').onclick=async()=>{
 const btn=$('probe'),input=$('link').value;btn.disabled=true;btn.textContent='解析中…'
 try{
 const a=await call('probe',input)
 if(!a||input!==$('link').value)return
 $('analysis').hidden=false;$('aname').textContent=a.site+' · '+a.title
 $('specs').textContent=[a.kind,a.duration?a.duration+' 秒':'',a.heights.map(x=>x+'p').join(' / '),a.formats.join(' · '),a.codecs.join(' / '),a.subs.length?'字幕 '+a.subs.join('、'):'未列出字幕'].filter(Boolean).join('   |   ');layout()
 }finally{btn.disabled=false;btn.textContent='解析信息'}
}
$('link').oninput=()=>$('dismiss').click()
$('scan').onclick=scan;$('reload').onclick=()=>call('load',state.page)
$('direct').onclick=()=>add()
$('paste').onclick=async()=>{const r=await call('paste');if(r?.text){$('link').value=r.text;$('dismiss').click()}else message('剪贴板里没有链接',true)}
for(const k of ['discover','queue','past','guide'])$(k).onclick=()=>change(k)
for(const k of ['folder','open','clear'])$(k).onclick=()=>call(k)
function empty(p,title,s){const d=el(p,'div','empty');el(d,'strong','',title);el(d,'div','',s)}
window.flux.on(s=>{
 const old=state;state=s;$('pastcount').textContent=s.records;if(tab==='past'&&s.records!==old?.records)loadHistory()
 $('path').textContent=s.dir;$('path').title=s.dir
 $('count').textContent=s.jobs.length;$('total').textContent=s.hits.length
 $('current').hidden=!/^https?:\/\/(?:[a-z0-9-]+\.)*(?:douyin|iesdouyin)\.com(?:[/:]|$)/i.test(s.page)
 $('address').textContent=s.page||'网页预览';$('reset').hidden=$('reload').hidden=!s.page;$('welcome').hidden=!!s.page
 $('scan').textContent=s.busy?'加载中…':'打开网页'
 if(s.note&&old?.note!==s.note)message(s.note,true)
 if(old?.page!==s.page)layout()
 if(JSON.stringify(old?.hits)!==JSON.stringify(s.hits)||old?.page!==s.page){
 const list=$('hits');list.replaceChildren()
 if(!s.hits.length)empty(list,'尚未发现资源',s.page?'请在左侧播放视频，或尝试直接添加网页链接。':'播放后自动识别 HLS、DASH 和音视频直链。')
 for(const h of s.hits){
 const u=new URL(h.url),row=el(list,'div','item'),bar=el(row,'div','row')
 el(bar,'b','',h.kind);if(h.size&&h.kind==='直链')el(bar,'span','small',(h.size/1048576).toFixed(1)+' MB')
 if(h.native)button(bar,'网页保存',()=>nativeSave(h.url),'primary');else button(bar,'下载',()=>add(h.url),'primary');el(row,'div','name',u.pathname.split('/').pop()||u.hostname).title=u.pathname;el(row,'div','small',u.hostname)
 }}
 const list=$('jobs');list.replaceChildren()
 $('summary').textContent=s.jobs.filter(j=>j.status==='已完成').length+' / '+s.jobs.length+' 已完成'
 if(!s.jobs.length)empty(list,'队列为空','粘贴链接后点击「添加下载」。')
 for(const j of s.jobs){
 const row=el(list,'div','item'),bar=el(row,'div','row')
 el(bar,'b',j.status==='失败'?'error':'',j.status);el(bar,'div','name',j.label).title=j.label
 const act=(s,k)=>button(bar,s,()=>call(k,j.id))
 if(['等待中','解析中','下载中'].includes(j.status))act('暂停','pause')
 if(j.site==='抖音'&&!j.native&&j.status==='失败')button(bar,'网页重试',()=>{$('link').value=j.url;scan()},'primary')
 if(['已暂停','失败'].includes(j.status))act(j.status==='失败'?'重试':'继续','resume')
 act('打开目录','open');if(j.status!=='下载中')act('移除记录','remove')
 const pr=el(row,'progress','');pr.max=100;if(j.pct||j.status!=='下载中')pr.value=j.pct
 el(row,'div','small',[j.site,j.kind,({source:'网页原画质',audio:'MP3',best:'最高画质'})[j.q]||j.q+'p',j.engine,j.sub?'中英字幕':'',j.cover?'封面':'',j.pct+'%',j.msg].filter(Boolean).join('  ·  '))
 }
})

let library=[],currentPage=1,generation=0,requestNo=0
const posters=new Map(),pageSize=18
async function loadHistory(){
 const n=++requestNo,r=await call('history')
 if(n!==requestNo||!r||tab!=='past')return
 library=r.items;drawHistory()
}
function drawHistory(){
 const token=++generation,filter=$('histtype').value,query=$('searchHistory').value.trim().toLowerCase()
 const rows=library.filter(x=>(filter==='全部'||filter===x.type||filter==='文件缺失'&&x.missing)&&[x.title,x.file,x.site,x.ext].join(' ').toLowerCase().includes(query))
 const pages=Math.max(1,Math.ceil(rows.length/pageSize))
 currentPage=Math.max(1,Math.min(pages,currentPage))
 $('prev').disabled=currentPage===1;$('next').disabled=currentPage===pages
 $('pageno').textContent=currentPage+' / '+pages
 $('histinfo').textContent=rows.length+' 条记录 · 按时间从新到旧 · 旧文件使用修改时间'
 const area=$('records'),pending=[]
 area.replaceChildren();area.scrollTop=0
 if(!rows.length)empty(area,library.length?'没有匹配的记录':'尚无下载记录',library.length?'试试其他关键词或文件类型。':'新下载会自动添加。可扫描当前下载目录，或导入已改名的文件。')
 for(const item of rows.slice((currentPage-1)*pageSize,currentPage*pageSize)){
  const row=el(area,'div','pastrow'),poster=el(row,'button','preview',item.missing?'缺失':item.type==='视频'?'▶':'♫')
  poster.disabled=item.missing;poster.title='播放 '+item.title;poster.onclick=()=>call('playFile',item.id)
  if(!item.missing&&item.type==='视频')pending.push([item,poster])
  const details=el(row,'div','details'),name=el(details,'div','name',item.title)
  name.title=item.file
  const size=item.bytes>=1073741824?(item.bytes/1073741824).toFixed(2)+' GB':(item.bytes/1048576).toFixed(1)+' MB'
  el(details,'div','small',[item.site,item.ext,size,new Date(item.when).toLocaleString('zh-CN',{hour12:false})].filter(Boolean).join('  ·  '))
  el(details,'div','filepath',item.file).title=item.file
  if(item.missing)el(row,'span','error','文件缺失')
  else{button(row,'播放',()=>call('playFile',item.id),'primary');button(row,'定位',()=>call('locate',item.id))}
  button(row,'移除记录',async()=>{if(await call('forget',item.id))message('已移除记录，原文件仍保留')},'plain')
 }
 async function worker(){
  while(token===generation&&tab==='past'&&pending.length){
   const [i,poster]=pending.shift()
   let src=posters.get(i.id)
   if(src===undefined){src=(await call('poster',i.id))?.src||'';posters.set(i.id,src);if(posters.size>80)posters.delete(posters.keys().next().value)}
   if(src&&token===generation&&poster.isConnected){const img=document.createElement('img');img.alt='';img.src=src;poster.replaceChildren(img)}
  }
 }
 worker();worker()
}
function bootHistory(){
 $('searchHistory').oninput=$('histtype').onchange=()=>{currentPage=1;drawHistory()}
 $('prev').onclick=()=>{currentPage--;drawHistory()}
 $('next').onclick=()=>{currentPage++;drawHistory()}
 for(const name of ['importFiles','scanHistory'])$(name).onclick=async()=>{
 const r=await call(name);if(!r||r.cancelled)return
 currentPage=1;$('searchHistory').value='';$('histtype').value='全部'
 await loadHistory();message('新增 '+r.count+' 条记录，已跳过重复项')
 }
}
bootHistory();call('init')
