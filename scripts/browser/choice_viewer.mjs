// Local inspection only. Serve only the recorder's named example saves.
import { createServer } from 'vite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
const files = readdirSync(out).filter(f => f.startsWith('on-')).map(f => f.slice(3));
const allowed = files.filter(f => /^(like|dislike|boredom|protected)-\d+\.save\.json$/.test(f));
const server = await createServer({
  server: { host:'127.0.0.1', port:5387, strictPort:true },
  plugins: [{
    name:'saved-choice',
    configureServer(server) {
      server.middlewares.use('/choice', (req,res) => {
        const file = req.url.slice(1);
        if (!allowed.includes(file)) { res.statusCode = 404; return res.end(); }
        res.setHeader('Content-Type','application/json');
        res.end(readFileSync(join(out,'on-' + file)));
      });
    },
    transform(code,id) {
      if (!id.endsWith('/src/main.ts')) return;
      return code + `
        game.setPlaying(false);
        const example = new URLSearchParams(location.search).get('example');
        if (example) {
          const {deserializeWorld} = await import('/src/app/save.ts');
          const state = deserializeWorld(await (await fetch('/choice/' + example)).text());
          game.restoreWorld(state,state.settings);
          game.focusEntity(Number(example.split('-')[1].split('.')[0]));
        }
      `;
    },
  }],
});
await server.listen();
for (const file of allowed) console.log('http://127.0.0.1:5387/?people=2&example=' + file);
