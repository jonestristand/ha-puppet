export interface Viewport {
  width: number;
  height: number;
}

export interface RequestParams {
  pagePath: string;
  viewport: Viewport;
  extraWait?: number;
  einkColors?: number;
  invert: boolean;
  zoom: number;
  format: 'png' | 'jpeg' | 'webp';
  rotate?: 90 | 180 | 270;
  lang?: string;
  theme?: string;
  dark: boolean;
}

export interface NavigateResult {
  time: number;
}

export interface ScreenshotResult {
  image: Uint8Array;
  time: number;
}

export type ImageFormat = 'png' | 'jpeg' | 'webp';
