import * as THREE from "three";

function hasDom() {
  return typeof document !== "undefined";
}

function dummyTex(): THREE.Texture {
  const t = new THREE.DataTexture(new Uint8Array([160, 150, 140, 255]), 1, 1);
  t.needsUpdate = true;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  return { c, g, size };
}

function noise(g: CanvasRenderingContext2D, size: number, amount: number) {
  amount *= 0.32;
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] = clamp(d[i] + n);
    d[i + 1] = clamp(d[i + 1] + n);
    d[i + 2] = clamp(d[i + 2] + n);
  }
  g.putImageData(img, 0, 0);
}

function clamp(v: number) {
  return Math.max(0, Math.min(255, v));
}

function tex(c: HTMLCanvasElement, repeatX: number, repeatY: number) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}

export function makeTextures() {
  if (!hasDom()) {
    const d = dummyTex();
    return {
      plaster: d,
      brick: d,
      asphalt: d,
      dirt: d,
      wood: d,
      metal: d,
      sand: d,
      snow: d,
      grass: d,
      leaf: d,
      cobble: d,
      lime: d,
    };
  }
  const plaster = canvas(512);
  plaster.g.fillStyle = "#ebceaa";
  plaster.g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) {
    plaster.g.fillStyle = `rgba(90,70,50,${0.03 + Math.random() * 0.05})`;
    plaster.g.fillRect(Math.random() * 512, Math.random() * 512, 40 + Math.random() * 90, 8 + Math.random() * 18);
  }
  noise(plaster.g, 512, 22);

  const brick = canvas(512);
  brick.g.fillStyle = "#774e4c";
  brick.g.fillRect(0, 0, 512, 512);
  const bh = 32;
  const bw = 64;
  for (let y = 0, row = 0; y < 512; y += bh, row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -bw; x < 512; x += bw) {
      brick.g.fillStyle = `rgb(${155 + Math.random() * 26 | 0},${86 + Math.random() * 17 | 0},${68 + Math.random() * 15 | 0})`;
      brick.g.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
      brick.g.fillStyle = "rgba(255,220,175,0.24)";
      brick.g.fillRect(x + off + 2, y + 2, bw - 4, 2);
      brick.g.fillStyle = "rgba(32,20,18,0.35)";
      brick.g.fillRect(x + off + 2, y + bh - 5, bw - 4, 3);
    }
  }
  noise(brick.g, 512, 16);

  const asphalt = canvas(512);
  asphalt.g.fillStyle = "#535e72";
  asphalt.g.fillRect(0, 0, 512, 512);
  asphalt.g.fillStyle = "rgba(220,200,140,0.18)";
  asphalt.g.fillRect(248, 0, 6, 512);
  for (let y = 0; y < 512; y += 48) {
    asphalt.g.fillRect(248, y, 6, 22);
  }
  noise(asphalt.g, 512, 28);

  const dirt = canvas(512);
  dirt.g.fillStyle = "#b18964";
  dirt.g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 80; i++) {
    const tone = 80 + Math.floor(Math.random() * 45);
    dirt.g.fillStyle = `rgba(${tone},${tone - 16},${tone - 34},0.25)`;
    dirt.g.beginPath();
    dirt.g.ellipse(Math.random() * 512, Math.random() * 512, 8 + Math.random() * 28, 6 + Math.random() * 18, 0, 0, Math.PI * 2);
    dirt.g.fill();
  }
  noise(dirt.g, 512, 26);

  const wood = canvas(256);
  wood.g.fillStyle = "#5a3d24";
  wood.g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    wood.g.fillStyle = `rgb(${90 + Math.random() * 30 | 0},${58 + Math.random() * 16 | 0},${30 + Math.random() * 10 | 0})`;
    wood.g.fillRect(x, 0, 30, 256);
    for (let j = 0; j < 18; j++) {
      wood.g.fillStyle = j % 2 ? "rgba(255,210,145,0.12)" : "rgba(25,12,5,0.19)";
      wood.g.fillRect(x + Math.random() * 29, Math.random() * 290 - 60, 1, 12 + Math.random() * 90);
    }
    wood.g.strokeStyle = "rgba(0,0,0,0.25)";
    wood.g.strokeRect(x, 0, 32, 256);
  }
  noise(wood.g, 256, 18);

  const metal = canvas(256);
  metal.g.fillStyle = "#4b6380";
  metal.g.fillRect(0, 0, 256, 256);
  metal.g.fillStyle = "rgba(0,0,0,0.2)";
  for (let y = 0; y < 256; y += 16) metal.g.fillRect(0, y, 256, 2);
  for (let y = 0; y < 256; y += 16) {
    metal.g.fillStyle = "rgba(187,209,220,0.24)";
    metal.g.fillRect(0, y + 2, 256, 2);
    for (const x of [6, 134]) {
      metal.g.fillStyle = "#252d31";
      metal.g.fillRect(x, y + 7, 4, 4);
      metal.g.fillStyle = "#93999a";
      metal.g.fillRect(x, y + 7, 3, 2);
    }
  }
  noise(metal.g, 256, 20);

  const sand = canvas(256);
  sand.g.fillStyle = "#8a7a58";
  sand.g.fillRect(0, 0, 256, 256);
  noise(sand.g, 256, 30);

  const snow = canvas(512);
  snow.g.fillStyle = "#d1e1f2";
  snow.g.fillRect(0, 0, 512, 512);
  // Feather the drifts and wrap them over tile boundaries.
  for (let i = 0; i < 48; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const radius = 18 + Math.random() * 72;
    const tint = i % 2 ? "rgba(125,151,177,0.24)" : "rgba(255,255,255,0.38)";
    for (const dx of [-512, 0, 512]) {
      for (const dy of [-512, 0, 512]) {
        const u = x + dx, v = y + dy;
        if (u < -radius || v < -radius || u > 512 + radius || v > 512 + radius) continue;
        const drift = snow.g.createRadialGradient(u, v, 0, u, v, radius);
        drift.addColorStop(0, tint);
        drift.addColorStop(1, "transparent");
        snow.g.fillStyle = drift;
        snow.g.fillRect(u - radius, v - radius, radius * 2, radius * 2);
      }
    }
  }
  noise(snow.g, 512, 18);

  const grass = canvas(512);
  grass.g.fillStyle = "#3d6a32";
  grass.g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 140; i++) {
    grass.g.fillStyle = `rgba(${40 + Math.random() * 50 | 0},${90 + Math.random() * 70 | 0},${30 + Math.random() * 30 | 0},0.45)`;
    grass.g.fillRect(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 18, 10 + Math.random() * 28);
  }
  noise(grass.g, 512, 22);

  const leaf = canvas(256);
  leaf.g.fillStyle = "#35765e";
  leaf.g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    leaf.g.fillStyle = `rgba(${30 + Math.random() * 40 | 0},${80 + Math.random() * 90 | 0},${24 + Math.random() * 30 | 0},0.5)`;
    leaf.g.beginPath();
    leaf.g.ellipse(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 16, 4 + Math.random() * 10, Math.random(), 0, Math.PI * 2);
    leaf.g.fill();
  }
  noise(leaf.g, 256, 18);

  const cobble = canvas(512);
  cobble.g.fillStyle = "#6a6560";
  cobble.g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const offset = y % 64 === 0 ? 16 : 0;
    for (let x = 0; x < 512; x += 32) {
      const tone = 100 + Math.floor(Math.random() * 25);
      for (const left of [x + offset, x + offset - 512]) {
        cobble.g.fillStyle = `rgb(${tone},${tone - 4},${tone - 9})`;
        cobble.g.fillRect(left + 1, y + 1, 30, 30);
        cobble.g.fillStyle = "rgba(255,245,221,0.17)";
        cobble.g.fillRect(left + 2, y + 1, 28, 2);
        cobble.g.fillStyle = "rgba(32,28,21,0.32)";
        cobble.g.fillRect(left + 1, y + 29, 30, 2);
      }
    }
  }
  noise(cobble.g, 512, 16);

  const lime = canvas(512);
  lime.g.fillStyle = "#d5ac80";
  lime.g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 50; i++) {
    lime.g.fillStyle = `rgba(${140 + Math.random() * 40 | 0},${110 + Math.random() * 30 | 0},${70 + Math.random() * 20 | 0},0.28)`;
    lime.g.fillRect(Math.random() * 512, Math.random() * 512, 20 + Math.random() * 80, 6 + Math.random() * 18);
  }
  noise(lime.g, 512, 20);

  const pack = {
    plaster: tex(plaster.c, 1, 1),
    brick: tex(brick.c, 1, 1),
    asphalt: tex(asphalt.c, 1, 1),
    dirt: tex(dirt.c, 1, 1),
    wood: tex(wood.c, 1, 1),
    metal: tex(metal.c, 1, 1),
    sand: tex(sand.c, 1, 1),
    snow: tex(snow.c, 1, 1),
    grass: tex(grass.c, 1, 1),
    leaf: tex(leaf.c, 1, 1),
    cobble: tex(cobble.c, 1, 1),
    lime: tex(lime.c, 1, 1),
  };
  for (const [name, texture] of Object.entries(pack)) texture.name = name;
  return pack;
}

export type TexPack = ReturnType<typeof makeTextures>;

export function surf(map: THREE.Texture, sx: number, sy: number, roughness = 0.92, metalness = 0.04) {
  const t = map.clone();
  t.repeat.set(Math.max(0.4, sx / 2.2), Math.max(0.4, sy / 2.2));
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    map: t,
    roughness,
    metalness,
  });
}
