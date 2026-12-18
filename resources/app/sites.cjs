const {url,detect}=require('./core.cjs')
const domains=[
 ['YouTube','youtube.com','youtu.be','youtube-nocookie.com'],
 ['哔哩哔哩','bilibili.com','b23.tv'],['抖音','douyin.com','iesdouyin.com'],
 ['TikTok','tiktok.com'],['小红书','xiaohongshu.com','xhslink.com','xhslink.cn','rednote.com'],
 ['Instagram','instagram.com'],['微博','weibo.com','weibo.cn'],['X','x.com','twitter.com'],
 ['Vimeo','vimeo.com'],['Reddit','reddit.com','redd.it'],['Facebook','facebook.com','fb.watch'],
 ['Netflix','netflix.com'],['Disney+','disneyplus.com'],['Prime Video','primevideo.com'],['Apple TV','tv.apple.com']]
const host=(h,d)=>h===d||h.endsWith('.'+d)
function platform(u){return domains.find(([, ...ds])=>ds.some(d=>host(u.hostname,d)))?.[0]||''}
function parse(raw){
 const u=new URL(url(raw)),site=platform(u),p=u.pathname
 if(['Netflix','Disney+','Prime Video','Apple TV'].includes(site))throw Error(site+' 受保护的影片请在官方应用中播放或离线观看')
 if(/^live\./i.test(u.hostname)||site==='YouTube'&&p.startsWith('/live/'))throw Error('不支持直播链接')
 if(site==='抖音'){
 const id=u.searchParams.get('modal_id')||p.match(/^\/(?:share\/)?video\/(\d+)/)?.[1]
 if(id&&/^\d{15,22}$/.test(id))return 'https://www.douyin.com/video/'+id
 }
 if(site==='小红书'){
 const m=p.match(/^\/(?:discovery\/item|explore|user\/profile\/[^/]+)\/([0-9a-f]{16,32})/i)
 if(m){u.hostname='www.xiaohongshu.com';u.pathname='/explore/'+m[1]}
 }
 if(site==='Instagram'&&/^\/(?:reels?|p|tv)\/[\w-]+\/?$/.test(p)){u.searchParams.delete('igsh');u.pathname=p.replace(/^\/reels\//,'/reel/')}
 if(site==='YouTube'){
 const id=u.hostname==='youtu.be'?p.slice(1):p.match(/^\/(?:shorts|embed)\/([\w-]+)/)?.[1]
 if(id&&/^[\w-]{11}$/.test(id)){u.hostname='www.youtube.com';u.pathname='/watch';u.searchParams.set('v',id)}
 u.searchParams.delete('si')
 }
 return u.href
}
function list(s){
 if(typeof s!=='string'||s.length>300000)throw Error('请分批输入链接')
 const found=[...new Set((s.match(/https?:\/\/[^\s<>"“”【】。，；！？、）]+/ig)||[]).map(x=>x.replace(/[.,;!]+$/,'')))]
 if(!found.length)throw Error('请粘贴含 HTTP 或 HTTPS 链接的分享文案')
 if(found.length>100)throw Error('每批最多 100 个链接')
 return found
}
function inspect(body){
 if(/<(?:[\w-]+:)?ContentProtection\b/i.test(body)||/#EXT-X-(?:SESSION-)?KEY:.*(?:METHOD=SAMPLE-AES|KEYFORMAT="(?!identity"))/i.test(body))throw Error('检测到内容保护标记，请使用官方播放器')
 if(/<MPD\b[^>]*type=["']dynamic/i.test(body)||/#EXTINF:/i.test(body)&&!/#EXT-X-ENDLIST/.test(body))throw Error('实时或尚未结束的播放列表不支持下载')
}
async function prepare(j){
 let u=new URL(j.url)
 if(['v.douyin.com','xhslink.com','www.xhslink.com','xhslink.cn','b23.tv','vm.tiktok.com','vt.tiktok.com'].includes(u.hostname)){
 for(let i=0;i<4;i++){
 const response=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(7000)})
 const next=response.headers.get('location');await response.body?.cancel()
 if(!next)break
 const target=new URL(next,u)
 if(platform(target)!==platform(u))break
 u=new URL(parse(target.href))
 if(!['v.douyin.com','xhslink.com','www.xhslink.com','xhslink.cn','b23.tv','vm.tiktok.com','vt.tiktok.com'].includes(u.hostname))break
 }
 j.url=u.href
 }
 if(['HLS','DASH'].includes(j.kind)){
 let text=''
 try{
 const res=await fetch(u,{signal:AbortSignal.timeout(8000),headers:j.ref?{Referer:j.ref}:{}})
 if(res.ok){const reader=res.body.getReader(),decoder=new TextDecoder()
 try{while(text.length<1048576){const {value,done}=await reader.read();if(done)break;text+=decoder.decode(value,{stream:true})}}finally{await reader.cancel()}}
 else await res.body?.cancel()
 }catch{}
 inspect(text)
 }
}
module.exports={platform,parse,list,inspect,prepare}
