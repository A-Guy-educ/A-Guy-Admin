import type { GeometrySpecV1 } from '@/infra/contracts'

/**
 * Parts of a geometry drawing named in text: segment AB, angle ∠ABC, triangle
 * △ABC. A proof uses them to light up what a row talks about, and a tap on the
 * drawing to find the rows that name the tapped part.
 */
export type GeometryRef =
  | { kind: 'segment'; points: readonly [string, string] }
  /** [end of one ray, vertex, end of the other]. */
  | { kind: 'angle'; points: readonly [string, string, string] }
  | { kind: 'polygon'; points: readonly string[] }

export interface Vec {
  x: number
  y: number
}

export interface GeometryScene {
  points: ReadonlyMap<string, Vec>
  /** Drawn segments: lines and the sides of triangles and rectangles. */
  segments: ReadonlyArray<readonly [string, string]>
  /** Shapes a tap inside picks: triangles, rectangles and shaded areas. */
  polygons: ReadonlyArray<readonly string[]>
}

/** Pixel distances for picking by tap. */
export const PICK_PX = {
  /** A tap this close to a segment picks it... */
  segment: 10,
  /** ...unless it is this close to a point, where segments meet. */
  point: 9,
  /** A tap this close to a vertex picks the angle it falls in. */
  angle: 48,
}

/** How far off a segment (as a share of its length) a point may sit and still be on it. */
const LINE_SLACK = 0.015
const SAME_DIRECTION_RAD = 0.02

export function geometryScene(spec: GeometrySpecV1): GeometryScene {
  const { elements } = spec
  const points = new Map(elements.points.map((p) => [p.name, { x: p.x, y: p.y }]))
  const known = (names: readonly string[]) => names.every((name) => points.has(name))
  const shapes = [
    ...(elements.triangles ?? []).map((t) => t.points),
    ...(elements.rectangles ?? []).map((r) => r.points),
  ].filter(known)
  const segments: Array<readonly [string, string]> = []
  const sides = shapes.flatMap((shape) =>
    shape.map((name, i) => [name, shape[(i + 1) % shape.length]] as const),
  )
  for (const [a, b] of [...elements.lines.map((l) => [l.from, l.to] as const), ...sides]) {
    if (a === b || !known([a, b])) continue
    if (segments.some((s) => sameSet(s, [a, b]))) continue
    segments.push([a, b])
  }
  const areas = (elements.areas ?? []).map((a) => a.polygon).filter(known)
  return { points, segments, polygons: [...shapes, ...areas] }
}

// A point name as written: a capital letter with primes or a subscript (A, B', A_1, A_{12}).
const NAME_PART = String.raw`[A-Z](?:['′]+|_\{\d+\}|_\d+|\d+)?`
const NAME_PARTS = new RegExp(NAME_PART, 'g')
// Not inside a word or a LaTeX command (\Delta, \Rightarrow), nor the start of a word (Given).
// The lookahead also stops a run from backing off into a shorter one.
const NAME_RUN = new RegExp(String.raw`(?<![A-Za-z\\])(?:${NAME_PART})+(?![A-Za-z\d'′_])`, 'g')
// Three or more names are a shape (△ABC, \triangle ABC, ABCD) unless an angle mark comes first.
const ANGLE_MARK = /(?:∠|∡|∢|<|\\angle|\\measuredangle|\\sphericalangle|\\widehat|\\hat)$/

const normalizeName = (name: string) => name.replace(/′/g, "'").replace(/[_{}]/g, '')

