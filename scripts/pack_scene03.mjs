// Compress a raw Blender GLB export of scene 03 for the web: node scripts/pack_scene03.mjs <raw.glb> public/models/scene03/heritage-blender.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
const [src, out] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
await doc.transform(dedup(), resample(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, doc);
const r = doc.getRoot();
console.log('anims', r.listAnimations().map(a => a.getName() + ':' + a.listChannels().length), 'materials', r.listMaterials().map(m => m.getName()));
console.log('morph meshes', r.listMeshes().filter(m => m.listPrimitives().some(p => p.listTargets().length)).map(m => m.getName()));
