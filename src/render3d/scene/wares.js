// Props are shared meshes. Only records that change their visible contents rebuild the group.
import * as THREE from 'three';
import { makePile } from './structures.js';
import { clamp } from './util.js';
import { modelPart } from './models.js';

const special = {
  egg: 'eggs', dried_fish: 'fish', smoked_fish: 'fish',
  blanket: 'cloth', garment: 'cloth', bedding: 'cloth', gloves: 'cloth',
  hammer: 'tool', pick: 'tool', hoe: 'tool', stock_feed: 'hay',
};
const direct = new Set('planks bricks iron charcoal ore clay bread berries fruit fish cheese milk beer flour hay wool basket'.split(' '));

function bundle(item) {
  if (/wood|plank|handle|offcut|cutting/.test(item)) return 'logs';
  if (/stone|ore|iron|charcoal|clay|brick/.test(item)) return 'stones';
  if (/water|beer|milk|jar/.test(item)) return 'jug';
  if (/hide|leather|meat|pork|bacon|fat/.test(item)) return 'hide';
  return 'sack';
}

export function makeWares(kind, e, level) {
  const group = new THREE.Group();
  function add(name, x = 0, y = 0, z = 0) {
    const mesh = modelPart('wares', level, name).clone();
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  function cargo(item, x, y, z, scale = 1) {
    const name = bundle(item);
    const specific = direct.has(item) ? item : special[item];
    const template = specific && modelPart('supplies', level, specific);
    const mesh = template ? template.clone() : add(name, x, y, z);
    if (template) {
      mesh.position.set(x, y, z);
      group.add(mesh);
    }
    mesh.scale.setScalar(scale);
    if (kind === 'cart') mesh.scale.y *= 1.35;
    if (!template && name === 'hide') mesh.scale.multiply(new THREE.Vector3(.46, .8, .6));
    return mesh;
  }
  if (kind === 'plot') {
    // Reverse the planting pattern on alternate plots without moving roots out of furrows.
    if (e.id % 2) group.rotation.y = Math.PI;
    add('soil');
    const rows = e.state === 'tilling' ? Math.max(1, Math.round(e.progress * 4)) : 4;
    for (let i = 0; i < rows; i++) add('ridge', 0, 0, -.32 + i * .215);
    if (e.state === 'ripe') add('ripe', 0, .07);
    if (e.state === 'growing') add('shoots', 0, .07).scale.y = .2 + .8 * clamp(e.progress, .08, 1);
  } else if (kind === 'site') {
    const w = e.w * .86, d = e.h * .86;
    const progress = e.workTotal ? clamp(e.work / e.workTotal, 0, 1) : 0;
    const h = .04 + .55 * progress;
    const frame = modelPart('supplies', level, 'frame');
    function rail(x, y, z, dx, dy, dz) {
      const beam = frame.clone();
      beam.position.set(x+dx/2, y+dy/2, z+dz/2);
      beam.scale.x = Math.hypot(dx, dy, dz);
      beam.rotation.set(0, -Math.atan2(dz,dx), Math.atan2(dy,Math.hypot(dx,dz)), 'YXZ');
      group.add(beam);
    }
    const open = ['paddock','timber_yard','food_rack','quarry'].includes(e.type);
    const round = ['well','kiln','fire'].includes(e.type);
    const pitched = ['house','hut','storehouse','hall','barn','bakery','granary','mill','smithy','brewery','chicken_cage'].includes(e.type);
    const a = w*.4, b = d*.4;
    add('soil').scale.set(w, .65, d);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) add('stake', side*w/2, 0, end*d/2);
    }
    // Work already consumed is represented by the rising structure. Only unspent deliveries sit outside.
    if (round && frame) {
      const radius = Math.min(a,b)*.84;
      const count = Math.ceil(progress * 4 * (e.type === 'fire' ? 1 : e.type === 'well' ? 2 : 4));
      for (let i=0; i<count; i++) {
        const course = modelPart('supplies', level, 'course').clone();
        const row = Math.floor(i/4);
        course.position.y = .03 + .09*row;
        course.rotation.y = (i + row/12)*Math.PI/2;
        course.scale.set(radius/.36, 1, radius/.36);
        group.add(course);
      }
    } else if (open && frame) {
      for (const side of [-1,1]) {
        if (progress > .12) {
          rail(side*a,0,-b,0,.61,0);
          rail(side*a,0,b,0,.61,0);
          if (progress > .35 || side < 0) rail(side*a,.24,-b,0,0,2*b);
        }
        if (progress > .55) rail(side*a,.47,-b,0,0,2*b);
      }
      if (progress > .35) rail(-a,.24,-b,2*a,0,0);
    } else if (progress > 0) {
      for (const side of [-1, 1]) {
        const wall = add('wall', side*a);
        wall.rotation.y = Math.PI/2;
        wall.scale.set(2*b, side > 0 ? .8*h : h, 1);
      }
      add('wall', 0, 0, -b).scale.set(w*.86, h, 1);
      add('wall', -w*.26, 0, b).scale.set(w*.34, h*.6, 1);
      if (frame && pitched && !e.upgradeOf && progress >= .25) {
        const top = .47 + progress*.19, rise = Math.min(.46,.48*a);
        for (const x of [-a,a]) {
          for (const z of [-b,b]) rail(x,0,z,0,top,0);
          if (progress >= .45) rail(x,top,-b,0,0,2*b);
        }
        if (progress >= .55) {
          const bays = progress >= .85 ? 4 : progress >= .7 ? 2 : 1;
          for (let i=0; i<bays; i++) {
            const z = -b + i*2*b/Math.max(1,bays-1);
            rail(-a,top,z,2*a,0,0);
            for (const side of [-1,1]) rail(side*a,top,z,-side*a,rise,0);
          }
          if (bays > 1) rail(0,top+rise,-b,0,0,2*b);
        }
      }
    }
    let n = 0;
    for (const [item, count] of Object.entries(e.delivered)) {
      for (let i = 0; i < Math.min(5, Math.ceil(count/2)) && n < 12; i++, n++) {
        cargo(item, (n%4 - 1.5)*.153, .032 + Math.floor(n/8)*.105, Math.floor(n/4)%2*.16, .65);
      }
    }
  } else if (kind === 'grave') add('grave');
  else {
    const cart = kind === 'cart', goods = cart ? e.load : e.items;
    if (cart) add('cart');
    if (e.carcass) add('hide');
    const items = Object.keys(goods).filter(k => goods[k] > 0).slice(0, cart ? 4 : 5);
    if (!cart && !items.length && !e.carcass) return makePile(e);
    items.forEach((item, i) => {
      if (cart) cargo(item, (i%2 - .5)*.206, .181, (Math.floor(i/2) - .5)*.145, .82);
      else {
        const a = i * Math.PI * 2 / items.length;
        const r = e.carcass ? .32 : items.length > 1 ? .19 : 0;
        cargo(item, r*Math.cos(a), 0, r*Math.sin(a)).rotation.y = -a;
      }
    });
  }
  group.traverse(o => { o.userData.entity = e.id; });
  return group;
}
