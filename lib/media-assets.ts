export type ImageAsset = string | { src: string };

export function resolveAssetSrc(asset: ImageAsset): string {
  return typeof asset === "string" ? asset : asset.src;
}
