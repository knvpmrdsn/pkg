"use strict";
const $ = (id) => document.getElementById(id);
const defaults = {
    offset: [0, 0, 0],
    size: [1, 1, 1],
    angles: [0, 0, 0],
    p1: [-105, -65, -46],
    p2: [100, 45, 103],
};
const names = ["Перенос", "Масштаб", "Поворот, °", "P₁", "P₂"];
for (const id of ["controls", "points"]) {
    $(id).innerHTML =
        '<div class="coords"><span></span><span>X</span><span>Y</span><span>Z</span></div>';
}
Object.entries(defaults).forEach(([key, values], i) => {
    const row = document.createElement("div");
    row.className = "row";
    row.id = key;
    row.append(names[i]);
    values.forEach((value, j) => {
        const input = document.createElement("input");
        input.type = "number";
        input.step = [5, 0.1, 5, 5, 5][i];
        input.value = value;
        input.setAttribute("aria-label", names[i] + " " + "XYZ"[j]);
        row.append(input);
    });
    $(i < 3 ? "controls" : "points").append(row);
});
const initialCamera = { az: -1.04, el: 0.78, zoom: 1, focus: false };
const view = { ...initialCamera, axis: true, wire: false };
let mesh = generate(13),
    scene,
    params,
    frame;
function render() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
        drawView($("orbit"), null, mesh, scene, params, view);
        drawView($("xy"), [0, 1], mesh, scene, params, view);
        drawView($("xz"), [0, 2], mesh, scene, params, view);
        drawView($("yz"), [1, 2], mesh, scene, params, view);
        $("zoom").textContent = Math.round(view.zoom * 100) + " %";
    });
}
const fmt = (x, n = 2) => Number(x.toFixed(n)).toString();
function update() {
    const next = { turn: $("turn").valueAsNumber };
    for (const key of Object.keys(defaults)) {
        next[key] = Array.from($(key).querySelectorAll("input"), (e) => e.valueAsNumber);
    }
    let error = "";
    if (
        !Object.values(next)
            .flat()
            .every((x) => Number.isFinite(x) && Math.abs(x) <= 1e6)
    )
        error = "Введите числа от −1 000 000 до 1 000 000.";
    else if (next.size.includes(0)) error = "Масштаб по каждой оси должен отличаться от нуля.";
    else if (Math.hypot(...sub(next.p2, next.p1)) < 1e-8)
        error = "Точки P₁ и P₂ должны различаться.";
    $("error").textContent = error;
    if (!error) params = next;
    scene = transform(mesh, params);
    const m = mesh;
    $("topology").textContent = (m.valid ? "✓ " : "! ") + "V − E + F = " + m.euler;
    const stats = {
        "Вершины V": m.vertices.length,
        "Рёбра E": m.edges.length,
        "Грани F": m.triangles.length,
        "Центр (X, Y, Z)": scene.center.map((x) => fmt(x)).join("  ·  "),
        Площадь: fmt(scene.area),
    };
    $("stats").innerHTML = Object.entries(stats)
        .map(([k, v]) => "<div>" + k + "<b>" + v + "</b></div>")
        .join("");
    $("shape").innerHTML = [
        "Зубья " + m.N,
        "Углы паза " + m.M,
        "Rₒᵤₜ " + m.outer,
        "Rᵢₙ " + m.inner,
        "Радиус паза " + m.hole,
        "Сдвиг (" + m.dx + ", " + m.dy + ")",
        "H " + m.height,
        "Закрутка " + m.twist + "°",
        "Сужение " + m.taper,
    ]
        .map((t) => "<span>" + t + "</span>")
        .join("");
    $("matrix").innerHTML = scene.matrix
        .map(
            (row) =>
                "<tr>" +
                row
                    .map((x) => {
                        const text = fmt(x, 4);
                        return (
                            '<td title="' +
                            x +
                            '">' +
                            (text.length > 8 ? x.toExponential(2) : text) +
                            "</td>"
                        );
                    })
                    .join("") +
                "</tr>",
        )
        .join("");
    render();
}
$("generator").onsubmit = (e) => {
    e.preventDefault();
    mesh = generate($("seed").valueAsNumber);
    update();
};
$("shuffle").onclick = () => {
    $("seed").value = Math.floor(Math.random() * 100000);
    $("generator").requestSubmit();
};
document.querySelector("aside").oninput = (e) => {
    if (e.target === $("slider")) $("turn").value = e.target.value;
    else if (e.target === $("turn")) $("slider").value = e.target.value;
    update();
};
$("reset").onclick = () => {
    for (const [key, values] of Object.entries(defaults)) {
        $(key)
            .querySelectorAll("input")
            .forEach((input, i) => (input.value = values[i]));
    }
    $("turn").value = $("slider").value = 0;
    $("home").click();
    update();
};
for (const key of ["axis", "wire", "focus"]) {
    $(key).onclick = () => {
        view[key] = !view[key];
        $(key).setAttribute("aria-pressed", String(view[key]));
        render();
    };
}
$("home").onclick = () => {
    Object.assign(view, initialCamera);
    $("focus").setAttribute("aria-pressed", "false");
    render();
};
const canvas = $("orbit");
let drag = null;
canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, az: view.az, el: view.el };
};
canvas.onpointermove = (e) => {
    if (!drag) return;
    view.az = drag.az - (e.clientX - drag.x) * 0.009;
    view.el = Math.min(1.55, Math.max(-1.55, drag.el + (e.clientY - drag.y) * 0.009));
    render();
};
canvas.onlostpointercapture = canvas.onpointerup = canvas.onpointercancel = () => (drag = null);
canvas.addEventListener(
    "wheel",
    (e) => {
        e.preventDefault();
        view.zoom = Math.min(2.2, Math.max(0.35, view.zoom * Math.exp(-e.deltaY * 0.001)));
        render();
    },
    { passive: false },
);
update();
new ResizeObserver(render).observe(document.querySelector(".views"));
