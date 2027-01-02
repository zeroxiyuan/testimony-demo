import * as THREE from 'three';
export interface StandardOptions {
    color?: THREE.ColorRepresentation;
    map?: THREE.Texture | null;
    roughness?: number;
    metalness?: number;
    emissive?: THREE.ColorRepresentation;
    emissiveMap?: THREE.Texture | null;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    flatShading?: boolean;
}
export interface BasicOptions {
    color?: THREE.ColorRepresentation;
    map?: THREE.Texture | null;
    transparent?: boolean;
    opacity?: number;
    alphaTest?: number;
    depthWrite?: boolean;
    depthTest?: boolean;
    side?: THREE.Side;
    toneMapped?: boolean;
    blending?: THREE.Blending;
    visible?: boolean;
}
export interface SpriteOptions {
    map?: THREE.Texture | null;
    color?: THREE.ColorRepresentation;
    opacity?: number;
    transparent?: boolean;
    depthWrite?: boolean;
    blending?: THREE.Blending;
    toneMapped?: boolean;
}
/** 以 key 缓存材质：同一个房间内同名材质只创建一次；切换房间时整库释放。 */
export declare class MaterialLibrary {
    private readonly materials;
    standard(key: string, options?: StandardOptions): THREE.MeshStandardMaterial;
    basic(key: string, options?: BasicOptions): THREE.MeshBasicMaterial;
    sprite(key: string, options?: SpriteOptions): THREE.SpriteMaterial;
    has(key: string): boolean;
    dispose(): void;
}
