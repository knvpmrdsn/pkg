"use strict";
const axes = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
];
const colors = ["#ff888f", "#62e4c9", "#84b8ff"];
function drawView(canvas, plane, mesh, scene, params, view) {
    const W = canvas.clientWidth,
        H = canvas.clientHeight;
    if (!W || !H) return;
    const dpi = Math.min(devicePixelRatio, 2);
    canvas.width = W * dpi;
    canvas.height = H * dpi;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpi, dpi);
    const { points, faces } = scene;
    function line(a, b, color, width = 1) {
        if (!a || !b) return;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
    }
    function label(t, x, y, color = "#849bb5") {
        ctx.font = "11px monospace";
        ctx.fillStyle = color;
        ctx.fillText(t, x, y);
    }
    let project, eye, direction, target, distance;
    const center = [0, 1, 2].map((i) => {
        const values = points.map((p) => p[i]);
        return (Math.min(...values) + Math.max(...values)) / 2;
    });
    const radius = Math.max(...points.map((p) => Math.hypot(...sub(p, center))));
    if (!plane) {
        const { az, el, zoom } = view;
        const ray = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)];
        target = view.focus ? center : [0, 0, mesh.height / 2];
        distance = Math.max(
            1.04 * radius + Math.hypot(...sub(center, target)),
            (view.focus ? radius * 3.1 : 320) * Math.max(1, H / W),
        );
        eye = add(target, scale(ray, distance));
        const vp = product(
            perspective(
                (360 / Math.PI) * Math.atan(Math.tan(rad(22)) / zoom),
                W / H,
                Math.min(0.1, distance / 100),
                distance * 6,
            ),
            lookAt(eye, target, [0, 0, 1]),
        );
        project = (p) => {
            const [x, y, z, w] = vector(vp, [...p, 1]);
            if (w <= 0 || Math.abs(z) > w) return null;
            return [((1 + x / w) * W) / 2, ((1 - y / w) * H) / 2, z / w];
        };
        for (let i = -500; i <= 500; i += 25) {
            const color = i % 100 === 0 ? "#34496188" : "#34496142";
            line(project([i, -500, -44]), project([i, 500, -44]), color);
            line(project([-500, i, -44]), project([500, i, -44]), color);
        }
        const origin = [43, H - 73];
        const basis = lookAt(eye, target, [0, 0, 1]);
        axes.forEach((v, i) => {
            const [x, y] = vector(basis, [...v, 0]);
            line(origin, [origin[0] + x * 25, origin[1] - y * 25], colors[i], 2);
            label("XYZ"[i], origin[0] + x * 34 - 3, origin[1] - y * 34 + 4, colors[i]);
        });
    } else {
        const [u, v] = plane;
        direction = cross(axes[u], axes[v]);
        const bounds = [u, v].map((i) => {
            const a = [0, ...points.map((p) => p[i])];
            return [Math.min(...a), Math.max(...a)];
        });
        const [[l, r], [b, t]] = bounds;
        const s = Math.min((W - 50) / (r - l), (H - 64) / (t - b));
        const ox = W / 2 - (s * (l + r)) / 2,
            oy = H / 2 + 11 + (s * (b + t)) / 2;
        project = (p) => [ox + s * p[u], oy - s * p[v], -dot(p, direction)];
        const base = 10 ** Math.floor(Math.log10(30 / s));
        const step = [1, 2, 5, 10].find((i) => i * base * s >= 30) * base;
        const g = s * step;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 35, W, H - 35);
        ctx.clip();
        for (let x = ox % g; x < W; x += g) line([x, 35], [x, H], "#293b50");
        for (let y = oy % g; y < H; y += g) line([0, y], [W, y], "#293b50");
        line([0, oy], [W, oy], colors[u] + "aa");
        line([ox, 35], [ox, H], colors[v] + "aa");
        ctx.restore();
        label("XYZ"[u], W - 13, oy - 5, colors[u]);
        label("XYZ"[v], ox + 6, 45, colors[v]);
        label("Шаг " + Number(step.toPrecision(3)), W - 68, 24);
    }
    const screen = points.map(project);
    const visible = [];
    for (const f of faces) {
        const [a, b, c] = f.indices;
        const sight = eye ? sub(eye, points[a]) : direction;
        if (dot(f.normal, sight) <= 0) continue;
        const depth = (screen[a][2] + screen[b][2] + screen[c][2]) / 3;
        visible.push({ f, depth });
    }
    visible.sort((a, b) => b.depth - a.depth);
    for (const { f } of visible) {
        const [a, b, c] = f.indices.map((i) => screen[i]);
        const side = f.id - mesh.caps;
        const palette = ["#2788bb", "#176da1", "#3da4cb", "#267eaa"];
        const color =
            side < 0
                ? "#70d6ea"
                : side < 2 * mesh.n
                  ? palette[side % 4]
                  : ["#164365", "#21587b"][side % 2];
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = view.wire ? "#10283e" : color;
        ctx.lineWidth = view.wire ? 1.1 : 1;
        ctx.stroke();
    }
    if (!plane && view.axis) {
        const u = unit(sub(params.p2, params.p1));
        const a = project(params.p1),
            b = project(params.p2);
        const mid = scale(add(params.p1, params.p2), 0.5);
        const nearest = add(mid, scale(u, dot(sub(target, mid), u)));
        const span = Math.min(distance * 0.88, Math.max(160, radius * 1.35));
        const start = project(sub(nearest, scale(u, span)));
        const end = project(add(nearest, scale(u, span)));
        ctx.setLineDash([6, 5]);
        line(start, end, "#ffd078", 2);
        ctx.setLineDash([]);
        [a, b].forEach((p, i) => {
            if (!p) return;
            ctx.fillStyle = "#ffce73";
            ctx.beginPath();
            ctx.arc(p[0], p[1], 4, 0, 2 * Math.PI);
            ctx.fill();
            ctx.strokeStyle = "#65441a";
            ctx.stroke();
            label("P" + (i + 1), p[0] + 7, p[1] - 4, "#ffce73");
        });
    }
}
