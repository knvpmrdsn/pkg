"use strict";
function randomSource(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let x = Math.imul(state ^ (state >>> 15), 1 | state);
        x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
        return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
}
function cap(vertices, n, m) {
    const loop = [
        0,
        n,
        ...Array.from({ length: m }, (_, i) => n + m - i - 1),
        0,
        ...Array.from({ length: n - 1 }, (_, i) => i + 1),
    ];
    const area = (a, b, c) =>
        cross(sub(vertices[b], vertices[a]), sub(vertices[c], vertices[a]))[2];
    const faces = [];
    while (loop.length > 2) {
        const i = loop.findIndex((b, j) => {
            const a = loop.at(j - 1),
                c = loop[(j + 1) % loop.length];
            if (area(a, b, c) <= 1e-8) return false;
            if (
                loop.some(
                    (p) =>
                        p !== a &&
                        p !== b &&
                        p !== c &&
                        area(a, b, p) >= -1e-8 &&
                        area(b, c, p) >= -1e-8 &&
                        area(c, a, p) >= -1e-8,
                )
            )
                return false;
            faces.push([a, b, c]);
            return true;
        });
        if (i < 0) throw Error("Не удалось построить торец");
        loop.splice(i, 1);
    }
    return faces;
}
function generate(seed) {
    const rng = randomSource(seed);
    const int = (l, h) => l + Math.floor(rng() * (h - l + 1));
    const N = int(5, 8),
        M = int(3, 6),
        outer = 100,
        inner = int(55, 75);
    const hole = int(24, Math.floor(0.56 * inner)),
        dx = int(4, 11) * (rng() < 0.5 ? -1 : 1),
        dy = int(-9, 9);
    const height = int(40, 80),
        twist = int(15, 45),
        taper = int(75, 95) / 100;
    const n = 2 * N,
        k = n + M,
        vertices = [],
        triangles = [];
    for (let i = 0; i < k; i++) {
        const inside = i >= n;
        const a = 2 * Math.PI * (inside ? (i - n) / M : i / n);
        const r = inside ? hole : i % 2 ? inner : outer;
        vertices.push([
            r * Math.cos(a) + (inside ? dx : 0),
            r * Math.sin(a) + (inside ? dy : 0),
            0,
            1,
        ]);
    }
    const rear = product(
        translation([0, 0, height]),
        rotation([0, 0, 1], twist),
        scaling([taper, taper, 1]),
    );
    vertices.push(...vertices.map((v) => vector(rear, v)));
    for (const [a, b, c] of cap(vertices, n, M)) {
        triangles.push([c, b, a], [a + k, b + k, c + k]);
    }
    const caps = triangles.length;
    for (let i = 0; i < k; i++) {
        const j = i === n - 1 ? 0 : i === k - 1 ? n : i + 1;
        if (i < n) triangles.push([i, j, i + k], [j, j + k, i + k]);
        else triangles.push([i, i + k, j], [j, i + k, j + k]);
    }
    const pairs = new Map();
    for (const face of triangles)
        face.forEach((a, i) => {
            const b = face[(i + 1) % 3],
                key = Math.min(a, b) * vertices.length + Math.max(a, b);
            if (!pairs.has(key)) pairs.set(key, [a, b, 0, 0]);
            const edge = pairs.get(key);
            edge[2]++;
            edge[3] += a < b ? 1 : -1;
        });
    const edges = Array.from(pairs.values(), (e) => e.slice(0, 2));
    const euler = vertices.length - edges.length + triangles.length;
    const valid = euler === 0 && [...pairs.values()].every((e) => e[2] === 2 && e[3] === 0);
    return {
        vertices,
        triangles,
        edges,
        euler,
        valid,
        caps,
        n,
        N,
        M,
        inner,
        outer,
        hole,
        dx,
        dy,
        height,
        twist,
        taper,
    };
}
function transform(mesh, params) {
    const matrix = model(params);
    const points = mesh.vertices.map((v) => vector(matrix, v).slice(0, 3));
    const center = scale(points.reduce(add), 1 / points.length);
    const sign = Math.sign(params.size.reduce((a, b) => a * b));
    let area = 0;
    const faces = mesh.triangles.map(([i, j, k], id) => {
        const normal = scale(cross(sub(points[j], points[i]), sub(points[k], points[i])), sign);
        area += Math.hypot(...normal) / 2;
        return { indices: [i, j, k], normal, id };
    });
    return { matrix, points, faces, center, area };
}
