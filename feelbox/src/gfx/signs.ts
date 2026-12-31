import * as THREE from "three";
import { hash } from "./build";

/** One atlas of stencils, notices and recruiting posters. 4 x 4 cells. */
const CELLS = 4;
export type Sign = "A" | "B" | "arrowA" | "arrowB" | "ember" | "stone" | "wire" | "ice" | "smoke" | "crate1" | "crate2" | "crate3" | "num1" | "num2" | "hours" | "torn";
const ORDER: Sign[] = ["A", "B", "arrowA", "arrowB", "ember", "stone", "wire", "ice", "smoke", "crate1", "crate2", "crate3", "num1", "num2", "hours", "torn"];

let atlas: THREE.CanvasTexture | null = null;

function draw() {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S * CELLS;
  const g = c.getContext("2d")!;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const face = (w: number, px: number) => `${w} ${px}px "Barlow Condensed","Arial Narrow",Impact,sans-serif`;
  const put = (s: Sign, fn: () => void) => {
    const i = ORDER.indexOf(s);
    g.save();
    g.beginPath();
    g.rect((i % CELLS) * S, Math.floor(i / CELLS) * S, S, S);
    g.clip();
    g.translate((i % CELLS) * S + S / 2, Math.floor(i / CELLS) * S + S / 2);
    fn();
    g.restore();
  };
  const text = (t: string, x: number, y: number, px: number, col: string, w = 700, max = 460) => {
    g.font = face(w, px);
    g.fillStyle = col;
    g.fillText(t, x, y, max);
  };
  const bone = "#d9d3c2";
  const amber = "#d98a2b";
  for (const l of ["A", "B"] as const) {
    put(l, () => {
      text(l, 0, 24, 520, bone, 800);
      // Stencil bridges.
      g.globalCompositeOperation = "destination-out";
      g.fillRect(-9, -260, 18, 520);
      g.globalCompositeOperation = "source-over";
    });
    put(l === "A" ? "arrowA" : "arrowB", () => {
      text(l, -110, 14, 300, amber, 800);
      g.fillStyle = amber;
      g.beginPath();
      g.moveTo(20, -34);
      g.lineTo(120, -34);
      g.lineTo(120, -90);
      g.lineTo(220, 0);
      g.lineTo(120, 90);
      g.lineTo(120, 34);
      g.lineTo(20, 34);
      g.fill();
    });
  }
  const poster = (bg: string, fn: () => void) => {
    g.fillStyle = bg;
    g.fillRect(-170, -240, 340, 480);
    fn();
    g.strokeStyle = "rgba(0,0,0,.35)";
    g.lineWidth = 6;
    g.strokeRect(-167, -237, 334, 474);
  };
  put("ember", () =>
    poster("#8d2b16", () => {
      g.fillStyle = "#e2b98a";
      g.beginPath();
      g.arc(0, -20, 112, Math.PI, 0);
      g.fill();
      g.fillStyle = "#1c1210";
      for (let i = -2; i <= 2; i++) {
        g.save();
        g.translate(i * 48, 60);
        g.rotate(i * 0.05);
        g.fillRect(-5, -190, 10, 190);
        g.restore();
      }
      g.fillRect(-170, 56, 340, 26);
      text("EMBER", 0, 128, 104, "#efe2c8", 800, 300);
      text("CARRY THE WIRE", 0, 198, 44, "#efe2c8", 600, 300);
    }),
  );
  put("stone", () =>
    poster("#1f3b52", () => {
      g.fillStyle = "#a9c6d6";
      g.beginPath();
      g.moveTo(-140, 60);
      g.lineTo(-40, -120);
      g.lineTo(6, -48);
      g.lineTo(48, -98);
      g.lineTo(140, 60);
      g.fill();
      g.fillStyle = "#e6eef0";
      g.beginPath();
      g.moveTo(-64, -76);
      g.lineTo(-40, -120);
      g.lineTo(-14, -78);
      g.lineTo(-38, -62);
      g.fill();
      text("STONE", 0, 128, 104, "#e8eeec", 800, 300);
      text("HOLD THE LINE", 0, 198, 44, "#e8eeec", 600, 300);
    }),
  );
  put("wire", () =>
    poster("#c89a2c", () => {
      g.fillStyle = "#17150f";
      g.beginPath();
      g.moveTo(30, -190);
      g.lineTo(-70, -10);
      g.lineTo(-8, -10);
      g.lineTo(-34, 110);
      g.lineTo(76, -58);
      g.lineTo(12, -58);
      g.fill();
      text("LIVE WIRE", 0, 172, 84, "#17150f", 800, 300);
    }),
  );
  put("ice", () => {
    text("COLD STORE", 0, -30, 118, bone, 700);
    text("NO. 2  —  ICE", 0, 70, 74, bone, 600);
  });
  put("smoke", () => {
    text("NO OPEN", 0, -50, 120, "#a8412b", 700);
    text("FLAME", 0, 60, 120, "#a8412b", 700);
  });
  put("crate1", () => {
    text("7.92", 0, -40, 190, "#120e0a", 800);
    text("300 RDS  LOT 41", 0, 90, 66, "#120e0a", 600);
  });
  put("crate2", () => {
    text("FRAGILE", 0, -60, 130, "#120e0a", 700);
    text("KEEP DRY", 0, 60, 104, "#120e0a", 600);
  });
  put("crate3", () => {
    g.strokeStyle = "#120e0a";
    g.lineWidth = 16;
    g.strokeRect(-150, -120, 300, 240);
    text("R.O.", 0, 10, 180, "#120e0a", 800, 260);
  });
  put("num1", () => text("04", 0, 20, 400, bone, 800));
  put("num2", () => text("17", 0, 20, 400, bone, 800));
  put("hours", () => {
    text("PIER CLOSED", 0, -40, 100, bone, 600);
    text("DUSK TO DAWN", 0, 60, 84, bone, 600);
  });
  put("torn", () => {
    g.fillStyle = "#b8ae96";
    g.beginPath();
    g.moveTo(-160, -200);
    g.lineTo(150, -210);
    g.lineTo(130, -40);
    g.lineTo(60, 20);
    g.lineTo(80, 120);
    g.lineTo(-60, 90);
    g.lineTo(-150, 180);
    g.fill();
    text("NOTICE", 0, -140, 80, "#7a2718", 800, 260);
    g.fillStyle = "#4b463a";
    for (let i = 0; i < 6; i++) g.fillRect(-120, -86 + i * 26, 200 - (i % 3) * 40, 8);
  });
  // Wear: sand, frost and rain take the paint off in flecks.
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const x = (i / 4) % c.width;
    const y = Math.floor(i / 4 / c.width);
    const w = hash(Math.floor(x / 23), Math.floor(y / 17)) * 0.5 + hash(Math.floor(x / 6), Math.floor(y / 5)) * 0.3 + Math.random() * 0.3;
    if (w > 0.78) d[i + 3] = d[i + 3]! * 0.12;
    else d[i + 3] = d[i + 3]! * (0.92 - w * 0.25);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Signs {
  private p: number[] = [];
  private n: number[] = [];
  private uv: number[] = [];
  private i: number[] = [];

  /** `nx,nz` is the wall normal, `size` the cell edge in metres. */
  put(s: Sign, x: number, y: number, z: number, nx: number, nz: number, size: number, tilt = 0) {
    const k = ORDER.indexOf(s);
    const tx = nz;
    const tz = -nx;
    const base = this.p.length / 3;
    const u0 = (k % CELLS) / CELLS;
    const v0 = 1 - (Math.floor(k / CELLS) + 1) / CELLS;
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) {
      const q = (a * Math.cos(tilt) - b * Math.sin(tilt)) * size;
      const w = (a * Math.sin(tilt) + b * Math.cos(tilt)) * size;
      this.p.push(x + tx * q, y + w, z + tz * q);
      this.n.push(nx, 0, nz);
      this.uv.push(u0 + (a + 0.5) / CELLS, v0 + (b + 0.5) / CELLS);
    }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  mesh() {
    if (!this.i.length) return null;
    atlas ??= draw();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({ map: atlas, transparent: true, roughness: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    );
    m.name = "signs";
    m.receiveShadow = true;
    m.renderOrder = 1;
    m.raycast = () => {};
    return m;
  }
}
