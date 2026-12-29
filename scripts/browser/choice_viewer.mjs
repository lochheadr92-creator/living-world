// Local inspection only. Serve only the recorder's named example saves.
import { createServer } from 'vite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
const names = readdirSync(out);
const files = names.filter(f => f.startsWith('on-')).map(f => f.slice(3));
const allowed = files.filter(f => /^(like|dislike|boredom|protected)-\d+\.save\.json$/.test(f));
const stage2 = /^0[123]-on-(company|quiet|break|sharing|curiosity|sociability|generosity|caution|diligence|combined|guard|protected)-\d+(-\d+)?\.save\.json$/;
allowed.push(...names.filter(f=>stage2.test(f)));
const port = process.argv[3] ? Number(process.argv[3]) : names.some(f=>/^0[123]-on-(company|quiet|break|sharing)-/.test(f)) ? 5393 : names.some(f=>stage2.test(f)) ? 5392 : 5387;
const server = await createServer({
  server: { host:'127.0.0.1', port, strictPort:true },
  plugins: [{
    name:'saved-choice',
    configureServer(server) {
      server.middlewares.use('/choice', (req,res) => {
        const file = req.url.slice(1);
        if (!allowed.includes(file) && !(stage2.test(file) && readdirSync(out).includes(file))) { res.statusCode = 404; return res.end(); }
        res.setHeader('Content-Type','application/json');
        res.end(readFileSync(join(out,stage2.test(file) ? file : 'on-' + file)));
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
          const id = example.split('-')[example.includes('-on-') ? 3 : 1];
          game.focusEntity(Number(id.split('.')[0]));
          if (example.includes('-on-')) {
            // Only the local viewer opens the ordinary card. Wait for the restored selection to render.
            let frames=0;
            function showReason() {
              const button=document.querySelector('[aria-controls="lw-sec-person-details"]');
              const doing=document.querySelector('.insp-person .q-doing');
              if (button && doing && doing.querySelector('.qa-a')?.textContent) {
                if (button.getAttribute('aria-expanded')==='false') button.click();
                requestAnimationFrame(()=>doing.scrollIntoView({block:'start'}));
              } else if (++frames<180) requestAnimationFrame(showReason);
            }
            requestAnimationFrame(()=>requestAnimationFrame(showReason));
          }
        }
      `;
    },
  }],
});
await server.listen();
for (const file of allowed) console.log('http://127.0.0.1:'+port+'/?people=2&example=' + file);
