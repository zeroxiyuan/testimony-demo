import type { DebugApi, EngineMode, EngineOptions, Snapshot } from '../types.js';
import { FieldlightRenderer } from './FieldlightRenderer.js';
import { InvestigationStore } from '../state/InvestigationStore.js';
/**
 * InvestigationEngine —— 构建在 FieldlightRenderer + FieldlightStage 之上的可选调查交互层。
 * 它只负责：状态仓库、房间内容装配、准心/射线/F 键交互、提示/弹层 HUD、2D 卷宗回退与调试接口。
 * 渲染器/画质/后期/上下文丢失恢复等通用能力全部委托给 FieldlightRenderer；
 * 通用渲染场景（无调查/卷宗/F 键）应直接使用 FieldlightRenderer + FieldlightStage。
 */
export declare class InvestigationEngine {
    readonly store: InvestigationStore;
    readonly root: HTMLElement;
    readonly assetBase: string;
    private readonly rooms;
    private readonly roomMap;
    private readonly callbacks;
    private readonly testMode;
    private readonly fov;
    private readonly renderer;
    private glAvailable;
    private mode;
    private disposed;
    private active;
    private controller;
    private lastModalId;
    /** 本次回退是否由上下文丢失触发（用于自动回 3D 与瞬时提示文案）。 */
    private contextAutoFallback;
    private readonly vignetteEl;
    private readonly fallbackEl;
    private readonly crosshairEl;
    private readonly promptEl;
    private readonly touchControlsEl;
    private readonly modalEl;
    private readonly modalCardEl;
    private readonly modalKickerEl;
    private readonly modalTitleEl;
    private readonly modalBodyEl;
    private readonly modalMetaEl;
    private readonly modalCloseEl;
    private readonly coarseQuery;
    constructor(options: EngineOptions);
    private validateRooms;
    private onPromptClick;
    private onFallbackClick;
    private onModalClick;
    private onDocumentKey;
    private readonly onRendererFrame;
    private readonly onRendererQualityChange;
    private readonly onRendererVisualChange;
    private readonly onRendererContextLost;
    private readonly onRendererContextRestored;
    private disposeActiveRoom;
    private buildCurrentRoom;
    /** 渲染器不可用或房间 builder 抛错：停循环、清资源、切回 2D 卷宗，绝不白屏。 */
    private failToFallback;
    private onStoreChange;
    private syncFieldState;
    private currentRoom;
    private currentModalEntry;
    private coarse;
    /** CSS 暗角与着色器暗角互斥：后期+调色激活时隐藏 CSS，其余情况保留。 */
    private syncVignette;
    private syncUi;
    private renderFallback;
    switchRoom(roomId: string): void;
    setMode(mode: EngineMode): void;
    /** 运行时切换画质档：委托给 FieldlightRenderer；阴影边长变化时由回调重建当前场景。 */
    setQuality(tier: Parameters<FieldlightRenderer['setQuality']>[0]): void;
    /** 运行时切换视觉预设：委托给 FieldlightRenderer，onVisualChange 回调同步暗角归属与订阅者。 */
    setVisual(preset: Parameters<FieldlightRenderer['setVisual']>[0]): void;
    /** 打开条目：先退出指针锁定、停掉移动键，再写入状态并聚焦关闭按钮。 */
    openEntry(id: string): void;
    closeModal(): void;
    /** 清空当前会话的已阅进度，并安全关闭弹层、释放输入。 */
    resetProgress(): void;
    getSnapshot(): Snapshot;
    private notify;
    getDebugApi(): DebugApi;
    dispose(): void;
}
