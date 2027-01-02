import * as THREE from 'three';
export type TextureKind = 'plaster' | 'wood' | 'darkwood' | 'floor' | 'brick' | 'paper' | 'fabric' | 'linoleum' | 'night' | 'clock' | 'glow';
export interface TextureOptions {
    rx?: number;
    ry?: number;
    seed?: number;
    size?: number;
}
/** 可复现的伪随机数（32-bit），让程序化贴图在每次构建时完全一致。 */
export declare function mulberry32(seed: number): () => number;
/** 所有程序化 CanvasTexture 的缓存与统一释放点。 */
export declare class TextureLibrary {
    private readonly textures;
    get(kind: TextureKind, options?: TextureOptions): THREE.CanvasTexture;
    /** 临时招牌/标签画布；同样纳入缓存与释放。 */
    canvas(key: string, width: number, height: number, draw: (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void): THREE.CanvasTexture;
    dispose(): void;
}
