/**
 * 画质档位：像素比上限、阴影贴图分辨率、后期管线开关与 MSAA 采样数。
 * 纯函数，不依赖 DOM / three，便于单测与宿主注入。
 *
 * - low：像素比 ≤1、阴影 512、无后期、无 MSAA；面向低性能设备与软件渲染。
 * - medium：像素比 ≤1.75、阴影 1024、无后期；与 v0.1.x 的直渲画面一致。
 * - high：在 medium 之上开启 Bloom + OutputPass 后期，渲染目标带 MSAA。
 */
export type QualityTier = 'low' | 'medium' | 'high';
export interface QualityProfile {
    tier: QualityTier;
    /** 像素比上限；实际取 min(devicePixelRatio, 上限)。 */
    maxPixelRatio: number;
    /** 主投影灯默认阴影贴图边长（builder 显式指定时仍优先）。 */
    shadowMapSize: number;
    /** 是否启用 EffectComposer 后期管线。 */
    post: boolean;
    /** 后期渲染目标 MSAA 采样数（仅 post=true 时生效）。 */
    postSamples: number;
}
export declare const QUALITY_PROFILES: Readonly<Record<QualityTier, QualityProfile>>;
/** 未显式指定画质时的默认档位：完整氛围（Bloom 开启）。 */
export declare const DEFAULT_QUALITY: QualityTier;
/** 解析外部输入（URL 参数 / EngineOptions）；非法值回退默认档。 */
export declare function resolveQuality(value: string | null | undefined): QualityTier;
/** 实际像素比：设备像素比夹到档位上限，且至少为 1。 */
export declare function effectivePixelRatio(devicePixelRatio: number, profile: QualityProfile): number;
