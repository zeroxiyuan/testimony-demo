export type EngineMode = '3d' | 'fallback';
export interface StoreOptions {
    /** 传入后使用 sessionStorage 记住已阅条目（刷新不丢进度）。 */
    storageKey?: string;
}
/** 引擎唯一事实来源：当前房间、已阅条目、准星聚焦、弹层与输入模式。 */
export declare class InvestigationStore {
    private readonly seen;
    private readonly listeners;
    private readonly storageKey?;
    private currentRoom;
    private focused;
    private modal;
    private locked;
    private currentMode;
    constructor(initialRoomId: string, options?: StoreOptions);
    subscribe(listener: () => void): () => void;
    private emit;
    private restore;
    private persist;
    get currentRoomId(): string;
    get mode(): EngineMode;
    get focusedId(): string | null;
    get modalId(): string | null;
    get pointerLocked(): boolean;
    isSeen(id: string): boolean;
    seenCount(): number;
    setRoom(id: string): void;
    setMode(mode: EngineMode): void;
    setFocused(id: string | null): void;
    setPointerLocked(locked: boolean): void;
    /** 打开条目即视为“已看/已查”；聚焦与弹层互斥。 */
    openEntry(id: string): void;
    closeModal(): void;
    /** 清空已阅进度与瞬态交互状态；保留当前房间和显示模式。 */
    resetProgress(): void;
    /** 向后兼容既有测试/调用方。 */
    resetForTest(): void;
    /** 引擎销毁时清空订阅者，防止遗留回调触碰已释放的 DOM/Scene。 */
    dispose(): void;
}
