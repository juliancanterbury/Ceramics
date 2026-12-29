declare module 'occt-import-js' {
  interface OcctMesh { attributes: { position: { array: number[] } }; index: { array: number[] } }
  interface Occt { ReadStepFile(content: Uint8Array, params: object | null): { success: boolean; meshes: OcctMesh[] } }
  export default function occtimportjs(options?: { locateFile?: () => string }): Promise<Occt>;
}