/** The segments, angles and shapes `text` names, in order, each once. */
export function findGeometryRefs(text: string, scene: GeometryScene): GeometryRef[] {
  const byName = new Map([...scene.points.keys()].map((name) => [normalizeName(name), name]))
  const refs: GeometryRef[] = []
  for (const match of text.matchAll(NAME_RUN)) {
    const names = (match[0].match(NAME_PARTS) ?? []).map((part) => byName.get(normalizeName(part)))
    if (names.some((name) => name === undefined) || new Set(names).size !== names.length) continue
    const before = text.slice(0, match.index ?? 0).replace(/[\s{]+$/, '')
    const ref = refOf(names as string[], before, scene)
    if (ref && !refs.some((known) => sameGeometryRef(known, ref, scene))) refs.push(ref)
  }
  return refs
}

function refOf(names: string[], before: string, scene: GeometryScene): GeometryRef | null {
  if (ANGLE_MARK.test(before)) {
    if (names.length === 3) return { kind: 'angle', points: [names[0], names[1], names[2]] }
    if (names.length === 1) return vertexAngle(scene, names[0])
  }
  if (names.length === 2) return { kind: 'segment', points: [names[0], names[1]] }
  if (names.length === 3 && collinear(names.map((name) => scene.points.get(name)!))) return null
  if (names.length >= 3) return { kind: 'polygon', points: names }
  // A lone letter with no angle mark is a point, which the drawing does not light up.
  return null
}

/** ∠A: the angle at A, when exactly two drawn rays leave A. */
function vertexAngle(scene: GeometryScene, vertex: string): GeometryRef | null {
  const rays = raysAt(scene, vertex, scene.points)
  return rays.length === 2 ? { kind: 'angle', points: [rays[0].to, vertex, rays[1].to] } : null
}

/** The same part of the drawing, however it is named (∠ABC = ∠CBA = ∠ABD with D on BC). */
export function sameGeometryRef(a: GeometryRef, b: GeometryRef, scene: GeometryScene): boolean {
  if (a.kind === 'angle' && b.kind === 'angle') {
    if (a.points[1] !== b.points[1]) return false
    const [a1, a2] = angleDirections(scene, a.points)
    const [b1, b2] = angleDirections(scene, b.points)
    return (
      (sameDirection(a1, b1) && sameDirection(a2, b2)) ||
      (sameDirection(a1, b2) && sameDirection(a2, b1))
    )
  }
  return a.kind === b.kind && sameSet(a.points, b.points)
}

/**
 * The part of the drawing a tap at `tap` picks, all in screen pixels via
 * `toScreen`: a segment it is on, else the angle it falls in near a vertex,
 * else the smallest shape around it.
 */
export function pickGeometryRef(
  scene: GeometryScene,
  tap: Vec,
  toScreen: (p: Vec) => Vec,
): GeometryRef | null {
  const screen = new Map([...scene.points].map(([name, p]) => [name, toScreen(p)]))
  const at = (name: string) => screen.get(name)!
  const distances = [...screen].map(([name, p]) => ({
    name,
    d: Math.hypot(tap.x - p.x, tap.y - p.y),
  }))

  if (distances.every((v) => v.d > PICK_PX.point)) {
    let best: readonly [string, string] | null = null
    let bestDistance = PICK_PX.segment
    for (const segment of scene.segments) {
      const d = distanceToSegment(tap, at(segment[0]), at(segment[1]))
      if (d <= bestDistance) [best, bestDistance] = [segment, d]
    }
    if (best) return { kind: 'segment', points: best }
  }

  const vertices = distances.filter((v) => v.d > 0 && v.d <= PICK_PX.angle)
  for (const { name } of vertices.sort((a, b) => a.d - b.d)) {
    const angle = wedgeAt(scene, screen, name, tap)
    if (angle) return angle
  }

  const around = scene.polygons
    .map((shape) => ({ shape, outline: shape.map(at) }))
    .filter(({ outline }) => contains(outline, tap))
    .sort((a, b) => area(a.outline) - area(b.outline))
  return around[0] ? { kind: 'polygon', points: around[0].shape } : null
}

export function geometryRefLabel(ref: GeometryRef): string {
  const names = ref.points.join('')
  if (ref.kind === 'angle') return `∠${names}`
  if (ref.kind === 'polygon' && ref.points.length === 3) return `△${names}`
  return names
}

/** The angle between the two drawn rays at `vertex` on either side of the tap, if under 180°. */
function wedgeAt(
  scene: GeometryScene,
  coords: ReadonlyMap<string, Vec>,
  vertex: string,
  tap: Vec,
): GeometryRef | null {
  const rays = raysAt(scene, vertex, coords).sort((a, b) => a.dir - b.dir)
  if (rays.length < 2) return null
  const v = coords.get(vertex)!
  const t = Math.atan2(tap.y - v.y, tap.x - v.x)
  let i = rays.length - 1
  for (let j = 0; j < rays.length; j++) if (rays[j].dir <= t) i = j
  const from = rays[i]
  const to = rays[(i + 1) % rays.length]
  const sweep = mod(to.dir - from.dir, 2 * Math.PI)
  return sweep > 0 && sweep < Math.PI - 1e-6
    ? { kind: 'angle', points: [from.to, vertex, to.to] }
    : null
}

/** Rays leaving `vertex` along drawn segments, one per direction. */
function raysAt(
  scene: GeometryScene,
  vertex: string,
  coords: ReadonlyMap<string, Vec>,
): Array<{ to: string; dir: number }> {
  const v = coords.get(vertex)!
  const rays: Array<{ to: string; dir: number }> = []
  const add = (to: string) => {
    const p = coords.get(to)!
    const dir = Math.atan2(p.y - v.y, p.x - v.x)
    if (!rays.some((ray) => sameDirection(ray.dir, dir))) rays.push({ to, dir })
  }
  for (const [a, b] of scene.segments) {
    if (a === vertex) add(b)
    else if (b === vertex) add(a)
    else if (strictlyBetween(v, coords.get(a)!, coords.get(b)!)) {
      add(a)
      add(b)
    }
  }
  return rays
}

function angleDirections(scene: GeometryScene, [end1, vertex, end2]: readonly string[]) {
  const v = scene.points.get(vertex)!
  return [end1, end2].map((end) => {
    const p = scene.points.get(end)!
    return Math.atan2(p.y - v.y, p.x - v.x)
  })
}

const mod = (a: number, n: number) => ((a % n) + n) % n

function sameDirection(a: number, b: number): boolean {
  const d = mod(a - b, 2 * Math.PI)
  return Math.min(d, 2 * Math.PI - d) < SAME_DIRECTION_RAD
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((name) => b.includes(name))
}

function strictlyBetween(p: Vec, a: Vec, b: Vec): boolean {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  if (length2 === 0) return false
  const along = ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2
  const off = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / length2
  return along > LINE_SLACK && along < 1 - LINE_SLACK && off <= LINE_SLACK
}

function collinear([a, b, c]: Vec[]): boolean {
  return strictlyBetween(a, b, c) || strictlyBetween(b, a, c) || strictlyBetween(c, a, b)
}

function distanceToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

function contains(outline: Vec[], p: Vec): boolean {
  let inside = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i]
    const b = outline[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

function area(outline: Vec[]): number {
  let sum = 0
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    sum += (outline[j].x + outline[i].x) * (outline[j].y - outline[i].y)
  }
  return Math.abs(sum) / 2
}
