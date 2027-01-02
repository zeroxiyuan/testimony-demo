import * as THREE from 'three';
import type { RenderStats } from '../types.js';
import { type QualityProfile, type QualityTier } from './quality.js';
import { type VisualPresetId, type VisualStyle } from './visual.js';
export interface RenderFrameInfo {
    /** 引擎内部累计时间（秒）；setView 会重置。 */
    elapsed: number;
    /** 本帧模拟步长（秒，上限 0.05）。 */
    delta: number;
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
}
export type RenderFrameTask = (frame: RenderFrameInfo) => void;
export interface RendererQualityChange {
    tier: QualityTier;
    previous: QualityTier;
    profile: QualityProfile;
    previousProfile: QualityProfile;
    /** 阴影贴图默认边长是否改变；为 true 时，调用方通常需要按新预算重建带阴影的场景/灯光。 */
    shadowMapSizeChanged: boolean;
}
export interface RendererCallbacks {
    /** setQuality 后同步触发；回调内可 setView()/start() 重建自己的场景。 */
    onQualityChange?: (change: RendererQualityChange) => void;
    onVisualChange?: (preset: VisualPresetId, style: VisualStyle) => void;
    onResize?: (size: {
        width: number;
        height: number;
        aspect: number;
    }) => void;
    /** WebGL 上下文丢失、渲染器/画布已释放后触发；回调返回后渲染器进入等待恢复状态。 */
    onContextLost?: () => void;
    /** 上下文恢复后触发；回调内可 setView()/start() 换用新场景。若回调未启动循环且此前处于运行状态，核心会自动重建渲染器并继续。 */
    onContextRestored?: () => void;
}
export interface RendererOptions {
    /** 画布挂载容器：需要明确宽高（建议 position: relative）。核心会在此容器内管理 canvas。 */
    container: HTMLElement;
    fov?: number;
    /** 画质档：low / medium / high，默认 high。 */
    quality?: QualityTier;
    /** 视觉预设：fieldlight（默认）/ ue4；仅当后期管线真实激活时影响曝光/Bloom/调色。 */
    visual?: VisualPresetId;
    /** 可选：初始场景/相机；也可稍后 setView()。 */
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    /** 画布无障碍标签。 */
    canvasLabel?: string;
    /** 是否让画布可聚焦（tabIndex=0）；第一人称交互层需要，纯展示页面可关闭。 */
    canvasFocusable?: boolean;
    callbacks?: RendererCallbacks;
}
/**
 * FieldlightRenderer —— 通用 Three.js WebGL2 渲染核心。
 * 只负责：画布/渲染器/相机/渲染循环、画质档、后期（Bloom + 按需调色）、尺寸与像素比、
 * 整帧统计、帧任务，以及 WebGL 上下文丢失/恢复。它不知道任何游戏/调查/卷宗/按键逻辑。
 *
 * 场景内容由调用方通过 setView(scene, camera?) 接入；场景资源生命周期可用 FieldlightStage，
 * 也可完全由调用方自行管理。
 */
export declare class FieldlightRenderer {
    readonly container: HTMLElement;
    private readonly callbacks;
    private readonly fov;
    private readonly defaultCamera;
    private readonly contextGuard;
    private readonly frameTasks;
    private renderer;
    private canvas;
    private loseExt;
    private view;
    private post;
    private tier;
    private profile;
    private preset;
    private style;
    private resizeObserver;
    private lastFrameTime;
    private elapsed;
    /** 原始帧间隔 EMA（毫秒），不受模拟 dt 钳制影响。 */
    private frameMsEma;
    private started;
    private contextLost;
    private disposed;
    constructor(options: RendererOptions);
    get quality(): QualityTier;
    get qualityProfile(): QualityProfile;
    get visual(): VisualPresetId;
    get visualStyle(): VisualStyle;
    get domElement(): HTMLCanvasElement | null;
    get scene(): THREE.Scene | null;
    get camera(): THREE.PerspectiveCamera;
    get isRunning(): boolean;
    get isContextLost(): boolean;
    get hasRenderer(): boolean;
    /** 当前是否由着色器暗角负责压暗（调用方应隐藏自己的 CSS 暗角）。 */
    get usesShaderVignette(): boolean;
    /** 加入每帧任务（在场景 ticks 之前/之后由调用方决定顺序）；返回取消函数。 */
    addFrameTask(task: RenderFrameTask): () => void;
    /** 预创建/验证 WebGL 渲染器；失败返回 false，不抛异常。 */
    initialize(): boolean;
    /** 设置当前要渲染的 Scene/Camera；传 null 停止渲染（循环仍可保持运行）。 */
    setView(scene: THREE.Scene | null, camera?: THREE.PerspectiveCamera): void;
    /** 启动渲染循环；WebGL 初始化失败返回 false（调用方可据此回退到 2D/其他视图）。 */
    start(): boolean;
    stop(): void;
    /** 主动渲染一帧（不启动循环）；用于首帧预渲染/离屏验证。 */
    renderOnce(): boolean;
    /** 运行时切换画质档：像素比/后期即时生效，并通知 onQualityChange。 */
    setQuality(tier: QualityTier): void;
    /** 运行时切换视觉预设：按需插入/移除调色通道，并通知 onVisualChange。 */
    setVisual(preset: VisualPresetId): void;
    /** 当前帧统计；尚未创建渲染器时返回 null。 */
    getStats(): RenderStats | null;
    /** 经 WEBGL_lose_context 扩展模拟上下文丢失；不可用返回 false。 */
    loseContext(): boolean;
    /** 请求恢复上下文；仅在 loseContext 之后有意义。 */
    restoreContext(): boolean;
    private ensureRenderer;
    private canvasFocusable;
    private canvasLabel;
    private ensurePost;
    private readonly handleResize;
    private advance;
    private readonly frame;
    private readonly handleContextLost;
    private readonly handleContextRestored;
    private attachLoop;
    dispose(): void;
}
