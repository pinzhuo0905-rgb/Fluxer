const {execFile}=require('child_process'),path=require('path'),sites=require('./sites.cjs'),{detect}=require('./core.cjs')
module.exports=async function probe(input,bin){
 const s=sites.parse(sites.list(input)[0]),u=new URL(s),j={url:s,kind:detect(s).kind}
 await sites.prepare(j)
 const data=await new Promise((ok,no)=>{
 execFile(path.join(bin,'yt-dlp.exe'),['--ignore-config','--encoding','utf-8','--dump-single-json','--skip-download','--no-playlist','--playlist-end','1','--socket-timeout','12','--retries','1','--js-runtimes','deno:'+path.join(bin,'deno.exe'),'--',j.url],{windowsHide:true,timeout:45000,maxBuffer:16777216},(err,out)=>{
 if(err)return no(Error('无法取得格式信息，可能需要登录或链接已失效。可尝试打开网页查看媒体。'))
 try{ok(JSON.parse(out))}catch{no(Error('未取得有效的解析结果'))}
 })
 })
 const item=data.entries?.[0]||data
 if(!item||item.is_live||item.has_drm)throw Error('直播或受保护的视频不支持下载')
 const formats=item.formats||[item],uniq=a=>[...new Set(a.filter(Boolean))].slice(0,18)
 return {title:item.title||u.hostname,site:sites.platform(u)||item.extractor||u.hostname,kind:j.kind||'网页',duration:Math.round(item.duration||0),heights:uniq(formats.map(f=>f.height)).sort((a,b)=>b-a),codecs:uniq(formats.flatMap(f=>[f.vcodec,f.acodec]).filter(c=>c!=='none')),subs:Object.keys(item.subtitles||{}).slice(0,24),formats:uniq(formats.map(f=>f.ext))}
}
