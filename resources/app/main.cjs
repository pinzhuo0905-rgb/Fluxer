const {app,BrowserWindow,WebContentsView,session,shell,dialog,ipcMain,clipboard}=require('electron')
const fs=require('fs'),p=require('path'),{spawn}=require('child_process'),{url,detect,plan}=require('./core.cjs')
const dy=require('./playback.cjs');let capture
const sites=require('./sites.cjs')
const root=p.dirname(process.execPath),bin=p.join(root,'bin'),prefs=p.join(app.getPath('userData'),'folder.json')
let win,view,active,dir='D:\\Fluxer Downloads',page='',hits=[],jobs=[],note='',busy=false,closing=false
try{let s=JSON.parse(fs.readFileSync(prefs));if(typeof s==='string'&&p.isAbsolute(s))dir=s}catch{}
const history=require('./history.cjs')(app.getPath('userData'),bin)
function recover(){try{for(const folder of new Set([dir,'D:\\Fluxer Downloads']))history.scan(folder,true)}catch(e){note='旧记录扫描失败，请在下载历史中重新扫描'}}
function completed(j){try{history.record(j)}catch(e){note='视频已保存，历史写入失败：'+e.message;j.msg=note}}
function send(){if(win&&!win.isDestroyed())win.webContents.send('state',{dir,page,hits,jobs,note,busy,records:history.info().total})}
function stop(){if(!active)return;active.j.stop=true
 if(active.controller)active.controller.abort();if(!active.proc)return
 if(active.proc.pid)spawn(p.join(process.env.SystemRoot,'System32','taskkill.exe'),['/PID',String(active.proc.pid),'/T','/F'],{windowsHide:true}).on('error',()=>active?.proc.kill())
 else active.proc.kill()
}
function clean(j){if(!j.ownsTemp)return;try{fs.rmSync(p.join(j.dir,'.fluxer-'+j.id),{recursive:true,force:true});j.ownsTemp=false}catch{}}
async function pump(){
 if(active||closing)return
 const j=jobs.find(x=>x.status==='等待中');if(!j)return
 active={j};j.status='解析中';j.msg='正在检查链接与媒体类型';j.stop=false;send()
 const temp=p.join(j.dir,'.fluxer-'+j.id)
 try{
 if(!j.native)await sites.prepare(j)
 if(j.stop)throw Error('任务已暂停')
 fs.mkdirSync(j.dir,{recursive:true});if(!j.ownsTemp){fs.mkdirSync(temp);j.ownsTemp=true}else fs.mkdirSync(temp,{recursive:true})
 if(j.native){
 const controller=new AbortController();active={j,controller};j.status='下载中';j.engine='抖音网页';j.msg='正在读取当前媒体';send()
 try{j.msg=await dy.save(j,capture,bin,temp,controller,(pct,msg)=>{j.pct=pct;j.msg=msg;send()})
 j.status='已完成';j.pct=100;completed(j)}
 finally{clean(j)}
 active=null;send();if(closing)win.close();else pump();return
 }
 const [exe,args]=plan(j,bin,temp)
 if(exe!=='yt-dlp.exe')fs.mkdirSync(p.join(temp,'stage'),{recursive:true})
 const proc=spawn(p.join(bin,exe),args,{cwd:temp,windowsHide:true,stdio:['ignore','pipe','pipe']})
 active={j,proc};j.status='下载中';j.engine=exe.split('.')[0];j.msg=j.fallback?'专用引擎未完成，已切换至 yt-dlp':'正在连接…';j.stop=false;send()
 let last='',tick=0
 function read(data){
 const line=data.toString().replace(/\x1b\[[0-9;]*m/g,'')
 const m=[...line.matchAll(/(\d{1,3}(?:\.\d+)?)%/g)].pop()
 if(m){j.pct=Math.min(100,+m[1]);j.msg=line.match(/[\d.]+\s*[KMG]i?B\/s/i)?.[0]||'传输中'}
 if(/ERROR|失败|error/i.test(line))last=line.trim().replace(/https?:\/\/\S+/g,'[链接]').slice(-190)
 if(Date.now()-tick>280){tick=Date.now();send()}
 }
 proc.stdout.on('data',read);proc.stderr.on('data',read);proc.on('error',e=>last=e.message)
 proc.once('close',code=>{
 active=null
 let saved=false
 if(code===0&&!j.stop&&exe!=='yt-dlp.exe'){
  try{
   const file=j.id+'.mp4',from=p.join(temp,'stage',file),to=p.join(j.dir,file)
   if(fs.statSync(from).size>0&&!fs.existsSync(to))fs.renameSync(from,to)
  }catch(err){last=err.message}
 }
 try{saved=fs.readdirSync(j.dir).some(f=>f.includes(j.id)&&/\.(mp4|webm|mkv|flv|mov|mp3|avi|m4a|ts|ogg|opus|wav|flac|wmv|m4b|3gp|aac|m4v)$/i.test(f)&&fs.statSync(p.join(j.dir,f)).size>0)}catch{}
 if(j.stop){j.status='已暂停';j.msg='可继续，部分来源会重新下载'}
 else if(code===0&&saved){j.status='已完成';j.pct=100;j.msg='';completed(j);clean(j)}
 else if(exe!=='yt-dlp.exe'&&!saved&&!closing){clean(j);j.fallback=true;j.status='等待中';j.pct=0}
 else{j.status='失败';j.msg=j.site==='抖音'?'作品解析失败，请点「网页重试」并播放后选择「保存当前视频」。 '+last:last||'未确认输出文件，请查看目录或更换来源'}
 send();if(closing)win.close();else pump()
 })
 }catch(e){active=null;j.status=j.stop?'已暂停':'失败';j.msg=e.message;send();if(closing)win.close();else setImmediate(pump)}
}
function add(s,q,hit,opts){
 const u=hit?.native?url(s):sites.parse(s)
 if(jobs.some(j=>!!j.native===!!hit?.native&&j.original===u&&j.q===q&&j.sub===!!opts.sub&&j.cover===!!opts.cover&&['等待中','解析中','下载中'].includes(j.status)))throw Error('同一画质的任务已在队列中')
 const j={site:sites.platform(new URL(u)),original:u,sub:!!opts.sub,cover:!!opts.cover,id:'FX-'+Date.now()+'-'+require('crypto').randomBytes(5).toString('hex'),url:u,ref:hit?.ref||'',kind:hit?.kind||detect(u).kind||'网页',q,dir,status:'等待中',pct:0,msg:'',label:new URL(u).hostname+new URL(u).pathname}
 if(hit?.native){j.native=true;j.site='抖音';j.q='source';j.label='抖音 · '+new URL(u).hostname;j.ref=''}
 jobs.push(j)
}
function ready(){
 win=new BrowserWindow({width:1190,height:840,minWidth:990,minHeight:685,backgroundColor:'#f6f8fa',autoHideMenuBar:true,icon:p.join(__dirname,'icon.png'),webPreferences:{preload:p.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false}})
 win.removeMenu();win.webContents.on('will-navigate',e=>e.preventDefault());win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 const ses=capture=session.fromPartition('capture',{cache:false})
 ses.setPermissionRequestHandler((_w,_p,cb)=>cb(false));ses.setPermissionCheckHandler(()=>false);ses.on('will-download',e=>e.preventDefault())
 view=new WebContentsView({webPreferences:{session:ses,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}})
 win.contentView.addChildView(view);view.setVisible(false)
 const web=view.webContents
 web.setWindowOpenHandler(()=>({action:'deny'}))
 for(const ev of ['will-navigate','will-redirect','will-frame-navigate'])web.on(ev,(e,d)=>{const dest=typeof d==='string'?d:d?.url||e.url;if(dest&&!/^https?:/i.test(dest)&&dest!=='about:blank')e.preventDefault()})
 web.on('did-start-navigation',(_e,d,_same,main)=>{if(main||d?.isMainFrame){hits=[];note='';busy=true;send()}})
 web.on('did-navigate',(_,u)=>{page=u==='about:blank'?'':u;send()})
 web.on('did-stop-loading',()=>{busy=false;send()})
 web.on('did-fail-load',(_,code,desc,_u,main)=>{if(main&&code!==-3){note='页面无法打开 · '+desc;busy=false;send()}})
 ses.webRequest.onResponseStarted({urls:['http://*/*','https://*/*']},d=>{
 try{
 if(d.statusCode<200||d.statusCode>=300||hits.length>=100||hits.some(x=>x.url===d.url))return
 const a=detect(d.url,d.responseHeaders)
 if(dy.isDy(web.getURL())&&dy.candidate(d.url,d.responseHeaders)){a.native=true;a.kind='直链'}
 if(!a.kind)return
 let ref='';try{ref=url(d.referrer||page)}catch{}
 hits.push({...a,url:d.url,ref});send()
 }catch{}
 })
 ipcMain.handle('action',async(e,n,a)=>{
 if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)return
 try{
 if(n==='layout'){web.setAudioMuted(!a);view.setVisible(!!a);if(a)view.setBounds(a);return}
 if(n==='init'){recover();send()}
 if(n==='history')return {items:history.list(),...history.info()}
 if(n==='scanHistory'){const count=history.scan(dir);send();return {count}}
 if(n==='importFiles'){
 const choice=await dialog.showOpenDialog(win,{title:'导入已有音视频，仅添加记录，不复制文件',properties:['openFile','multiSelections'],filters:[{name:'视频与音频',extensions:'mp4 webm mkv flv mov mp3 avi m4a ts ogg opus wav flac wmv m4b 3gp aac m4v'.split(' ')}]})
 if(choice.canceled)return {cancelled:true}
 const count=history.add(choice.filePaths);send();return {count}
 }
 if(n==='forget'){history.remove(a);send();return {ok:true}}
 if(n==='poster'){try{return {src:await history.thumb(a)}}catch{return {src:''}}}
 if(n==='playFile'||n==='locate'){
 const item=history.get(a)
 if(n==='playFile'){const err=await shell.openPath(item.file);if(err)throw Error(err)}
 else shell.showItemInFolder(item.file)
 return {ok:true}
 }
 if(n==='probe'){try{return await require('./probe.cjs')(a,bin)}catch(err){if(dy.isDy(sites.list(a)[0]))throw Error('抖音解析不可用，请点「打开网页」，播放后点「保存当前视频」');throw err}}
 if(n==='current'||n==='native'){
 const hit=n==='current'?await dy.current(web,hits):hits.find(x=>x.url===a&&x.native)
 if(!hit||!dy.isDy(web.getURL())||!dy.allowed(hit.url))throw Error('请返回抖音网页重新播放')
 add(hit.url,'source',hit,{});send();pump();return {added:1}
 }
 if(n==='paste')return {text:clipboard.readText().trim()}
 if(n==='load'){const u=url(sites.list(a)[0]);hits=[];page=u;note='';busy=true;send();web.loadURL(u).catch(err=>{if(err.code!=='ERR_ABORTED'){note='页面加载失败，请确认链接';busy=false;send()}})}
 if(n==='reset'){web.stop();web.loadURL('about:blank');page='';hits=[];note='';send()}
 if(n==='clear'){hits=[];send()}
 if(n==='add'){const hit=hits.find(x=>x.url===a.hit);if(a.hit&&!hit)throw Error('资源已刷新，请重新选择');const inputs=hit?[hit.url]:sites.list(a.s)
 const errors=[];let added=0
 for(const s of inputs){try{add(s,a.q,hit?{...hit,native:false}:null,a);added++}catch(err){errors.push(err.message)}}
 if(!added)throw Error(errors[0])
 send();pump();return {added,skipped:errors.length,why:errors[0]}}
 if(n==='folder'){const r=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});if(!r.canceled){dir=r.filePaths[0];fs.writeFileSync(prefs,JSON.stringify(dir));recover();send()}}
 const j=jobs.find(x=>x.id===a)
 if(n==='open'){let dest=j?.dir||dir;fs.mkdirSync(dest,{recursive:true});const err=await shell.openPath(dest);if(err)throw Error(err)}
 if(n==='pause'&&j){if(active?.j===j)stop();else if(j.status==='等待中'){j.status='已暂停';send()}}
 if(n==='resume'&&j&&['失败','已暂停'].includes(j.status)){j.status='等待中';send();pump()}
 if(n==='remove'&&j&&active?.j!==j){clean(j);jobs=jobs.filter(x=>x!==j);send()}
 }catch(err){return {error:err.message}}
 })
 win.on('close',e=>{
 if(active){e.preventDefault();if(!closing&&dialog.showMessageBoxSync(win,{type:'question',buttons:['继续下载','退出并清除临时任务'],defaultId:0,cancelId:0,message:'仍有任务运行。退出会清空临时队列，已完成的历史记录会保留。'})===1){closing=true;stop()}return}
 jobs.forEach(clean);web.close()
 })
 win.loadFile(p.join(__dirname,'index.html'))
}
if(process.argv.includes('--fluxer-verify-and-upgrade')){
 app.whenReady().then(()=>{try{app.exit(require('./migrate.cjs').install(app,shell,root))}catch{app.exit(99)}})
}else if(!app.requestSingleInstanceLock())app.quit()
else{app.on('second-instance',()=>{win?.restore();win?.focus()});app.whenReady().then(ready);app.on('window-all-closed',()=>app.quit())}
