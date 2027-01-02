import * as THREE from 'three';
import type { TickFn, Vec3 } from '../types.js';
export type PortraitSource = 'loading' | 'image' | 'placeholder';
export interface PortraitOptions {
    /** 按顺序尝试的图片地址（建议 png → webp → jpg）；http(s) 下用原生 Image 加载，不设 crossOrigin。 */
    sources: string[];
    /** 平面中心的世界坐标。 */
    position: Vec3;
    /** 平面高度（米），默认 1.44；宽度 = height × 2/3。 */
    height?: number;
    aspect?: number;
    label?: string;
    color?: THREE.ColorRepresentation;
    phase?: number;
    /** 直接显示占位卡（调试/测试）。 */
    forcePlaceholder?: boolean;
    onSourceChange?: (source: PortraitSource) => void;
}
export interface PortraitHooks {
    animate(fn: TickFn): void;
    onDispose(fn: () => void): void;
}
export interface PortraitHandle {
    mesh: THREE.Mesh;
    source(): PortraitSource;
    whenReady: Promise<PortraitSource>;
    dispose(): void;
}
/**
 * 3D 场景中的 2D 透明立绘：PlaneGeometry + MeshBasicMaterial。
 * - 缺图 / file:// / 加载失败 → Canvas 占位卡，零 console.error；
 * - http(s) 下成功 → Image → new THREE.Texture(img)（不走 TextureLoader，避免 crossOrigin 问题）；
 * - 轻呼吸：±2.8mm 起伏 + ±0.16° 摇摆；
 * - depthWrite:false、depthTest:true：由前方 3D 书桌自然遮挡；
 * - 占位贴图与最终贴图都由同一个幂等 cleanup 释放（含 file:// 仍使用占位卡的情况）。
 */
export declare function createPortrait(options: PortraitOptions, hooks: PortraitHooks): PortraitHandle;
