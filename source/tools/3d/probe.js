import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ids = ['vintage_cabinet_01','wooden_table_02','vintage_oil_lamp','wooden_bucket_02','covered_car','old_tyre','cement_bag','wooden_crate_01','binder_notebook','book_encyclopedia_set_01','Lantern_01','hand_truck','vintage_wooden_drawer_01'];
const loader = new GLTFLoader();
const out = {};
for (const id of ids) {
  try {
    const gltf = await loader.loadAsync(`/external/models/${id}/${id}_1k.gltf`);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const names = [];
    gltf.scene.traverse(o => { if (o.isMesh) names.push(o.name); });
    out[id] = { size: [size.x, size.y, size.z].map(n => +n.toFixed(2)), center: [center.x, center.y, center.z].map(n => +n.toFixed(2)), meshes: names.slice(0, 8) };
  } catch (e) { out[id] = { error: e.message }; }
}
document.title = 'done';
window.__probe = out;
