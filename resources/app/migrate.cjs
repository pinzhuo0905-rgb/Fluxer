const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto')
function hash(file){
 const fd=fs.openSync(file,'r'),h=crypto.createHash('sha256'),buf=Buffer.allocUnsafe(1024*1024)
 try{for(;;){const n=fs.readSync(fd,buf,0,buf.length,null);if(!n)break;h.update(buf.subarray(0,n))}return h.digest('hex')}finally{fs.closeSync(fd)}
}
function safe(root,name){
 const nodes=[root,...name.split('/')];let path=nodes.shift()
 if(!fs.lstatSync(path).isDirectory()||fs.lstatSync(path).isSymbolicLink())throw Error('unsafe')
 for(const node of nodes){
 if(!node||node==='..'||node.includes(':')||node.includes('\\'))throw Error('unsafe')
 path=p.join(path,node)
 if(fs.lstatSync(path).isSymbolicLink())throw Error('link')
 }
 if(!fs.lstatSync(path).isFile())throw Error('not a file')
 return path
}
function matches(root,name,manifest){return manifest[name].includes(hash(safe(root,name)))}
function verify(root,manifest){for(const name of Object.keys(manifest))if(!matches(root,name,manifest))throw Error('verification failed '+name)}
function clearOld(root,manifest,links,shell){
 if(!fs.existsSync(root))return 0
 const dirs=new Set(),files=[]
 let skipped=false
 for(const name of ['resources/app/package.json','resources/app/main.cjs','Fluxer.exe','Uninstall.exe']){
 if(!matches(root,name,manifest))throw Error('not recognized')
 }
 for(const name of Object.keys(manifest)){
 const target=p.join(root,name)
 if(!fs.existsSync(target))continue
 if(!matches(root,name,manifest)){skipped=true;continue}
 files.push(name)
 }
 if(skipped)throw Error('modified application')
 const running=p.join(root,'Fluxer.exe')
 fs.unlinkSync(running)
 let partial=false
 for(const name of files){
 if(name==='Fluxer.exe')continue
 try{
 const file=safe(root,name)
 fs.unlinkSync(file)
 for(let dir=p.dirname(file);dir!==root&&dir.startsWith(root+p.sep);dir=p.dirname(dir))dirs.add(dir)
 }catch{partial=true}
 }
 for(const link of links){
 try{
 if(fs.existsSync(link)&&!fs.lstatSync(link).isSymbolicLink()&&p.resolve(shell.readShortcutLink(link).target).toLowerCase()===running.toLowerCase())fs.unlinkSync(link)
 }catch{partial=true}
 }
 for(const d of [...dirs].sort((a,b)=>b.length-a.length).concat(root)){try{fs.rmdirSync(d)}catch{}}
 return partial?3:1
}
function install(app,shell,root){
 if(process.platform!=='win32'||root.toLowerCase()!=='d:\\fluxer-2.0.3')return 99
 try{verify(root,require('./payload.json'))}catch{return 98}
 const versions=require('./legacy.json')
 let bits=0,warn=false
 for(let i=0;i<2;i++){
 const folder=i?'D:\\Fluxer-2':'D:\\Fluxer',name=i?'Fluxer 2.lnk':'Fluxer Video.lnk'
 try{
 const status=clearOld(folder,versions[i],[p.join(app.getPath('desktop'),name),p.join(app.getPath('appData'),'Microsoft','Windows','Start Menu','Programs',name)],shell)
 if(status&1)bits|=1<<i
 if(status&2)warn=true
 }catch{warn=true}
 }
 return (warn?20:10)+bits
}
module.exports={verify,clearOld,install}
