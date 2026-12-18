import * as THREE from "three";

// Batch small, purely visual pieces under their moving parent or map root.
export class Detail {
  private pieces: [THREE.Matrix4, THREE.Color][] = [];

  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
    const matrix = new THREE.Matrix4().makeRotationZ(roll);
    matrix.scale(new THREE.Vector3(w, h, d)).setPosition(x, y, z);
    this.pieces.push([matrix, new THREE.Color(color)]);
  }

  attach(parent: THREE.Object3D) {
    if (!this.pieces.length) return;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), this.pieces.length);
    this.pieces.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    mesh.geometry.addEventListener("dispose", () => {
      mesh.dispose();
      (mesh.material as THREE.Material).dispose();
    });
    parent.add(mesh);
  }
}
