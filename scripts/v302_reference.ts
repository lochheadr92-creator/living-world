import {existsSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {v302Continuation,V302_TICK} from '../tests/helpers/v302ref';
import {lfHash,sourceManifest} from './observers/provenance';
const path=new URL('../tests/v302_continuation.expected.json',import.meta.url);
if(process.argv.includes('--write')&&existsSync(path))throw Error('Never overwrite a recorded pin');
if(process.argv.includes('--write')&&execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim()!=='')throw Error('Record the pin only from a clean checkout of the landing commit');
const actual=v302Continuation(V302_TICK);
if(process.argv.includes('--probe'))console.log(JSON.stringify(actual));
else if(process.argv.includes('--write')){
 const files=readdirSync('src',{recursive:true}).map(String).filter(f=>f.endsWith('.ts')).map(f=>'src/'+f.split(String.fromCharCode(92)).join('/')).sort();
 const source={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),rules:302,content:lfHash(JSON.stringify(sourceManifest(files))),note:"Ordinary Normal gen-2 with immigration, saved at tick 48000 under rules 302 (hide and seek is played on foot behind a building the hider knows of, and games are spoken in order: each game line once, a queued thank-you held out of a talk with somebody else, no place tip at the end of a childhood time, a small-talk reply that differs, four wordings of the neighbour food ask) and continued for 120 ticks. Recorded in a clean checkout of the named commit."};
 writeFileSync(path,JSON.stringify({source,...actual},null,2)+String.fromCharCode(10));console.log('Recorded immutable rules302 continuation');
}else{
 const {source,...expected}=JSON.parse(readFileSync(path,'utf8'));if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Rules302 continuation changed');console.log('Rules302 continuation unchanged');
}
