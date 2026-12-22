/** node scripts/wiring.mjs [output.html] [--atlas | --grouped | matching orbit.webp] — offline snapshot of the current working tree. */
import ts from 'typescript'
import {readFileSync, writeFileSync} from 'node:fs'
import {resolve, relative, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('../src/sim/', import.meta.url))
const files = ts.sys.readDirectory(root, ['.ts']).sort()
const program = ts.createProgram(files, {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler, types: [], skipLibCheck: true
})
const checker = program.getTypeChecker()
const groups = [
  ['Decisions & plans','#57e4fc', /^(decision|intent|plan|opt|project|proposal|ready|action|activit|handler|external|task|stalled|suspended)/],
  ['People & health','#ff8985', /^(birth|child|care|life|liv(ed|ing)|need|people|age|three|wellbeing|welfare|mood|illness|fever|bed|night|daily|temper|parent|resident|metab|develop|coming|settle_child|leisure|play|toys|hide|achievement|tool_pride|relief|remembered|visible|seen_dep)/],
  ['Social life','#ce9bff', /^(social|relation|promise|request|argue|ask|answer|company|companion|courting|civic|communal|dance|dialogue|news|empty_news|heard|grie|vigil|grave|kind|kin|polit|make_up|medi|meet|misdeeds|occasion|praise|quiet|reputation|respons|reunion|shared|song|speak|standing|tradition|together|welcome|local_giv|help|crews)/],
  ['Homes & towns','#ffcd71', /^(build|construct|home|house|shelter|settle|town|hut|hearth|hall|hab|site|layout|bench|founding|estate|fetch_home|evening|personal|repair|retire|review|relocation|warmth|winter_shelter|traveller|arrival)/],
  ['Food & farming','#9ae477', /^(farm|food|meal|bread|break|brew|cellar|carcass|cull|doorway|eat|family|fish|grain|grow|hand_feed|herd|hun|livestock|neighbour|nourish|open_pad|oven|preserv|provis|seed|table|variety|winter_prac|bigger|lean|kept|plenty)/],
  ['Land & wildlife','#3edbb0', /^(water|stored_water|well|wild|wolf|worldgen|tree|sapling|source|geo|hydro|ground|flood|forest|environ|eco|hardship|defence)/],
  ['Work & trade','#ff975b', /^(act_|work|trade|tool|tech|textile|smith|skill|store|swap|transport|trip|taken|succession|reserved|recovered|recipe|production|pile|pick|pack|own|passive|open|offcut|occupation|mend|material|market|local|loan|light|leave|journey|handover|gear|gather|finish|facilit|exchange|errand|econom|deposit|delivery|customer|cloth|cart|carry|batch|apprentice|wooden)/],
  ['Knowledge & records','#91a9ff', /^(know|percep|learn|memory|inspect|event|hist|causal|cohort|checked|continuity|death|final|found|location|route|seen|shown|teller|transmission|witness)/],
  ['Core & utilities','#d2e4ef', /.*/]
]
const nodes = files.map(file => {
  const name = relative(root,file).replaceAll('\\','/').replace(/\.ts$/,'')
  const source = program.getSourceFile(file)
  const links = {}
  function scan(tree, emitted) {
    function visit(node) {
      const spec = node.moduleSpecifier ?? (ts.isImportTypeNode(node) ? node.argument.literal :
        ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword ? node.arguments[0] : null)
      if (spec && ts.isStringLiteral(spec) && spec.text.startsWith('.')) {
        const target = relative(root, resolve(dirname(file),spec.text)).replaceAll('\\','/').replace(/\.[jt]s$/,'')
        const link = links[target] ??= {runtime:false, symbols:[], lines:[]}
        if (emitted) link.runtime = true
        else {
          link.lines.push(tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1)
          const bindings = node.importClause?.namedBindings ?? node.exportClause
          for (const item of bindings?.elements ?? []) link.symbols.push((item.propertyName ?? item.name).text)
          if (node.qualifier) link.symbols.push(node.qualifier.getText(tree))
        }
      }
      ts.forEachChild(node,visit)
    }
    visit(tree)
  }
  scan(source,false)
  program.emit(source, (path,js)=>scan(ts.createSourceFile(path,js,ts.ScriptTarget.Latest),true))
  const exports = source.symbol ? checker.getExportsOfModule(source.symbol).map(s=>s.name) : []
  return {name,group:groups.findIndex(g=>g[2].test(name)),links,exports}
})
const edges = nodes.flatMap(n=>Object.entries(n.links))
for (const [target,link] of edges) {
  if (!nodes.some(n=>n.name===target) || !link.lines.length) throw Error('Unresolved dependency '+target)
}
const rules = program.getSourceFile(resolve(root,'rulesversion.ts')).text.match(/CURRENT_RULES_VERSION\s*=\s*(\d+)/)[1]
const output = process.argv[2] || 'living-world-wiring.html'
if(process.argv[3]==='--atlas'){
  const {atlas}=await import('./wiring.atlas.mjs')
  writeFileSync(output,atlas(nodes,rules,program,files))
}else if(process.argv[3]==='--grouped'){
  const {grouped}=await import('./wiring.groups.mjs')
  writeFileSync(output,grouped(nodes,rules))
}else{
  const data = JSON.stringify({nodes,groups:groups.map(([label,color])=>({label,color})),rules}).replaceAll('<','\\u003c')
  const html = readFileSync(new URL('./wiring.template.html',import.meta.url),'utf8')
  const orbit = process.argv[3] ? '<img alt="Rotating simulation map" src="data:image/webp;base64,' +
    readFileSync(process.argv[3]).toString('base64') + '">' : ''
  writeFileSync(output,html.replace('/*GRAPH*/',()=>data).replace('<!--ORBIT-->',()=>orbit))
}
console.log(output, nodes.length, 'files', edges.length, 'links', edges.filter(([,e])=>e.runtime).length,'emitted')
