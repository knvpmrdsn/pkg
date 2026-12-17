function crossV(ax, ay, bx, by) {
    return ax * by - ay * bx;
}

function polygonArea(poly) {
    let area = 0;

    for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];

        area += a.x * b.y - b.x * a.y;
    }

    return area / 2;
}

function pointOnSegment(p, a, b) {
    const cr = Math.abs(
        crossV(
            b.x - a.x,
            b.y - a.y,
            p.x - a.x,
            p.y - a.y
        )
    );

    return cr < EPS
        && p.x >= Math.min(a.x, b.x) - EPS
        && p.x <= Math.max(a.x, b.x) + EPS
        && p.y >= Math.min(a.y, b.y) - EPS
        && p.y <= Math.max(a.y, b.y) + EPS;
}

function pointInRing(p, ring) {
    let inside = false;

    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i];
        const b = ring[j];

        if (pointOnSegment(p, a, b)) {
            return true;
        }

        if (
            ((a.y > p.y) !== (b.y > p.y))
            && (
                p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x
            )
        ) {
            inside = !inside;
        }
    }

    return inside;
}

function segmentIntersection(a, b, c, d, includeEnds = true) {
    const rx = b.x - a.x;
    const ry = b.y - a.y;
    const sx = d.x - c.x;
    const sy = d.y - c.y;

    const den = crossV(rx, ry, sx, sy);

    if (Math.abs(den) < EPS) {
        return null;
    }

    let t = crossV(
        c.x - a.x,
        c.y - a.y,
        sx,
        sy
    ) / den;

    let u = crossV(
        c.x - a.x,
        c.y - a.y,
        rx,
        ry
    ) / den;

    const lo = includeEnds ? -EPS : EPS;
    const hi = includeEnds ? 1 + EPS : 1 - EPS;

    if (t < lo || t > hi || u < lo || u > hi) {
        return null;
    }

    t = Math.max(0, Math.min(1, t));
    u = Math.max(0, Math.min(1, u));

    return {
        t,
        u,
        p: {
            x: a.x + t * rx,
            y: a.y + t * ry
        }
    };
}

function splitSelfIntersections(input) {
    const P = input.map(p => ({ ...p }));
    const n = P.length;

    if (n < 4) {
        return [P];
    }

    const splits = Array.from(
        { length: n },
        (_, i) => [
            { t: 0, p: P[i] },
            { t: 1, p: P[(i + 1) % n] }
        ]
    );

    let found = 0;

    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            if (
                j === i
                || j === (i + 1) % n
                || i === (j + 1) % n
            ) {
                continue;
            }

            const hit = segmentIntersection(
                P[i],
                P[(i + 1) % n],
                P[j],
                P[(j + 1) % n],
                false
            );

            if (hit) {
                splits[i].push({
                    t: hit.t,
                    p: hit.p
                });

                splits[j].push({
                    t: hit.u,
                    p: hit.p
                });

                found++;
            }
        }
    }

    if (!found) {
        return [P];
    }

    const vertices = [];
    const lookup = new Map();
    const adj = [];

    const getId = p => {
        const key =
            Math.round(p.x / EPS) + ','
            + Math.round(p.y / EPS);

        if (lookup.has(key)) {
            return lookup.get(key);
        }

        const id = vertices.length;

        vertices.push({
            x: p.x,
            y: p.y
        });

        lookup.set(key, id);
        adj.push(new Set());

        return id;
    };

    for (let i = 0; i < n; i++) {
        const list = splits[i].sort((a, b) => a.t - b.t);
        const ids = [];

        for (const item of list) {
            const id = getId(item.p);

            if (ids[ids.length - 1] !== id) {
                ids.push(id);
            }
        }

        for (let k = 0; k < ids.length - 1; k++) {
            const a = ids[k];
            const b = ids[k + 1];

            if (a !== b) {
                adj[a].add(b);
                adj[b].add(a);
            }
        }
    }

    const angles = adj.map((set, i) =>
        [...set].sort((a, b) =>
            Math.atan2(
                vertices[a].y - vertices[i].y,
                vertices[a].x - vertices[i].x
            ) - Math.atan2(
                vertices[b].y - vertices[i].y,
                vertices[b].x - vertices[i].x
            )
        )
    );

    const visited = new Set();
    const faces = [];

    const key = (a, b) => a + '>' + b;

    for (let u = 0; u < vertices.length; u++) {
        for (const v of adj[u]) {
            if (visited.has(key(u, v))) {
                continue;
            }

            let a = u;
            let b = v;
            let face = [];
            let guard = 0;

            while (guard++ < vertices.length * vertices.length * 2) {
                if (visited.has(key(a, b))) {
                    break;
                }

                visited.add(key(a, b));
                face.push(vertices[a]);

                const around = angles[b];
                const back = around.indexOf(a);

                if (back < 0 || !around.length) {
                    break;
                }

                const next = around[
                    (back - 1 + around.length) % around.length
                ];

                a = b;
                b = next;

                if (a === u && b === v) {
                    break;
                }
            }

            if (face.length >= 3 && polygonArea(face) > EPS) {
                const p0 = face[0];
                const p1 = face[1];

                const dx = p1.x - p0.x;
                const dy = p1.y - p0.y;

                const len = Math.hypot(dx, dy) || 1;

                const sample = {
                    x: (p0.x + p1.x) / 2 - dy / len * EPS * 100,
                    y: (p0.y + p1.y) / 2 + dx / len * EPS * 100
                };

                if (pointInRing(sample, P)) {
                    faces.push(face);
                }
            }
        }
    }

    return faces.length ? faces : [P];
}

function pointInRect(p, w) {
    return p.x >= w.xmin - EPS
        && p.x <= w.xmax + EPS
        && p.y >= w.ymin - EPS
        && p.y <= w.ymax + EPS;
}

function pointInRingInclusive(p, P) {
    if (
        P.some((a, i) =>
            pointOnSegment(p, a, P[(i + 1) % P.length])
        )
    ) {
        return true;
    }

    return pointInRing(p, P);
}