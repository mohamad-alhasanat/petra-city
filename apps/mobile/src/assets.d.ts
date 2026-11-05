// Metro turns image imports into asset module ids.
declare module '*.png' {
  const asset: number;
  export default asset;
}
declare module '*.webp' {
  const asset: number;
  export default asset;
}
// The offline map file and its label fonts (task 2.8), bundled by Metro as assets (metro.config.js).
declare module '*.pmtiles' {
  const asset: number;
  export default asset;
}
declare module '*.pbf' {
  const asset: number;
  export default asset;
}
