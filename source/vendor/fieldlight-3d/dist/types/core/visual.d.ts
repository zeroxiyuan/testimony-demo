/**
 * 视觉预设（纯函数，无 DOM/three 依赖，可单测）。
 * 以 UE4 默认电影级观感为参照：ACES Filmic 色调映射、克制 Bloom、
 * 默认 Vignette 强度 0.4、轻微胶片颗粒与冷暖分离色调。
 * 数值是风格化近似，不是 UE4 源码参数的移植。
 */
export type VisualPresetId = 'fieldlight' | 'ue4';
/** 一次视觉风格的完整参数：曝光倍率 + Bloom + 调色通道。 */
export interface VisualStyle {
    /** 场景曝光的倍率（不覆盖 builder 的 setExposure，只在其上缩放）。 */
    exposureScale: number;
    bloomStrength: number;
    bloomRadius: number;
    bloomThreshold: number;
    /** 暗角强度，参照 UE4 默认 0.4；0 = 关闭。 */
    vignetteIntensity: number;
    /** 胶片颗粒强度（线性 HDR，克制）。 */
    grainIntensity: number;
    /** 饱和度倍率，1 = 不变。 */
    saturation: number;
    /** 对比度倍率（围绕 0.5 中灰），1 = 不变。 */
    contrast: number;
    /** 阴影/高光色调偏移（RGB 加性，量级 ≤0.05）。 */
    shadowTint: readonly [number, number, number];
    highlightTint: readonly [number, number, number];
}
/** fieldlight：v0.2.0 的电影感暖调，CSS 暗角、无颗粒通道。 */
export declare const FIELDLIGHT_STYLE: VisualStyle;
/** ue4：参照 UE4 默认后处理观感的风格化预设（ACES + Bloom + Vignette 0.4 + 轻颗粒 + 冷暖分离）。 */
export declare const UE4_STYLE: VisualStyle;
export declare const VISUAL_STYLES: Readonly<Record<VisualPresetId, VisualStyle>>;
export declare const DEFAULT_VISUAL: VisualPresetId;
/** 解析预设 id；非法/缺省回退默认，保证 URL 参数永远安全。 */
export declare function resolveVisual(value: string | null | undefined): VisualPresetId;
/**
 * 调色通道是否需要：Bloom 之外的风格化参数全为中性时跳过该通道，
 * 让 fieldlight 预设保持 v0.2.0 的管线开销。
 */
export declare function gradeNeeded(style: VisualStyle): boolean;
/**
 * 暗角交给谁：后期激活且调色通道存在时用着色器暗角（隐藏 CSS 暗角避免双重压暗）；
 * 其余情况（直渲档、2D 回退）保持 CSS 暗角。
 */
export declare function vignetteUsesShader(postActive: boolean, style: VisualStyle): boolean;
/** 把曝光倍率夹到安全范围并作用于场景曝光（NaN/Inf/负值容忍）。 */
export declare function scaledExposure(base: number, scale: number): number;
/**
 * 风格化曝光倍率是否生效：只有后期管线真实激活时才应用视觉预设的曝光缩放；
 * 直渲档（medium/low）、后期创建失败降级与 2D 回退都必须保持场景自身曝光。
 */
export declare function exposureScaleFor(postActive: boolean, style: VisualStyle): number;
