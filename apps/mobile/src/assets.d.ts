// Metro turns image imports into asset module ids.
declare module '*.png' {
  const asset: number;
  export default asset;
}
declare module '*.webp' {
  const asset: number;
  export default asset;
}
