function weilerAthertonSimple(subject, w) {
    let S = subject.map(p => ({ ...p }));

    if (polygonArea(S) < 0) {
        S.reverse();
    }

    let C = [
        { x: w.xmin, y: w.ymin },
        { x: w.xmax, y: w.ymin },
        { x: w.xmax, y: w.ymax },
        { x: w.xmin, y: w.ymax }
    ];

    const records = [];

    for (let i = 0; i < S.length; i++) {
        for (let j = 0; j < C.length; j++) {
            const a = S[i];
            const b = S[(i + 1) % S.length];
            const c = C[j];
            const d = C[(j + 1) % C.length];

            const rx = b.x - a.x;
            const ry = b.y - a.y;
            const sx = d.x - c.x;
            const sy = d.y - c.y;

            const den = crossV(rx, ry, sx, sy);

            if (Math.abs(den) < EPS) {
                continue;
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

            if (
                t < -EPS || t > 1 + EPS
                || u < -EPS || u > 1 + EPS
            ) {
                continue;
            }

            t = Math.max(0, Math.min(1, t));
            u = Math.max(0, Math.min(1, u));

            let si = i;
            let cj = j;

            if (t >= 1 - EPS) {
                si = (i + 1) % S.length;
                t = 0;
            }

            if (u >= 1 - EPS) {
                cj = (j + 1) % C.length;
                u = 0;
            }

            const pp = {
                x: a.x + (b.x - a.x) * (si === i ? t : 1),
                y: a.y + (b.y - a.y) * (si === i ? t : 1)
            };

            const aa = S[si];
            const bb = S[(si + 1) % S.length];

            let tt = t;

            if (si !== i) {
                tt = 0;
            }

            const p = {
                x: aa.x + (bb.x - aa.x) * tt,
                y: aa.y + (bb.y - aa.y) * tt
            };

            if (
                records.some(r =>
                    Math.hypot(
                        r.p.x - p.x,
                        r.p.y - p.y
                    ) < EPS
                )
            ) {
                continue;
            }

            records.push({
                p,
                si,
                t: tt,
                cj,
                u
            });
        }
    }

    const hasProperCrossing = records.some(r =>
        r.t > EPS
        && r.t < 1 - EPS
        && r.u > EPS
        && r.u < 1 - EPS
    );

    if (!hasProperCrossing) {
        if (S.every(p => pointInRect(p, w))) {
            return [S];
        }

        if (C.every(p => pointInRingInclusive(p, S))) {
            return [C];
        }

        return clipBoundaryDegeneracy(S, w);
    }

    function build(P, side) {
        const out = [];

        for (let i = 0; i < P.length; i++) {
            const rs = records
                .filter(r => side === 's' ? r.si === i : r.cj === i)
                .sort((a, b) =>
                    (side === 's' ? a.t : a.u)
                    - (side === 's' ? b.t : b.u)
                );

            const first = rs.find(r =>
                Math.abs(side === 's' ? r.t : r.u) < EPS
            );

            let node = {
                p: first ? first.p : { ...P[i] },
                inter: !!first,
                rec: first,
                visited: false
            };

            out.push(node);

            if (first) {
                if (side === 's') {
                    first.sn = node;
                } else {
                    first.cn = node;
                }
            }

            for (const r of rs) {
                const t = side === 's' ? r.t : r.u;

                if (t > EPS) {
                    let n = {
                        p: r.p,
                        inter: true,
                        rec: r,
                        visited: false
                    };

                    out.push(n);

                    if (side === 's') {
                        r.sn = n;
                    } else {
                        r.cn = n;
                    }
                }
            }
        }

        for (let i = 0; i < out.length; i++) {
            out[i].next = out[(i + 1) % out.length];
            out[i].prev = out[(i - 1 + out.length) % out.length];
        }

        return out;
    }

    const sl = build(S, 's');
    const cl = build(C, 'c');

    for (const r of records) {
        r.sn.neighbor = r.cn;
        r.cn.neighbor = r.sn;
    }

    for (const r of records) {
        const si = r.si;
        const t = r.t;

        const a = S[si];
        const b = S[(si + 1) % S.length];

        let dt = Math.min(
            1e-4,
            Math.max(1e-8, (1 - t) * 0.25)
        );

        let ps = {
            x: a.x + (b.x - a.x) * (t + dt),
            y: a.y + (b.y - a.y) * (t + dt)
        };

        r.sn.entry = pointInRect(ps, w);

        const cj = r.cj;
        const u = r.u;

        const c = C[cj];
        const d = C[(cj + 1) % C.length];

        let du = Math.min(
            1e-4,
            Math.max(1e-8, (1 - u) * 0.25)
        );

        let pc = {
            x: c.x + (d.x - c.x) * (u + du),
            y: c.y + (d.y - c.y) * (u + du)
        };

        r.cn.entry = pointInRing(pc, S);
    }

    const output = [];

    for (const start of sl.filter(n => n.inter && n.entry)) {
        if (start.visited) {
            continue;
        }

        const path = [];
        let current = start;
        let guard = 0;

        start.visited = true;
        start.neighbor.visited = true;

        path.push(current.p);

        while (guard++ < records.length * 4 + 20) {
            let n = current.next;

            while (
                (!n.inter || n.entry)
                && guard++ < records.length * 4 + 20
            ) {
                path.push(n.p);
                n = n.next;
            }

            if (!n.inter) {
                break;
            }

            if (!samePoint(path[path.length - 1], n.p)) {
                path.push(n.p);
            }

            n.visited = true;
            n.neighbor.visited = true;

            current = n.neighbor;

            if (current === start) {
                break;
            }
        }

        if (path.length > 2) {
            if (samePoint(path[0], path[path.length - 1])) {
                path.pop();
            }

            if (Math.abs(polygonArea(path)) > EPS) {
                output.push(path);
            }
        }
    }

    if (!output.length) {
        const corners = [
            { x: w.xmin, y: w.ymin },
            { x: w.xmax, y: w.ymin },
            { x: w.xmax, y: w.ymax },
            { x: w.xmin, y: w.ymax }
        ];

        if (corners.every(p => pointInRingInclusive(p, S))) {
            return [C];
        }

        if (S.every(p => pointInRect(p, w))) {
            return [S];
        }
    }

    return output;
}

function inside(p, edge, w) {
    if (edge === 0) {
        return p.x >= w.xmin - EPS;
    }

    if (edge === 1) {
        return p.x <= w.xmax + EPS;
    }

    if (edge === 2) {
        return p.y >= w.ymin - EPS;
    }

    return p.y <= w.ymax + EPS;
}

function intersect(s, e, edge, w) {
    let t;

    if (edge < 2) {
        const x = edge === 0 ? w.xmin : w.xmax;

        t = (x - s.x) / (e.x - s.x);

        return {
            x,
            y: s.y + t * (e.y - s.y)
        };
    }

    const y = edge === 2 ? w.ymin : w.ymax;

    t = (y - s.y) / (e.y - s.y);

    return {
        x: s.x + t * (e.x - s.x),
        y
    };
}

function clipBoundaryDegeneracy(input, w) {
    let out = input.map(p => ({ ...p }));

    for (let edge = 0; edge < 4; edge++) {
        const src = out;
        out = [];

        if (!src.length) {
            break;
        }

        let S = src[src.length - 1];

        for (const E of src) {
            const si = inside(S, edge, w);
            const ei = inside(E, edge, w);

            if (ei) {
                if (!si) {
                    out.push(intersect(S, E, edge, w));
                }

                out.push(E);

            } else if (si) {
                out.push(intersect(S, E, edge, w));
            }

            S = E;
        }
    }

    const clean = [];

    for (const p of out) {
        if (
            !clean.length
            || !samePoint(clean[clean.length - 1], p)
        ) {
            clean.push(p);
        }
    }

    if (
        clean.length > 1
        && samePoint(clean[0], clean[clean.length - 1])
    ) {
        clean.pop();
    }

    return clean.length >= 3
        && Math.abs(polygonArea(clean)) > EPS
            ? [clean]
            : [];
}

function samePoint(a, b) {
    return Math.hypot(
        a.x - b.x,
        a.y - b.y
    ) < EPS;
}

function clipPolygonWA(ring, window) {
    const faces = splitSelfIntersections(ring);
    const pieces = [];

    for (const face of faces) {
        pieces.push(
            ...weilerAthertonSimple(face, window)
        );
    }

    return pieces.filter(p =>
        p.length >= 3
        && Math.abs(polygonArea(p)) > EPS
    );
}