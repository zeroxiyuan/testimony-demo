import * as THREE from 'three';
import type { InteractionDefinition, Vec3 } from '../types.js';
export declare function markerPosition(def: InteractionDefinition): Vec3;
/**
 * 3D 交互实体三件套（每个条目）：
 *  1. 不可见碰撞盒（材质 visible:false，但仍是真实体积，供 Raycaster 命中）；
 *  2. 世界中的金色八面体 + 圆环标记（完成后转青绿）；
 *  3. 瞄准时出现的 3D 括号框（LineSegments，depthTest:false，始终压在物体之上）。
 * 注意：不能把碰撞盒 mesh.visible 设为 false——Raycaster 会跳过不可见对象。
 */
export declare class InteractableField {
    readonly group: THREE.Group<THREE.Object3DEventMap>;
    readonly hitMeshes: THREE.Mesh[];
    private readonly runtimes;
    private readonly goldMarker;
    private readonly tealMarker;
    private readonly goldLine;
    private readonly tealLine;
    private readonly hitMaterial;
    private focusedId;
    constructor(definitions: InteractionDefinition[]);
    private add;
    /** 与状态仓库同步“已读/已查”；完成后标记转青绿、缩到 0.86 并放慢旋转。 */
    setDone(id: string, done: boolean): void;
    setFocused(id: string | null, modalOpen: boolean): void;
    update(elapsed: number): void;
    getFocusedId(): string | null;
    getDefinition(id: string): InteractionDefinition | null;
}
