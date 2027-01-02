import * as THREE from 'three';
import type { Vec3 } from '../types.js';
export interface RigOptions {
    exposure?: number;
    hemisphereSky?: THREE.ColorRepresentation;
    hemisphereGround?: THREE.ColorRepresentation;
    hemisphereIntensity?: number;
    ambientColor?: THREE.ColorRepresentation;
    ambientIntensity?: number;
    /** 阴影贴图默认边长（画质档注入）；builder 显式 shadowMapSize 仍优先。 */
    defaultShadowMapSize?: number;
}
export interface WarmSpotOptions {
    position: Vec3;
    target: Vec3;
    color?: THREE.ColorRepresentation;
    intensity?: number;
    angle?: number;
    penumbra?: number;
    distance?: number;
    decay?: number;
    castShadow?: boolean;
    shadowMapSize?: number;
    /** 灯丝/灯泡的轻微闪烁幅度（0 = 不闪）。 */
    flicker?: number;
}
export interface CoolDirectionalOptions {
    position: Vec3;
    target: Vec3;
    color?: THREE.ColorRepresentation;
    intensity?: number;
    castShadow?: boolean;
    shadowExtent?: number;
    shadowMapSize?: number;
}
export interface FillPointOptions {
    position: Vec3;
    color?: THREE.ColorRepresentation;
    intensity?: number;
    distance?: number;
    decay?: number;
    flicker?: number;
}
/** 灯光三层：一个带阴影的暖主光 + 冷环境/方向光 + 不投影的低强度补光。 */
export declare class LightingRig {
    readonly exposure: number;
    private readonly flickerLights;
    private readonly scene;
    private readonly defaultShadowMapSize;
    constructor(scene: THREE.Scene, options?: RigOptions);
    /** 主投影聚光；默认 1024 阴影贴图、0.68 半影、距离 14m。 */
    addWarmSpot(options: WarmSpotOptions): THREE.SpotLight;
    /** 月光/窗光。投影默认关闭，需要时显式 castShadow: true。 */
    addCoolDirectional(options: CoolDirectionalOptions): THREE.DirectionalLight;
    /** 无阴影点光补亮近景或给某面墙增加色温对比。 */
    addFillPoint(options: FillPointOptions): THREE.PointLight;
    private track;
    /** 每帧调用：±amount 的低频呼吸 + 约 9Hz 的细微灯丝抖动。 */
    update(elapsed: number): void;
}
