const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto')
const exec=require('node:util').promisify(require('node:child_process').execFile)
const media=/\.(mp4|webm|mkv|flv|mov|mp3|avi|m4a|ts|ogg|opus|wav|flac|wmv|m4b|3gp|aac|m4v)$/i
const legacy=/(?:^|^抖音-|\[)FX-\d{13}-[a-f0-9]{1,16}\]?\.[^.]+$/i
function key(file){return p.resolve(file).toLowerCase()}
function stat(file){try{if(!media.test(file)||!p.isAbsolute(file))return
 const s=fs.lstatSync(file);if(s.isFile()&&s.size>0)return s}catch{}}
module.exports=function history(base,bin){
 const db=p.join(base,'completed-v1.json')
 let state={entries:[],scanned:[]},error=''
 if(fs.existsSync(db)){
 try{
 const parsed=JSON.parse(fs.readFileSync(db,'utf8'))
 if(!Array.isArray(parsed.entries)||!Array.isArray(parsed.scanned)||parsed.entries.some(x=>typeof x.file!=='string'||!media.test(x.file)||!p.isAbsolute(x.file)))throw Error()
 state=parsed
 }catch{error='无法读取下载历史，原记录已保留。';}
 }
 function commit(next){
 if(error)throw Error(error)
 fs.mkdirSync(base,{recursive:true})
 const temp=db+'.'+crypto.randomUUID()+'.tmp'
 try{fs.writeFileSync(temp,JSON.stringify(next),{flag:'wx',flush:true});fs.renameSync(temp,db);state=next}
 finally{try{fs.unlinkSync(temp)}catch{}}
 }
 function add(files,j){
 const index=new Map(state.entries.map(x=>[key(x.file),x]))
 let count=0
 for(const f of files){
 const file=p.resolve(f),k=key(file),old=index.get(k)
 if(old&&!j)continue
 const s=stat(file);if(!s)continue
 const name=p.basename(file),ext=p.extname(file).slice(1).toUpperCase()
 const title=name.slice(0,-ext.length-1).replace(/\s*\[FX-\d{13}-[\da-f]+\]$/i,'')
 index.set(k,{id:old?.id||crypto.randomUUID(),file,title:!title||/^(抖音-)?FX-\d{13}-/.test(title)?(name.startsWith('抖音-')?'抖音视频':'视频')+' · '+name.split('-').at(-1).split('.')[0]:title,ext,bytes:s.size,when:j?Date.now():s.mtimeMs,site:j?.site||(name.startsWith('抖音-')?'抖音':''),type:/^(mp3|wav|m4a|flac|opus|aac|m4b|ogg)$/i.test(ext)?'音频':'视频'})
 if(!old)count++
 }
 if(count||j)commit({...state,entries:[...index.values()].sort((a,b)=>b.when-a.when)})
 return count
 }
 function scan(dir,once=false){
 if(once&&(state.scanned.includes(key(dir))||!fs.existsSync(dir)))return 0
 const files=fs.readdirSync(dir).filter(n=>legacy.test(n)).map(n=>p.join(dir,n))
 const count=add(files)
 if(!state.scanned.includes(key(dir)))commit({...state,scanned:[...state.scanned,key(dir)]})
 return count
 }
 function record(j){
 const files=fs.readdirSync(j.dir).filter(f=>f.includes(j.id)&&media.test(f)&&legacy.test(f))
 if(!files.length)throw Error('成品文件未找到')
 add(files.map(f=>p.join(j.dir,f)),j)
 }
 function get(id){const item=state.entries.find(x=>x.id===id);if(!item||!stat(item.file))throw Error('文件已移动、删除或磁盘未连接');return item}
 function remove(id){commit({...state,entries:state.entries.filter(x=>x.id!==id)})}
 async function thumb(id){
 const item=get(id)
 if(item.type==='音频'||!['MP4','MOV','WEBM','MKV','M4V'].includes(item.ext))return ''
 const {stdout}=await exec(p.join(bin,'ffmpeg.exe'),['-nostdin','-loglevel','error','-protocol_whitelist','file','-threads','1','-f',/^(MKV|WEBM)$/.test(item.ext)?'matroska':'mov','-i',item.file,'-frames:v','1','-vf','scale=240:136:force_original_aspect_ratio=decrease','-f','image2pipe','-c:v','mjpeg','pipe:1'],{windowsHide:true,timeout:6500,maxBuffer:400000,encoding:'buffer'})
 return stdout.length?'data:image/jpeg;base64,'+stdout.toString('base64'):''
 }
 return {scan,record,remove,thumb,get,add,info:()=>({total:state.entries.length,error}),list:()=>state.entries.map(x=>({...x,missing:!stat(x.file)}))}
}
