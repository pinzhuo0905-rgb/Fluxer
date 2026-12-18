const r=require('./rules.cjs'),path=require('path')
function url(s){
 if(typeof s!=='string'||s.length>16000||/[\x00-\x1f]/.test(s))throw Error('请输入有效的网页或视频链接')
 let u;try{u=new URL(s.trim())}catch{throw Error('链接需以 http:// 或 https:// 开头')}
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('仅支持 HTTP 和 HTTPS 链接')
 return u.href
}
function detect(s,h={}){
 const u=new URL(url(s)),a=r.getResponseHeadersValue({responseHeaders:Object.entries(h).map(([name,v])=>({name,value:[v].flat()[0]}))})
 const t=a.type||'',hint=r.looksPlaylist(u.href),match=r.matchRequestUrl(s)?.type
 let kind=''
 if(hint==='hls'||r.isHLSContentType(t)||match==='HLS')kind='HLS'
 else if(hint==='dash'||t==='application/dash+xml')kind='DASH'
 else if(/\.ism(?:\/manifest)?\/?$/i.test(u.pathname)||t==='application/vnd.ms-sstr+xml')kind='ISM'
 else if(!/\.(ts|m4s|cmfv|cmfa|m4f)$/i.test(u.pathname)&&!/^text\/html/.test(t)&&(match==='direct'||/^(audio|video)\//.test(t)||/\.(webm|mp3|wav|flac|opus|aac|m4v|3gp)$/i.test(u.pathname)))kind='直链'
 return {kind,size:a.size||0,site:!!r.matchPageUrl(s)}
}
function plan(job,bin,temp){
 const s=url(job.url),ref=job.ref?url(job.ref):'',q=job.q,kind=job.kind
 const ff=path.join(bin,'ffmpeg.exe')
 if(q==='best'&&!job.fallback&&!job.sub&&!job.cover&&job.site==='哔哩哔哩'&&/^\/video\/(?:BV\w+|av\d+)/i.test(new URL(s).pathname)){
 const page=new URL(s).searchParams.get('p')||'1'
 return ['BBDown.exe',[s,'--work-dir',path.join(temp,'stage'),'--ffmpeg-path',ff,'--select-page',/^\d{1,4}$/.test(page)?page:'1','--file-pattern',job.id,'--multi-file-pattern',job.id,'--skip-cover','--skip-subtitle']]
 }
 if(q==='best'&&['HLS','DASH','ISM'].includes(kind)&&!job.fallback&&!job.sub&&!job.cover)
 return ['N_m3u8DL-RE.exe',[s,'--auto-select','--no-log','--no-ansi-color','--save-dir',path.join(temp,'stage'),'--tmp-dir',path.join(temp,'chunks'),'--save-name',job.id,'--thread-count','8','--ffmpeg-binary-path',ff,'-M','format=mp4',...(ref?['-H','Referer: '+ref]:[])]]
 const args=['--match-filters','!is_live','--playlist-end','1','--js-runtimes','deno:'+path.join(bin,'deno.exe'),'--ignore-config','--no-playlist','--windows-filenames','--newline','--no-colors','--encoding','utf-8','--no-overwrites','--continue','--retries','3','--fragment-retries','4','-N','6','--ffmpeg-location',bin,'-P',job.dir,'-P','temp:'+temp,'-o','%(title).100B ['+job.id+'].%(ext)s','--progress','--progress-template','download:FLUX %(progress._percent_str)s %(progress._speed_str)s','--print','after_move:filepath','--no-simulate']
 if(job.sub)args.push('--write-subs','--sub-langs','zh.*,en.*','--sub-format','vtt/best')
 if(job.cover)args.push('--write-thumbnail')
 if(q==='audio')args.push('-x','--audio-format','mp3')
 else {args.push('--merge-output-format','mp4');if(['720','1080','2160'].includes(q))args.push('-S','res:'+q)}
 if(ref)args.push('--referer',ref)
 return ['yt-dlp.exe',[...args,'--',s]]
}
module.exports={url,detect,plan}
