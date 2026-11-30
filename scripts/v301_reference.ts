import {existsSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {v301Continuation,V301_TICK} from '../tests/helpers/v301ref';
import {lfHash,sourceManifest} from './observers/provenance';
const path=new URL('../tests/v301_continuation.expected.json',import.meta.url);
if(process.argv.includes('--write')&&existsSync(path))throw Error('Never overwrite a recorded pin');
if(process.argv.includes('--write')&&execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim()!=='')throw Error('Record the pin only from a clean checkout of the landing commit');
const actual=v301Continuation(V301_TICK);
if(process.argv.includes('--probe'))console.log(JSON.stringify(actual));
else if(process.argv.includes('--write')){
 const files=readdirSync('src',{recursive:true}).map(String).filter(f=>f.endsWith('.ts')).map(f=>'src/'+f.split(String.fromCharCode(92)).join('/')).sort();
 const source={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),rules:301,content:lfHash(JSON.stringify(sourceManifest(files))),note:"Ordinary Normal gen-2 with immigration, saved at tick 48000 under rules 301 (refusal memory: a person who found a store with no room for what they carried remembers it for 400 ticks and is not offered the same deposit there again; a person whose harvest took nothing because the pack could take no grain is not offered a discretionary harvest while the pack still has no room for grain) and continued for 120 ticks. PROVISIONAL: recorded from an uncommitted worktree because no commit was allowed; re-record from a clean checkout of the landing commit, after rules 299 and 300 have landed, before it is relied on."};
 writeFileSync(path,JSON.stringify({source,...actual},null,2)+String.fromCharCode(10));console.log('Recorded immutable rules301 continuation');
}else{
 const {source,...expected}=JSON.parse(readFileSync(path,'utf8'));if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Rules301 continuation changed');console.log('Rules301 continuation unchanged');
}
