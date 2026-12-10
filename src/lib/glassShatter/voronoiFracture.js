/**
 * Voronoi Glass Fracture Engine
 *
 * Generates radially-graded Voronoi shards around an exact impact point,
 * clipped seamlessly to the viewport via Sutherland-Hodgman half-plane clipping.
 * Every pixel in the viewport maps to one shard with zero gaps or overlaps.
 */

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function polygonSignedArea(vertices) {
  let area = 0;
  for (let i = 0; i < vertices.length; i += 1) {
    const [x1, y1] = vertices[i];
    const [x2, y2] = vertices[(i + 1) % vertices.length];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

function polygonCentroid(vertices) {
  let areaSum = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < vertices.length; i += 1) {
    const [x1, y1] = vertices[i];
    const [x2, y2] = vertices[(i + 1) % vertices.length];
    const cross = x1 * y2 - x2 * y1;
    areaSum += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }

  if (Math.abs(areaSum) < 1e-4) {
    const sum = vertices.reduce(
      (acc, [x, y]) => [acc[0] + x, acc[1] + y],
      [0, 0],
    );
    return [sum[0] / vertices.length, sum[1] / vertices.length];
  }

  const factor = 1 / (3 * areaSum);
  return [cx * factor, cy * factor];
}

/**
 * Clips a convex polygon against the half-plane closer to siteA than siteB.
 */
function clipPolygonByBisector(poly, siteA, siteB) {
  if (poly.length < 3) return [];

  const [ax, ay] = siteA;
  const [bx, by] = siteB;
  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;
  const nx = ax - bx;
  const ny = ay - by;

  const output = [];
  for (let i = 0; i < poly.length; i += 1) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    const f1 = (p1[0] - mx) * nx + (p1[1] - my) * ny;
    const f2 = (p2[0] - mx) * nx + (p2[1] - my) * ny;
    const in1 = f1 >= -1e-6;
    const in2 = f2 >= -1e-6;

    if (in1 && in2) {
      output.push(p2);
    } else if (in1 && !in2) {
      const denom = f1 - f2;
      if (Math.abs(denom) > 1e-8) {
        const t = f1 / denom;
        output.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])]);
      }
    } else if (!in1 && in2) {
      const denom = f1 - f2;
      if (Math.abs(denom) > 1e-8) {
        const t = f1 / denom;
        output.push([p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])]);
      }
      output.push(p2);
    }
  }

  return output;
}

/**
 * Generates radially concentrated Voronoi seeds around the impact point,
 * creating small jagged splinters near the strike and broad plates further away.
 */
export function generateFractureSites({
  width,
  height,
  impactX,
  impactY,
  shardCount = 92,
}) {
  const sites = [];
  const maxDim = Math.hypot(width, height);
  const cx = clamp(impactX, 8, width - 8);
  const cy = clamp(impactY, 8, height - 8);

  // Impact core site + tight inner radial rings
  sites.push([cx, cy]);

  const rings = [
    { ratioStart: 0.018, ratioEnd: 0.07, share: 0.22 },
    { ratioStart: 0.075, ratioEnd: 0.21, share: 0.30 },
    { ratioStart: 0.22, ratioEnd: 0.48, share: 0.28 },
    { ratioStart: 0.49, ratioEnd: 0.96, share: 0.20 },
  ];

  const remaining = Math.max(24, shardCount - 1);

  for (let rIdx = 0; rIdx < rings.length; rIdx += 1) {
    const ring = rings[rIdx];
    const count = Math.max(4, Math.round(remaining * ring.share));
    const angleOffset = Math.random() * Math.PI * 2;

    for (let i = 0; i < count; i += 1) {
      const baseAngle = angleOffset + (i / count) * Math.PI * 2;
      const angle = baseAngle + (Math.random() - 0.5) * ((Math.PI * 2) / count) * 0.72;
      const radiusRatio =
        ring.ratioStart + Math.random() * (ring.ratioEnd - ring.ratioStart);
      const radius = radiusRatio * maxDim * 0.62;

      const sx = clamp(cx + Math.cos(angle) * radius, 4, width - 4);
      const sy = clamp(cy + Math.sin(angle) * radius, 4, height - 4);

      const tooClose = sites.some(
        ([px, py]) => (px - sx) * (px - sx) + (py - sy) * (py - sy) < 36,
      );
      if (!tooClose) {
        sites.push([sx, sy]);
      }
    }
  }

  // Ensure corner regions always receive clean fracture plates
  const corners = [
    [width * 0.08, height * 0.08],
    [width * 0.92, height * 0.08],
    [width * 0.92, height * 0.92],
    [width * 0.08, height * 0.92],
  ];
  for (const [kx, ky] of corners) {
    const hasNearby = sites.some(
      ([px, py]) => (px - kx) * (px - kx) + (py - ky) * (py - ky) < 6400,
    );
    if (!hasNearby) {
      sites.push([
        kx + (Math.random() - 0.5) * 40,
        ky + (Math.random() - 0.5) * 40,
      ]);
    }
  }

  return sites;
}

