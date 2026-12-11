import * as THREE from "three";

/**
 * Procedural textures + PBR materials for the cabin walkthrough.
 * Everything is drawn into small canvases at mount, so no image assets ship.
 */

export function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1, srgb = true) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Navy herringbone wool. */
function herringbone(repeat: number) {
  return canvas(
    256,
    (g, s) => {
      g.fillStyle = "#1d2a4d";
      g.fillRect(0, 0, s, s);
      const n = 16;
      const w = s / n;
      for (let col = 0; col < n; col++) {
        for (let row = -1; row < n + 1; row++) {
          const dir = col % 2 === 0 ? 1 : -1;
          const x = col * w;
          const y = row * w;
          g.strokeStyle = (row + col) % 2 ? "rgba(120,140,200,0.18)" : "rgba(5,10,25,0.35)";
          g.lineWidth = w * 0.42;
          g.beginPath();
          g.moveTo(x, y + (dir > 0 ? w : 0));
          g.lineTo(x + w, y + (dir > 0 ? 0 : w));
          g.stroke();
        }
      }
      // woollen fleck
      const r = mulberry(3);
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = r() > 0.5 ? "rgba(160,175,220,0.08)" : "rgba(0,0,0,0.12)";
        g.fillRect(r() * s, r() * s, 1, 1);
      }
    },
    repeat
  );
}

