declare module "*.webp" {
  const image: {
    src: string;
    height: number;
    width: number;
    blurDataURL?: string;
    blurWidth?: number;
    blurHeight?: number;
  };
  export default image;
}

declare module "*.png" {
  const image: {
    src: string;
    height: number;
    width: number;
  };
  export default image;
}
