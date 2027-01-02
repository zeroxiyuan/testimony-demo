import * as THREE from 'three';
/** 缺图 / file:// / 加载失败时的 2:3 占位卡；CanvasTexture，完全避开跨域上传问题。 */
export declare function createPlaceholderTexture(label?: string): THREE.CanvasTexture;