/**
 * Computes clipped Voronoi glass shards for the entire viewport.
 */
export function computeVoronoiShards({
  width,
  height,
  impactX,
  impactY,
  shardCount = 92,
}) {
  const sites = generateFractureSites({
    width,
    height,
    impactX,
    impactY,
    shardCount,
  });

  const bounds = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];

  const maxDist = Math.max(
    1,
    Math.hypot(
      Math.max(impactX, width - impactX),
      Math.max(impactY, height - impactY),
    ),
  );

  const shards = [];

  for (let i = 0; i < sites.length; i += 1) {
    const siteA = sites[i];
    let cell = bounds;

    for (let j = 0; j < sites.length; j += 1) {
      if (i === j) continue;
      cell = clipPolygonByBisector(cell, siteA, sites[j]);
      if (cell.length < 3) break;
    }

    if (cell.length < 3) continue;

    let area = polygonSignedArea(cell);
    const ordered = area >= 0 ? cell : [...cell].reverse();
    area = Math.abs(area);
    if (area < 4) continue;

    const [cx, cy] = polygonCentroid(ordered);
    const dx = cx - impactX;
    const dy = cy - impactY;
    const dist = Math.hypot(dx, dy);
    const distNorm = clamp(dist / maxDist, 0, 1);

    let dirX;
    let dirY;
    if (dist > 1e-3) {
      dirX = dx / dist;
      dirY = dy / dist;
    } else {
      const a = Math.random() * Math.PI * 2;
      dirX = Math.cos(a);
      dirY = Math.sin(a);
    }

    shards.push({
      id: i,
      vertices: ordered,
      centroid: [cx, cy],
      area,
      distNorm,
      dir: [dirX, dirY],
    });
  }

  return shards;
}

/**
 * Builds crisp crack lines along Voronoi edges near the impact plus fine
 * radial spiderweb fractures for the initial strike flash.
 */
export function generateCrackSegments({ shards, impactX, impactY, maxRadius }) {
  const seen = new Set();
  const segments = [];

  for (const shard of shards) {
    if (shard.distNorm > 0.72) continue;
    const verts = shard.vertices;
    for (let i = 0; i < verts.length; i += 1) {
      const [x1, y1] = verts[i];
      const [x2, y2] = verts[(i + 1) % verts.length];
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const d = Math.hypot(mx - impactX, my - impactY);
      if (d > maxRadius) continue;

      const k1 = `${Math.round(x1)},${Math.round(y1)}`;
      const k2 = `${Math.round(x2)},${Math.round(y2)}`;
      const edgeKey = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      if (seen.has(edgeKey)) continue;
      seen.add(edgeKey);

      const strength = clamp(1 - d / maxRadius, 0.12, 1);
      segments.push({ x1, y1, x2, y2, strength });
    }
  }

  // Primary radial fracture rays originating from exact impact coordinate
  const rayCount = 14;
  for (let i = 0; i < rayCount; i += 1) {
    const angle = (i / rayCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
    const length = maxRadius * (0.22 + Math.random() * 0.45);
    const steps = 3;
    let px = impactX;
    let py = impactY;

    for (let s = 1; s <= steps; s += 1) {
      const segLen = (length / steps) * s;
      const jitter = (Math.random() - 0.5) * 0.18;
      const nx = impactX + Math.cos(angle + jitter) * segLen;
      const ny = impactY + Math.sin(angle + jitter) * segLen;
      segments.push({
        x1: px,
        y1: py,
        x2: nx,
        y2: ny,
        strength: clamp(1.05 - s * 0.24, 0.2, 1),
      });
      px = nx;
      py = ny;
    }
  }

  return segments;
}
