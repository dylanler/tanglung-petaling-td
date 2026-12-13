// Coordinates in the painted map. Ground distances account for perspective.
export const WIDTH = 1536
export const HEIGHT = 864
export const TILT = 0.68
export type Point = { x: number; y: number }
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, (a.y - b.y) / TILT)
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi))

const knots = [
  [-72, 197],
  [32, 222],
  [151, 256],
  [309, 302],
  [392, 297],
  [537, 265],
  [659, 258],
  [738, 275],
  [777, 322],
  [755, 378],
  [690, 439],
  [673, 493],
  [713, 550],
  [812, 600],
  [948, 624],
  [1110, 632],
  [1215, 604],
  [1266, 549],
  [1264, 466],
  [1286, 425],
  [1350, 363],
]

// Sample a Catmull-Rom curve once into a table indexed by ground distance.
function makePath() {
  const points: Point[] = []
  let length = 0
  let prev: Point | undefined
  for (let i = 0; i < knots.length - 1; ++i) {
    const a = knots[Math.max(0, i - 1)],
      b = knots[i],
      c = knots[i + 1],
      d = knots[Math.min(knots.length - 1, i + 2)]
    for (let j = 0; j <= 250; ++j) {
      const t = j / 250
      const f = (axis: number) =>
        0.5 *
        (2 * b[axis] +
          t *
            (-a[axis] +
              c[axis] +
              t *
                (2 * a[axis] -
                  5 * b[axis] +
                  4 * c[axis] -
                  d[axis] +
                  t * (-a[axis] + 3 * b[axis] - 3 * c[axis] + d[axis]))))
      const p = { x: f(0), y: f(1) }
      if (prev) length += distance(p, prev)
      while (points.length <= length) points.push(p)
      prev = p
    }
  }
  return points
}
const path = makePath()
export const END = path.length - 1
export const at = (s: number) => path[clamp(Math.round(s), 0, END)]

export const plots: Point[] = [
  { x: 322, y: 437 },
  { x: 535, y: 386 },
  { x: 530, y: 544 },
  { x: 543, y: 197 },
  { x: 860, y: 218 },
  { x: 911, y: 390 },
  { x: 826, y: 511 },
  { x: 1082, y: 506 },
  { x: 1133, y: 351 },
]
