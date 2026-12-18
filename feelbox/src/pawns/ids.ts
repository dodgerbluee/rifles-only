export const MESH_IDS = ["rifleman", "current", "cs2"] as const;

export type MeshId = (typeof MESH_IDS)[number];

export const MESH_STYLES: { id: MeshId; label: string; blurb: string }[] = [
  { id: "rifleman", label: "Rifleman", blurb: "Field uniform, leather webbing and bolt-action rifle" },
  { id: "cs2", label: "Operator", blurb: "Plate carrier, deltoids, mag pouches" },
  { id: "current", label: "Illustrated", blurb: "Painted faces and cel-shaded field gear" },
];

export function parseMeshId(raw: unknown): MeshId | undefined {
  return MESH_IDS.includes(raw as MeshId) ? (raw as MeshId) : undefined;
}
