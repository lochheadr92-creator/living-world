import {existsSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {v303Continuation,V303_TICK} from '../tests/helpers/v303ref';
import {lfHash,sourceManifest} from './observers/provenance';
const path=new URL('../tests/v303_continuation.expected.json',import.meta.url);
if(process.argv.includes('--write')&&existsSync(path))throw Error('Never overwrite a recorded pin');
if(process.argv.includes('--write')&&execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim()!=='')throw Error('Record the pin only from a clean checkout of the landing commit');
const actual=v303Continuation(V303_TICK);
if(process.argv.includes('--probe'))console.log(JSON.stringify(actual));
else if(process.argv.includes('--write')){
 const files=readdirSync('src',{recursive:true}).map(String).filter(f=>f.endsWith('.ts')).map(f=>'src/'+f.split(String.fromCharCode(92)).join('/')).sort();
 const source={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),rules:303,content:lfHash(JSON.stringify(sourceManifest(files))),note:"Ordinary Normal gen-2 with immigration, saved at tick 48000 under rules 303 (meal danger: only a wolf within 6 tiles of the table calls off a shared meal, not a deer or a farm animal) and continued for 120 ticks. Recorded in a clean checkout of the named commit."};
 writeFileSync(path,JSON.stringify({source,...actual},null,2)+String.fromCharCode(10));console.log('Recorded immutable rules303 continuation');
}else{
 const {source,...expected}=JSON.parse(readFileSync(path,'utf8'));if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Rules303 continuation changed');console.log('Rules303 continuation unchanged');
}
