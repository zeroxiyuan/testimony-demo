/**
 * WebGL 上下文丢失/恢复监听器。
 * 只负责事件接线与 lost 的 preventDefault（保留恢复机会）；
 * 释放/重建策略由引擎决定（丢失→2D 回退，恢复→重建 renderer 与房间）。
 * 事件目标用结构化最小接口，便于无 DOM 环境单测。
 */
export interface ContextEventTarget {
    addEventListener(type: string, listener: (event: Event) => void): void;
    removeEventListener(type: string, listener: (event: Event) => void): void;
}
export interface ContextGuardHooks {
    onLost: () => void;
    onRestored: () => void;
}
export declare class ContextGuard {
    private readonly hooks;
    private target;
    constructor(hooks: ContextGuardHooks);
    private readonly handleLost;
    private readonly handleRestored;
    /** 挂到新画布；自动解除旧画布监听，避免双份回调。 */
    attach(target: ContextEventTarget): void;
    detach(): void;
    dispose(): void;
    get attached(): boolean;
}
