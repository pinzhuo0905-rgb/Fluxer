const fs=require('node:fs'),path=require('node:path'),{pipeline}=require('node:stream/promises')
const run=require('node:util').promisify(require('node:child_process').execFile)
const {platform}=require('./sites.cjs')
function isDy(s){try{return platform(new URL(s))==='抖音'}catch{return false}}
function allowed(s){
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)(douyin|douyinvod|douyincdn|bytecdn|byteimg|bytedance|bytedanceapi|iesdouyin|pstatp|douyinpic|douyinvodcdn|volces|bytevcloud|bytegoofy|byteoversea)\.com$/i.test(u.hostname)}catch{return false}
}
function candidate(s,h){
 const m=Object.entries(h||{}).find(([n])=>n.toLowerCase()==='content-type')
 const t=String(m?.[1]||'').split(';')[0].toLowerCase()
 return allowed(s)&&!/\.(m4s|ts|cmfv|cmfa|m3u8|mpd)(?:[?#]|$)/i.test(s)&&(/^video\/(mp4|webm)/.test(t)||(/^(application\/octet-stream|binary\/octet-stream|)$/.test(t)&&/\/(video|aweme|play)\/|\.mp4\b/i.test(s)))
}
async function current(web,hits){
 if(!isDy(web.getURL()))throw Error('请先在内置网页打开抖音作品')
 const info=await web.executeJavaScriptInIsolatedWorld(976,[{code:'Array.from(document.querySelectorAll("video")).map(v=>{const r=v.getBoundingClientRect();return {src:v.currentSrc||v.src,playing:!v.paused&&v.readyState>=2,area:Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.left))*Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.top)),protected:!!v.mediaKeys}}).filter(v=>v.area>0).sort((a,b)=>Number(b.playing)-Number(a.playing)||b.area-a.area)[0]'}])
 if(!info||!info.src)throw Error('请先确认已在内置网页播放，若页面要求登录或验证，请在网页中完成。')
 if(info.protected)throw Error('无法保存受保护内容')
 if(!allowed(info.src))throw Error('当前播放器未提供可确认的单文件地址。请查看右侧媒体，核对后选择“网页保存”。')
 return {url:info.src,kind:'直链',native:true}
}
async function save(j,session,bin,temp,controller,notify){
 if(!allowed(j.url))throw Error('仅支持抖音已识别的 HTTPS 视频来源')
 const signal=controller.signal,part=path.join(temp,'media.part')
 let timer
 function reset(){clearTimeout(timer);timer=setTimeout(()=>controller.abort(),45000)}
 reset()
 try{
 const res=await session.fetch(j.url,{credentials:'include',signal,cache:'no-store'})
 if(!res.ok)throw Error('网页媒体请求失败 HTTP '+res.status+'，请重新打开原作品并播放')
 if(res.url&&!allowed(res.url))throw Error('媒体地址跳转到未知域名')
 const type=res.headers.get('content-type')||'',range=res.headers.get('content-range')||''
 if(!/^(video\/(mp4|webm)|application\/octet-stream|binary\/octet-stream)/i.test(type))throw Error('收到的内容不是可直接保存的视频')
 const total=Number(res.headers.get('content-length'))||0
 if(res.status===206&&(!total||range!=='bytes 0-'+(total-1)+'/'+total))throw Error('页面只返回了视频片段，未保存残缺文件')
 let size=0,t=0
 await pipeline(res.body,async function*(source){for await(const buf of source){reset();size+=buf.length
 if(Date.now()-t>300){notify(total?Math.min(99,Math.round(size/total*100)):0,(size/1048576).toFixed(1)+' MB');t=Date.now()}
 yield buf}},fs.createWriteStream(part,{flags:'wx'}),{signal})
 clearTimeout(timer)
 if(!size||total&&size!==total)throw Error('文件大小不完整，请重试')
 let data
 try{
 const r=await run(path.join(bin,'ffprobe.exe'),['-v','error','-protocol_whitelist','file','-f',/webm/i.test(type)?'matroska':'mov','-show_entries','stream=codec_type:format=duration','-of','json',part],{windowsHide:true,timeout:16000,signal})
 data=JSON.parse(r.stdout)
 }catch{throw Error('文件不完整或无法读取，未写入下载目录')}
 if(!data.streams?.some(x=>x.codec_type==='video')||!(Number(data.format?.duration)>0))throw Error('没有找到完整视频轨道')
 const ext=/webm/i.test(type)?'.webm':'.mp4'
 const to=path.join(j.dir,'抖音-'+j.id+ext)
 signal.throwIfAborted()
 if(fs.existsSync(to))throw Error('文件已存在')
 fs.renameSync(part,to)
 return data.streams.some(x=>x.codec_type==='audio')?'已检查音视频轨道':'仅含画面，来源未提供音轨'
 }finally{clearTimeout(timer)}
}
module.exports={save,isDy,current,allowed,candidate}
