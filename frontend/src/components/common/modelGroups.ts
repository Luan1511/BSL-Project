/** Part groups written into the GLB node extras by the Blender export of the bin model. */
export const MODEL_GROUPS = [
  { id: 'lid', label: 'Nắp', color: '#5d8a71' },
  { id: 'skin', label: 'Tấm vỏ & cửa', color: '#9fb4a7' },
  { id: 'inner', label: 'Khay & bộ phận bên trong', color: '#1e7a4c' },
  { id: 'frame', label: 'Khung nhôm định hình', color: '#b9c1bc' },
  { id: 'hardware', label: 'Bản lề & phụ kiện', color: '#3d4641' },
  { id: 'base', label: 'Chân đế', color: '#646d68' },
] as const;

export type ModelGroup = (typeof MODEL_GROUPS)[number]['id'];