/** Long, quiet walnut grain. */
function walnut(repeat: number) {
  return canvas(
    256,
    (g, s) => {
      const r = mulberry(11);
      const grad = g.createLinearGradient(0, 0, s, 0);
      grad.addColorStop(0, "#4a2b1a");
      grad.addColorStop(0.5, "#5e3820");
      grad.addColorStop(1, "#462716");
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 90; i++) {
        const x0 = r() * s;
        const amp = 2 + r() * 8;
        const f = 0.01 + r() * 0.03;
        g.strokeStyle = r() > 0.5 ? `rgba(30,14,6,${0.15 + r() * 0.3})` : `rgba(150,95,55,${0.08 + r() * 0.15})`;
        g.lineWidth = 0.5 + r() * 2.2;
        g.beginPath();
        for (let y = 0; y <= s; y += 4) {
          const x = x0 + Math.sin(y * f + i) * amp;
          if (y === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
    },
    repeat
  );
}

/** Soft noise used as a leather / carpet bump. */
function grain(seed: number, repeat: number) {
  return canvas(
    128,
    (g, s) => {
      const r = mulberry(seed);
      const img = g.createImageData(s, s);
      for (let i = 0; i < s * s; i++) {
        const v = 110 + r() * 60;
        img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
        img.data[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    },
    repeat,
    false
  );
}

/** Patterned navy carpet with a faint gold motif. */
function carpet() {
  return canvas(
    256,
    (g, s) => {
      g.fillStyle = "#151b33";
      g.fillRect(0, 0, s, s);
      const r = mulberry(5);
      for (let i = 0; i < 6000; i++) {
        g.fillStyle = r() > 0.5 ? "rgba(70,80,130,0.12)" : "rgba(0,0,0,0.18)";
        g.fillRect(r() * s, r() * s, 1.5, 1.5);
      }
      g.strokeStyle = "rgba(214,181,138,0.10)";
      g.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const c = s / 4;
        g.beginPath();
        g.moveTo(k * c + c / 2, 8);
        g.lineTo(k * c + c - 8, s / 2);
        g.lineTo(k * c + c / 2, s - 8);
        g.lineTo(k * c + 8, s / 2);
        g.closePath();
        g.stroke();
      }
    },
    1
  );
}

/** What plays on the seat-back screens: a dusk map with a route arc. */
function screenArt() {
  const c = canvas(
    128,
    (g, s) => {
      const grad = g.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, "#151c3c");
      grad.addColorStop(0.65, "#5a3f68");
      grad.addColorStop(1, "#d98560");
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
      g.strokeStyle = "rgba(244,239,232,0.85)";
      g.setLineDash([3, 3]);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(s * 0.15, s * 0.7);
      g.quadraticCurveTo(s * 0.5, s * 0.15, s * 0.85, s * 0.55);
      g.stroke();
      g.fillStyle = "#d6b58a";
      g.beginPath();
      g.arc(s * 0.62, s * 0.33, 4, 0, Math.PI * 2);
      g.fill();
    },
    1
  );
  c.wrapS = c.wrapT = THREE.ClampToEdgeWrapping;
  return c;
}

export type CabinMaterials = ReturnType<typeof createCabinMaterials>;

/**
 * On integrated GPUs, clear-coat and sheen double the per-pixel cost of every
 * seat. The lite path keeps colour, maps and roughness (what reads on screen)
 * and drops those extra lobes.
 */
function phys(params: THREE.MeshPhysicalMaterialParameters, lite: boolean): THREE.MeshStandardMaterial {
  if (!lite || params.transmission) return new THREE.MeshPhysicalMaterial(params);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { clearcoat, clearcoatRoughness, sheen, sheenColor, sheenRoughness, ior, specularIntensity, specularColor, ...rest } = params;
  return new THREE.MeshStandardMaterial(rest as THREE.MeshStandardMaterialParameters);
}

export function createCabinMaterials(lite = false) {
  const herring = herringbone(2);
  const wood = walnut(1);
  const leatherBump = grain(9, 3);
  const carpetMap = carpet();
  carpetMap.repeat.set(2, 10);
  const screen = screenArt();

  const m = {
    fabric: phys({
      color: "#c9d2ee",
      map: herring,
      roughness: 0.92,
      sheen: 1,
      sheenColor: new THREE.Color("#5d6ea8"),
      sheenRoughness: 0.55,
    }, lite),
    fabricPlain: phys({
      color: "#25335a",
      roughness: 0.9,
      sheen: 0.8,
      sheenColor: new THREE.Color("#6a78ad"),
      sheenRoughness: 0.6,
    }, lite),
    shell: phys({ color: "#1a2038", roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 }, lite),
    leather: phys({
      color: "#8f4c26",
      roughness: 0.48,
      bumpMap: leatherBump,
      bumpScale: 0.6,
      clearcoat: 0.35,
      clearcoatRoughness: 0.35,
      sheen: 0.4,
      sheenColor: new THREE.Color("#e3a878"),
    }, lite),
    ivoryLeather: phys({
      color: "#efe4d2",
      roughness: 0.55,
      bumpMap: leatherBump,
      bumpScale: 0.35,
      sheen: 0.3,
      sheenColor: new THREE.Color("#fff3e2"),
    }, lite),
    walnut: phys({ color: "#ffffff", map: wood, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12 }, lite),
    brass: phys({
      color: "#d0a868",
      metalness: 1,
      roughness: 0.3,
      anisotropy: 0.7,
    }, lite),
    ivory: new THREE.MeshStandardMaterial({ color: "#ece3d6", roughness: 0.62 }),
    ivoryMatte: new THREE.MeshStandardMaterial({ color: "#e6dccd", roughness: 0.85 }),
    carpet: new THREE.MeshStandardMaterial({ map: carpetMap, roughness: 1 }),
    screen: new THREE.MeshStandardMaterial({
      color: "#05070d",
      roughness: 0.15,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: screen,
      emissiveIntensity: 0.9,
    }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb46b").multiplyScalar(2.2), toneMapped: false }),
    pathLight: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffc47a").multiplyScalar(3), toneMapped: false }),
    lampGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd3a0").multiplyScalar(2.6), toneMapped: false }),
    shade: new THREE.MeshStandardMaterial({
      color: "#f3e6d0",
      roughness: 0.9,
      emissive: new THREE.Color("#ffb070"),
      emissiveIntensity: 0.55,
      side: THREE.DoubleSide,
    }),
    blind: new THREE.MeshStandardMaterial({ color: "#e9dfcf", roughness: 0.8, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: "#11131c", roughness: 0.6, metalness: 0.3 }),
    linen: phys({ color: "#f2ece2", roughness: 0.95, sheen: 0.6, sheenColor: new THREE.Color("#ffffff") }, lite),
    velvet: phys({
      color: "#3a2f55",
      roughness: 0.95,
      sheen: 1,
      sheenColor: new THREE.Color("#b39ad1"),
      sheenRoughness: 0.4,
    }, lite),
    glass: phys({
      color: "#9fb0d8",
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    }, lite),
  };
  const textures = [herring, wood, leatherBump, carpetMap, screen];
  return {
    ...m,
    dispose() {
      Object.values(m).forEach((x) => x.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export type MatKey = Exclude<keyof CabinMaterials, "dispose">;
