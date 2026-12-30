// Props are shared meshes. Only records that change their visible contents rebuild the group.
import * as THREE from 'three';
import { makePile } from './structures.js';
import { clamp } from './util.js';
import { modelPart } from './models.js';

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
    const mesh = add(name, x, y, z);
    mesh.scale.setScalar(scale);
    if (kind === 'cart') mesh.scale.y *= 1.35;
    if (name === 'hide') mesh.scale.multiply(new THREE.Vector3(.46, .8, .6));
    return mesh;
  }
  if (kind === 'plot') {
    add('soil');
    const rows = e.state === 'tilling' ? Math.max(1, Math.round(e.progress * 4)) : 4;
    for (let i = 0; i < rows; i++) add('ridge', 0, 0, -.32 + i * .215);
    if (e.state === 'ripe') add('ripe', 0, .07);
    if (e.state === 'growing') add('shoots', 0, .07).scale.y = .2 + .8 * clamp(e.progress, .08, 1);
  } else if (kind === 'site') {
    const w = e.w * .86, d = e.h * .86;
    const h = .04 + .55 * (e.workTotal ? clamp(e.work / e.workTotal, 0, 1) : 0);
    add('soil').scale.set(w, .65, d);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) add('stake', side*w/2, 0, end*d/2);
      const wall = add('wall', side*w*.4);
      wall.rotation.y = Math.PI/2;
      wall.scale.set(d*.8, side > 0 ? .8*h : h, 1);
    }
    add('wall', 0, 0, -d*.4).scale.set(w*.86, h, 1);
    add('wall', -w*.26, 0, d*.4).scale.set(w*.34, h*.6, 1);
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
