const {spawn}=require('node:child_process');
const {readFileSync}=require('node:fs');
const child=spawn('C:/Users/RJLoc/AppData/Local/GitKrakenCLI/gk.exe',['mcp'],{stdio:['pipe','pipe','pipe'],windowsHide:true});
const pending=new Map(); let next=0, buffer='';
const timer=setTimeout(()=>{console.error('MCP request timed out');child.kill();process.exitCode=1;},60000);
child.stdout.on('data', chunk=>{
  buffer+=chunk;
  let pos;
  while((pos=buffer.indexOf('\n'))>=0) {
    const line=buffer.slice(0,pos);buffer=buffer.slice(pos+1);
    try {const m=JSON.parse(line); if(pending.has(m.id)){const h=pending.get(m.id);pending.delete(m.id);m.error?h.reject(new Error(JSON.stringify(m.error))):h.resolve(m.result);}} catch {}
  }
});
function rpc(method,params){return new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');});}
(async()=>{
  await rpc('initialize',{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'codex-habitation-closeout',version:'1.0'}});
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  const body=readFileSync('C:/Users/RJLoc/.codex/worktrees/wolf-defence-integration/wolf-pr-body.md','utf8');
  const result=await rpc('tools/call',{name:'pull_request_create',arguments:{
    provider:'github',repository_name:'living-world',repository_organization:'lochheadr92-creator',
    source_branch:'codex/wolf-defence-integration',target_branch:'main',
    title:'Let inhabitants defend against wolves alongside home refuge',body,is_draft:true
  }});
  console.log(JSON.stringify(result));
  if(result.isError)process.exitCode=1;
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>{clearTimeout(timer);child.kill();});

