import * as T from 'three'

export type Paint = CanvasRenderingContext2D
export function sheet(w: number, h = w) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')!
}

export function texture(c: Paint, srgb = true) {
  const map = new T.CanvasTexture(c.canvas)
  if (srgb) map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}

export function randomStream(seed: number) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

type Finish = 'silk' | 'timber' | 'metal' | 'jade' | 'stone'
const surfaces = new Map<Finish, ReturnType<typeof grain>>()

// Periodic height field. Colour, wear and normal slopes share the same grain.
function grain(kind: Finish) {
  const n = 128
  const c = sheet(n), r = sheet(n), normal = sheet(n)
  const a = c.createImageData(n, n), b = r.createImageData(n, n), d = normal.createImageData(n, n)
  const rng = randomStream(771)
  const field = new Float32Array(n * n)
  const noise = Array.from(field, () => rng() - 0.5)
  const index = (x: number, y: number) => (x & 127) + (y & 127) * n
  for (let y = 0; y < n; ++y) {
    for (let x = 0; x < n; ++x) {
      let f = 0
      for (let size = 32; size; size >>= 1) {
        const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v)
        const sample = (k: number) => noise[index(i * size, k * size)] * (1 - u + i)
          + noise[index((i + 1) * size, k * size)] * (u - i)
        f += (sample(j) * (1 - v + j) + sample(j + 1) * (v - j)) * Math.pow(size, 0.31)
      }
      const line = Math.sin(Math.PI * 2 * x / n * 16 + f * 1.5)
      if (kind === 'timber') f = f * 0.72 + line * 1.45 + noise[x] * 2
      if (kind === 'silk') f = f * 0.36 + (x % 3 === 0 ? 0.7 : -0.2) + (y % 3 === 0 ? 0.5 : 0)
      if (kind === 'metal') f = f * 0.42 + noise[y] * 1.65
      if (kind === 'jade') f = f * 0.66 + Math.pow(Math.abs(line), 20) * 0.6
      field[index(x, y)] = f
    }
  }
  for (let y = 0; y < n; ++y) {
    for (let x = 0; x < n; ++x) {
      const i = index(x,y), value = field[i], base = 228 + value * 19
      a.data.set([base, base + value * 3, base - value * 2, 255], i * 4)
      b.data.set([255, 191 - value * 29, 255, 255], i * 4)
      const sx = field[index(x-1,y)] - field[index(x+1,y)]
      const sy = field[index(x,y+1)] - field[index(x,y-1)]
      d.data.set([128 + sx * 32, 128 + sy * 32, 255, 255], i * 4)
    }
  }
  c.putImageData(a,0,0)
  r.putImageData(b,0,0)
  normal.putImageData(d,0,0)
  return { map: texture(c), roughnessMap: texture(r, false), normalMap: texture(normal, false) }
}

export function finish(kind: Finish, color: number, roughness: number, metalness: number, strength = 0.36) {
  if (!surfaces.has(kind)) surfaces.set(kind, grain(kind))
  return new T.MeshStandardMaterial({
    color, roughness, metalness, ...surfaces.get(kind), normalScale: new T.Vector2(strength, strength),
  })
}

export function radiant(color: number, intensity: number) {
  const mat = finish('silk', color, 0.65, 0.04, 0.18)
  mat.emissive.set(color)
  mat.emissiveMap = mat.map
  mat.emissiveIntensity = intensity
  return mat
}

export const gold = finish('metal', 0xffba4c, 0.35, 0.78, 0.17)
export const brass = finish('metal', 0xaf5420, 0.5, 0.73, 0.23)
export const copper = finish('metal', 0xff833a, 0.4, 0.72, 0.19)
export const trim = finish('metal', 0xffdc7d, 0.31, 0.65, 0.13)
export const wood = finish('timber', 0x873124, 0.53, 0.09)
export const lacquer = finish('timber', 0xe02115, 0.33, 0.23, 0.14)
export const stone = finish('stone', 0x3b4963, 0.79, 0.16)
export const jade = finish('jade', 0x138384, 0.37, 0.4, 0.26)
export const slate = finish('jade', 0x16324b, 0.47, 0.34)
export const ebony = finish('timber', 0x261727, 0.62, 0.26)
export const cord = finish('silk', 0xee2313, 0.69, 0.04)
export const flame = radiant(0xff8b17, 2.4)
export const fizz = radiant(0x36daff, 2.65)

// Blue-hour sky and a warm five-foot way reflected in the polished edges.
// Use a linear HDR equirectangular source so small highlights survive PMREM.
export function nightMarket(renderer: T.WebGLRenderer) {
  const w = 256, h = 128, pixels = new Uint16Array(w * h * 4)
  const half = T.DataUtils.toHalfFloat
  for (let y = 0; y < h; ++y) {
    for (let x = 0; x < w; ++x) {
      const alt = (y / h - 0.5) * Math.PI, az = x / w * Math.PI * 2
      const sky = Math.max(0, Math.sin(alt))
      const window = Math.exp(-((alt - 0.08) ** 2) * 47) * (0.16 + 6.5 * Math.max(0, Math.sin(az * 11)) ** 3)
      const key = Math.exp(-(((az - 2.4) * 0.63) ** 2 + (alt - 0.79) ** 2) * 21) * 13
      const rim = Math.exp(-(((az - 5.3) * 0.8) ** 2 + (alt - 0.39) ** 2) * 23) * 19
      const offset = (x + y * w) * 4
      pixels[offset] = half(0.13 + sky * 0.27 + window + key + rim * 0.16)
      pixels[offset+1] = half(0.12 + sky * 0.58 + window * 0.36 + key * 0.82 + rim * 0.69)
      pixels[offset+2] = half(0.19 + sky * 1.5 + window * 0.065 + key * 0.67 + rim)
      pixels[offset+3] = half(1)
    }
  }
  const sky = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType)
  sky.mapping = T.EquirectangularReflectionMapping
  sky.needsUpdate = true
  const pmrem = new T.PMREMGenerator(renderer)
  const result = pmrem.fromEquirectangular(sky)
  pmrem.dispose()
  sky.dispose()
  return result
}
