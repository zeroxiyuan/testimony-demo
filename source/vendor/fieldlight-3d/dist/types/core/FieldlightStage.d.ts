import * as THREE from 'three';
import type { RoomBuildContext, TickFn } from '../types.js';
import { TextureLibrary } from '../world/textures.js';
import { MaterialLibrary } from '../world/materials.js';
import { LightingRig, type RigOptions } from '../lighting/rig.js';
import { StageKit } from '../world/stage.js';
export interface StageOptions {
    /** 可选 DOM 根（某些 builder 会把调试信息写进 dataset）；纯渲染场景可省略。 */
    root?: HTMLElement;
    /** 主投影灯默认阴影边长；由 FieldlightRenderer.qualityProfile.shadowMapSize 传入。 */
    shadowMapSize?: number;
    /** 场景背景色；传 null 表示不设置背景。 */
    background?: THREE.ColorRepresentation | null;
    fogColor?: THREE.ColorRepresentation;
    /** 指数雾密度；传 0 关闭雾。 */
    fogDensity?: number;
    exposure?: number;
    /** 透传给 LightingRig 的额外选项（ambient/hemisphere 等）。 */
    lighting?: RigOptions;
}
/**
 * FieldlightStage —— 一个可渲染场景的资源与生命周期容器（通用，不依赖调查/交互层）。
 * 组合：THREE.Scene + TextureLibrary + MaterialLibrary + LightingRig + StageKit + ticks/disposers。
 * 它实现 RoomBuildContext，因此调查层的房间 builder 可以直接以 stage 为 ctx；
 * 纯渲染用法也可以直接 stage.add(new Mesh(...)) / stage.stage.* / stage.lighting.*。
 */
export declare class FieldlightStage implements RoomBuildContext {
    readonly scene: THREE.Scene;
    readonly textures: TextureLibrary;
    readonly materials: MaterialLibrary;
    readonly lighting: LightingRig;
    readonly stage: StageKit;
    readonly root?: HTMLElement;
    private ticks;
    private disposers;
    private disposed;
    constructor(options?: StageOptions);
    add: <T extends THREE.Object3D>(object: T) => T;
    animate: (fn: TickFn) => void;
    onDispose: (fn: () => void) => void;
    setExposure: (value: number) => void;
    /** 每帧更新：先执行场景/动画 ticks，再执行灯光闪烁。 */
    update(elapsed: number, dt: number): void;
    /** 释放场景 GPU 资源、外部 disposer、贴图与材质库；幂等。 */
    dispose(): void;
}
