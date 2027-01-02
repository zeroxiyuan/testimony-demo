import type * as THREE from 'three';
import type { MaterialLibrary } from './world/materials.js';
import type { TextureLibrary } from './world/textures.js';
import type { StageKit } from './world/stage.js';
import type { LightingRig } from './lighting/rig.js';
import type { QualityTier } from './core/quality.js';
import type { VisualPresetId } from './core/visual.js';
export declare const ENGINE_VERSION = "0.7.0";
export type Vec3 = [number, number, number];
export type InteractionKind = 'look' | 'survey';
export type EntryStatus = 'unseen' | 'looked' | 'surveyed';
export type EngineMode = '3d' | 'fallback';
/** 一条可调查实体：碰撞盒 + 3D 标记 + 弹层内容。坐标全部是世界坐标（米）。 */
export interface InteractionDefinition {
    id: string;
    kind: InteractionKind;
    /** 短名，用于“F · 看 · 窗边”这类提示。 */
    label: string;
    /** 弹层标题。 */
    title: string;
    kicker?: string;
    /** 正文，空行分段。 */
    body: string;
    meta?: string[];
    /** 碰撞盒中心。 */
    center: Vec3;
    /** 碰撞盒尺寸 [宽, 高, 深]。 */
    size: Vec3;
    /** 金色标记位置；缺省放在碰撞盒朝向 +Z 的前方。 */
    marker?: Vec3;
    markerScale?: number;
}
export interface RoomBounds {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
}
/** 可行走区域内的矩形障碍；引擎自动加相机半径。 */
export interface RoomObstacle {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
}
export interface RoomSpawn {
    position: Vec3;
    yaw: number;
    pitch: number;
}
export type TickFn = (elapsed: number, dt: number) => void;
export interface RoomBuildContext {
    scene: THREE.Scene;
    /** 引擎根元素；builder 可写 dataset（如 data-portrait-source）供调试接口读取。 */
    root?: HTMLElement;
    textures: TextureLibrary;
    materials: MaterialLibrary;
    lighting: LightingRig;
    stage: StageKit;
    add<T extends THREE.Object3D>(object: T): T;
    animate(fn: TickFn): void;
    onDispose(fn: () => void): void;
    setExposure(value: number): void;
}
export interface RoomDefinition {
    id: string;
    name: string;
    subtitle?: string;
    /** 2D 回退视图中的一句话导览。 */
    overview: string;
    spawn: RoomSpawn;
    bounds: RoomBounds;
    obstacles?: RoomObstacle[];
    build(ctx: RoomBuildContext): void;
    interactables: InteractionDefinition[];
}
export interface RoomSummary {
    id: string;
    name: string;
    subtitle?: string;
    current: boolean;
    done: number;
    total: number;
}
export interface Snapshot {
    mode: EngineMode;
    roomId: string;
    roomName: string;
    rooms: RoomSummary[];
    entries: Record<string, EntryStatus>;
    seenCount: number;
    totalCount: number;
    focusedId: string | null;
    modalId: string | null;
    pointerLocked: boolean;
    webgl2: boolean;
}
export interface EngineCallbacks {
    onSnapshot?: (snapshot: Snapshot) => void;
    onOpenEntry?: (entry: InteractionDefinition, room: RoomDefinition) => void;
    onCloseEntry?: (entry: InteractionDefinition, room: RoomDefinition) => void;
    /** WebGL 上下文丢失、已回退 2D 卷宗后触发（进度保留）。 */
    onContextLost?: () => void;
    /** WebGL 上下文恢复后触发；若回退由丢失触发，引擎已自动切回 3D。 */
    onContextRestored?: () => void;
}
export interface EngineOptions {
    /** 引擎挂载容器；其尺寸决定渲染画布大小。 */
    container: HTMLElement;
    rooms: RoomDefinition[];
    initialRoom?: string;
    fov?: number;
    /** 禁用指针锁定、保留拖拽环顾，供自动化测试使用。 */
    testMode?: boolean;
    /** 即使硬件支持 WebGL2 也从 2D 回退视图启动。 */
    forceFallback?: boolean;
    /** 例如 './assets'；立绘等资源由房间 builder 自己拼接路径。 */
    assetBase?: string;
    /** 可选：用 sessionStorage 恢复已阅进度；只持久化 seen，不保存弹层、聚焦或指针锁定。 */
    storageKey?: string;
    /** 画质档：low/medium/high，默认 high（Bloom 后期开启）；非法值按 high 处理。 */
    quality?: QualityTier;
    /** 视觉预设：fieldlight（默认，v0.2.0 电影感）/ ue4（UE4 默认观感风格化）；非法值按 fieldlight。 */
    visual?: VisualPresetId;
    callbacks?: EngineCallbacks;
}
export interface ProjectedPoint {
    x: number;
    y: number;
    ndcZ: number;
    onScreen: boolean;
}
/** 渲染统计与性能基线数据；calls/triangles 为最近一帧（含全部后期通道）的累计值。 */
export interface RenderStats {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    /** 近期平均帧率（未钳制的真实帧间隔；首帧前为 null）。 */
    fps: number | null;
    /** 近期平均帧间隔毫秒（真实值，不受 dt 钳制影响；首帧前为 null）。 */
    frameMs: number | null;
    /** 当前实际像素比。 */
    pixelRatio: number;
    /** 当前有效的场景曝光（含仅在后期激活时生效的视觉预设曝光倍率）。 */
    exposure: number;
    /** 当前画质档。 */
    quality: QualityTier;
    /** 后期管线是否处于激活状态。 */
    post: boolean;
    /** 当前视觉预设。 */
    visual: VisualPresetId;
    /** 调色通道（暗角/颗粒/色调）是否随后期激活。 */
    grade: boolean;
}
export interface DebugApi {
    version: string;
    rooms: () => Array<{
        id: string;
        name: string;
        done: number;
        total: number;
    }>;
    room: () => string;
    focused: () => string | null;
    entries: () => Array<{
        id: string;
        kind: InteractionKind;
        label: string;
        seen: boolean;
        marker: Vec3;
        center: Vec3;
    }>;
    screen: (id: string) => ProjectedPoint | null;
    crosshair: () => {
        x: number;
        y: number;
    };
    camera: () => {
        yaw: number;
        pitch: number;
        position: Vec3;
        aspect: number;
        fov: number;
    } | null;
    state: () => Snapshot;
    renderInfo: () => RenderStats | null;
    /** 运行时切换画质档（像素比/阴影/后期即时生效；重建当前房间 Scene，保留已阅进度）。 */
    setQuality: (tier: QualityTier) => void;
    /** 运行时切换视觉预设（曝光/Bloom/调色即时生效；不重建房间，保留进度）。 */
    setVisual: (preset: VisualPresetId) => void;
    /** 模拟 WebGL 上下文丢失（WEBGL_lose_context）；扩展不可用返回 false。 */
    loseContext: () => boolean;
    /** 请求恢复上下文；扩展不可用返回 false。 */
    restoreContext: () => boolean;
    portraitSource: () => string;
    open: (id: string) => void;
    close: () => void;
}
