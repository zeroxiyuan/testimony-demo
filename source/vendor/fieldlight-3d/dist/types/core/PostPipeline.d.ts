import * as THREE from 'three';
import { type VisualStyle } from './visual.js';
export interface PostPipelineOptions {
    /** 渲染目标 MSAA 采样数；0 = 关闭。 */
    samples?: number;
    /** Bloom 强度（默认 0.32，克制的暖光晕）。 */
    bloomStrength?: number;
    /** Bloom 扩散半径（默认 0.55）。 */
    bloomRadius?: number;
    /** Bloom 亮度阈值（线性 HDR，默认 0.85；只让灯芯/光晕等高亮溢出）。 */
    bloomThreshold?: number;
    /** 视觉风格；提供且含非中性参数时在 Bloom 与 OutputPass 之间插入调色通道。 */
    style?: VisualStyle;
}
/**
 * 轻量后期管线：RenderPass → UnrealBloomPass（内部半分辨率 mip 链）→ [调色通道] → OutputPass。
 * HDR 半浮点渲染目标 + 可选 MSAA；色调映射与 sRGB 输出统一由 OutputPass 完成，
 * 因此渲染器自身的 ACES / exposure 设置仍然生效（OutputPass 每帧读取）。
 * 场景按房间重建时调用 setScene()，管线本身跨房间复用；dispose() 释放全部 GPU 资源。
 */
export declare class PostPipeline {
    private readonly composer;
    private readonly renderPass;
    private readonly bloomPass;
    private readonly gradePass;
    private readonly outputPass;
    private gradeTime;
    constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, options?: PostPipelineOptions);
    /** 运行时更新风格：Bloom 三参数即时生效；调色通道存在时同步 uniforms。 */
    applyStyle(style: VisualStyle): void;
    /** 调色通道是否存在（创建时按风格决定；运行时插入需重建管线）。 */
    get hasGrade(): boolean;
    /** 房间切换后把新的 Scene 交给 RenderPass；相机不变。 */
    setScene(scene: THREE.Scene): void;
    setSize(width: number, height: number): void;
    setPixelRatio(pixelRatio: number): void;
    render(dt: number): void;
    dispose(): void;
}
