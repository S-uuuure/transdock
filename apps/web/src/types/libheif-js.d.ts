declare module 'libheif-js/wasm-bundle' {
  export interface HeifDisplayData {
    data: Uint8ClampedArray;
    width: number;
    height: number;
  }

  export interface HeifImage {
    get_width(): number;
    get_height(): number;
    display(
      imageData: { data: Uint8ClampedArray; width: number; height: number },
      callback: (displayData: HeifDisplayData | null) => void
    ): void;
    free?: () => void;
  }

  export class HeifDecoder {
    decode(data: ArrayBuffer | Uint8Array): HeifImage[];
  }

  const libheifDefault: {
    HeifDecoder: typeof HeifDecoder;
  };
  export default libheifDefault;
}
