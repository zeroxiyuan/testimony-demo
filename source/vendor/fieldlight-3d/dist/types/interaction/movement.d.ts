import type { RoomBounds, RoomObstacle } from '../types.js';
export declare const WALK_RADIUS = 0.28;
export interface PointXZ {
    x: number;
    z: number;
}
/** 行走碰撞：障碍按相机半径外扩；纯函数，便于单测与替换。 */
export declare function collidesWithObstacles(x: number, z: number, obstacles: readonly RoomObstacle[], radius?: number): boolean;
/**
 * 轴分离的移动解算（X、Z 依次尝试）：
 * - 先夹取到房间边界；
 * - 每轴只把步长推进到障碍外扩边界，因此会贴住障碍停下，而不是整步回退；
 * - 某一轴被挡住时另一轴仍可移动，形成沿障碍滑移。
 * 若起点本来就在障碍内（非法状态），目标仍会碰撞时保持原位。
 */
export declare function resolveMove(position: PointXZ, dx: number, dz: number, bounds: RoomBounds, obstacles?: readonly RoomObstacle[], radius?: number): PointXZ;
