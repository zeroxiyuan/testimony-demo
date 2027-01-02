import * as THREE from 'three';
import type { TickFn, Vec3 } from '../types.js';
import type { MaterialLibrary } from './materials.js';
import { type TextureLibrary } from './textures.js';
export interface MeshOptions {
    rx?: number;
    ry?: number;
    rz?: number;
    cast?: boolean;
    receive?: boolean;
    parent?: THREE.Object3D;
    name?: string;
}
export interface ShellOptions {
    width: number;
    depth: number;
    height: number;
    wall: THREE.Material;
    floor: THREE.Material;
    ceiling: THREE.Material;
    skirting: THREE.Material;
}
export interface WindowOptions {
    position: Vec3;
    width: number;
    height: number;
    rotationY?: number;
    frame: THREE.Material;
    curtain?: THREE.Material;
    sill?: THREE.Material;
}
export interface ClockOptions {
    position: Vec3;
    radius?: number;
    rotationY?: number;
    /** 当天零点起的秒数；默认 23:42:10。 */
    startSeconds?: number;
}
export interface DustOptions {
    count?: number;
    min: Vec3;
    max: Vec3;
    color?: THREE.ColorRepresentation;
    size?: number;
    opacity?: number;
    seed?: number;
    /** 整团浮尘的慢速旋转，弧度/秒。 */
    spin?: number;
}
export interface SteamOptions {
    position: Vec3;
    count?: number;
    color?: THREE.ColorRepresentation;
    opacity?: number;
    size?: number;
    rise?: number;
    period?: number;
}
/**
 * 场景搭建助手：所有房间共用同一套几何/道具/动态原语。
 * 约定：盒子与圆柱默认投影并接收阴影；墙、地面、天花板接收但不投射。
 */
export declare class StageKit {
    private readonly scene;
    private readonly textures;
    private readonly materials;
    private readonly addTick;
    /** 每增加一个蒸汽发射器就递增，避免多个发射器共用同一个 SpriteMaterial 后互相改写 opacity。 */
    private steamEmitter;
    constructor(scene: THREE.Scene, textures: TextureLibrary, materials: MaterialLibrary, addTick: (fn: TickFn) => void);
    add<T extends THREE.Object3D>(object: T, parent?: THREE.Object3D): T;
    box(size: Vec3, material: THREE.Material, position: Vec3, options?: MeshOptions): THREE.Mesh;
    cylinder(radiusTop: number, radiusBottom: number, height: number, material: THREE.Material, position: Vec3, options?: MeshOptions & {
        segments?: number;
        openEnded?: boolean;
    }): THREE.Mesh;
    sphere(radius: number, material: THREE.Material, position: Vec3, options?: MeshOptions & {
        widthSegments?: number;
        heightSegments?: number;
    }): THREE.Mesh;
    plane(width: number, height: number, material: THREE.Material, position: Vec3, options?: MeshOptions): THREE.Mesh;
    group(position?: Vec3, options?: {
        ry?: number;
        parent?: THREE.Object3D;
        name?: string;
    }): THREE.Group;
    /** 假光晕：加法混合的径向 Sprite，成本远低于后处理 Bloom。 */
    glow(position: Vec3, width: number, height: number, color?: THREE.ColorRepresentation, opacity?: number): THREE.Sprite;
    /** 六面房间外壳 + 踢脚线。前墙也建，确保第一人称 360° 转身不露黑洞。 */
    shell(options: ShellOptions): void;
    /** 夜景窗：夜空贴图（MeshBasic）+ 窗框 + 窗台 + 窗帘 + 冷色假光晕。 */
    windowAt(options: WindowOptions): THREE.Group;
    /** 挂钟：Canvas 钟面 + 金属圈 + 三根真实走字的指针（从 startSeconds 起随场景时间推进）。 */
    clock(options: ClockOptions): THREE.Group;
    /** 浮尘：Points + 柔光贴图，整团绕中心极慢旋转并上下浮动。 */
    dust(options: DustOptions): THREE.Points;
    /** 蒸汽：少量径向 Sprite 从杯口/蒸汽源上升、扩散、明灭。 */
    steam(options: SteamOptions): THREE.Group;
}
