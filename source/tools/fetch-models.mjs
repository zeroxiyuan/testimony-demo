import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ids = [
  'vintage_cabinet_01',
  'wooden_table_02',
  'vintage_oil_lamp',
  'wooden_bucket_02',
  'covered_car',
  'old_tyre',
  'cement_bag',
  'wooden_crate_01',
  'binder_notebook',
  'book_encyclopedia_set_01',
  'Lantern_01',
  'hand_truck',
  'vintage_wooden_drawer_01',
  'painted_wooden_chair_02',
  'crowbar_01',
];
const outRoot = path.resolve('external/models');
await mkdir(outRoot, { recursive: true });
for (const id of ids) {
  const res = await fetch(`https://api.polyhaven.com/files/${id}`);
  if (!res.ok) { console.log('skip', id, res.status); continue; }
  const files = await res.json();
  const gltf = files.gltf?.['1k']?.gltf;
  if (!gltf) { console.log('no gltf', id); continue; }
  const dir = path.join(outRoot, id);
  await mkdir(dir, { recursive: true });
  const items = [[path.basename(new URL(gltf.url).pathname), gltf.url], ...Object.entries(gltf.include || {}).map(([rel, v]) => [rel, v.url])];
  for (const [rel, url] of items) {
    const target = path.join(dir, rel);
    await mkdir(path.dirname(target), { recursive: true });
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${id} ${rel} ${r.status}`);
    await writeFile(target, Buffer.from(await r.arrayBuffer()));
  }
  await writeFile(path.join(dir, 'MANIFEST.json'), JSON.stringify({ id, source: `https://polyhaven.com/a/${id}`, license: 'CC0', files: items.map(([rel, url]) => ({ rel, url })) }, null, 2));
  console.log('fetched', id, items.length);
}
