import * as THREE from 'three';
import type { RoomBounds, RoomObstacle, RoomSpawn, Vec3 } from '../types.js';
export interface AimControllerOptions {
    canvas: HTMLCanvasElement;
    camera: THREE.PerspectiveCamera;
    /** 引擎根元素：准心百分比写到它的 CSS 变量上（--fl-aim-x / --fl-aim-y）。 */
    root: HTMLElement;
    hitMeshes: THREE.Mesh[];
    bounds: RoomBounds;
    obstacles?: RoomObstacle[];
    spawn: RoomSpawn;
    testMode: boolean;
    /** 可选的触屏方向控制容器；按钮通过 data-fl-move 携带 ArrowUp/Down/Left/Right。 */
    touchControls?: HTMLElement;
    isBlocked: () => boolean;
    onFocus: (id: string | null) => void;
    onActivate: (id: string) => void;
    onPointerLockChange: (locked: boolean) => void;
}
/**
 * 第一人称输入与瞄准：
 * - 点击画面 → 指针锁定（?test=1 禁用，可拖拽环顾）；
 * - 未锁定时准心 = 鼠标在画布内的百分比位置，用 NDC 做 3D 射线；
 * - 每帧最多一次射线检测，只有 focused 变化才回调；
 * - F 触发当前聚焦条目（忽略 repeat、弹层打开时忽略）；
 * - 移动带轴对齐矩形障碍滑移与边界夹取；
 * - 生命周期结束时移除全部监听并退出指针锁定。
 */
export declare class AimController {
    private readonly canvas;
    private readonly camera;
    private readonly root;
    private readonly hitMeshes;
    private readonly bounds;
    private readonly obstacles;
    private readonly spawnY;
    private readonly testMode;
    private readonly touchControls;
    private readonly moveButtons;
    private readonly isBlocked;
    private readonly onFocus;
    private readonly onActivate;
    private readonly onPointerLockChange;
    private readonly raycaster;
    private readonly aim;
    private readonly keys;
    private readonly touchMoveKeys;
    private readonly activeMovePointers;
    private yaw;
    private pitch;
    private px;
    private py;
    private pz;
    private walkPhase;
    private aimX;
    private aimY;
    private aimPctX;
    private aimPctY;
    private focusedId;
    private locked;
    private dragging;
    private lastDragX;
    private lastDragY;
    private lastClientX;
    private lastClientY;
    private touchPointerId;
    private touchDragging;
    private touchStartX;
    private touchStartY;
    private touchLastX;
    private touchLastY;
    private disposed;
    constructor(options: AimControllerOptions);
    get isLocked(): boolean;
    get focused(): string | null;
    getView(): {
        yaw: number;
        pitch: number;
        position: Vec3;
        aspect: number;
        fov: number;
    };
    getCrosshairPercent(): {
        x: number;
        y: number;
    };
    private applyCameraTransform;
    private applyAimCss;
    /** 锁定模式：准心固定屏幕中心；自由模式：把鼠标位置换算为画布内百分比 + NDC。 */
    private applyAimFromClient;
    /** 弹层关闭后让准心回到真实鼠标位置；鼠标在画布外时回到中心。 */
    refreshFreeAim(): void;
    /** 当前绑定失效时把准心居中（例如仅窗口 resize 后想回到初始瞄准点）。 */
    centerAim(): void;
    private syncTouchMoveKeys;
    private cancelTouchGesture;
    cancelInput(): void;
    private requestLock;
    private onPointerDown;
    private onTouchPointerMove;
    private onTouchPointerEnd;
    private onMoveButtonDown;
    private onMoveButtonEnd;
    private onMouseUp;
    private onMouseMove;
    private onPointerLockChangeEvent;
    private onPointerLockError;
    private onBlur;
    private onKeyDown;
    private onKeyUp;
    private move;
    private updateFocus;
    update(dt: number): void;
    dispose(): void;
}
