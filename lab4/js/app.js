const get = id => document.getElementById(id);
const board = get('board');
const grid = new VirtualGrid(300);
const painter = new GridPainter(board);
const fields = ['x0', 'y0', 'x1', 'y1', 'r'];
const methods = {
    step: RasterEngine.stepLine,
    dda: RasterEngine.ddaLine,
    line: RasterEngine.bresenhamLine,
    wu: RasterEngine.wuLine
};

let method = 'line';
const coords = { x0: -10, y0: -5, x1: 10, y1: 6, r: 7 };
const defaults = { ...coords };
let drag = null;

function draw() {
    const { x0, y0, x1, y1, r } = coords;
    const circle = method === 'circle';
    const same = circle ? r === 0 : x0 === x1 && y0 === y1;
    const points = [
        { name: circle ? 'C' : 'A', x: x0, y: y0, text: `(${x0}, ${y0})`, above: !circle && y0 > y1 }
    ];
    if (!same) {
        points.push(circle
            ? { name: 'R', x: x0 + r, y: y0, text: String(r), above: true }
            : { name: 'B', x: x1, y: y1, text: `(${x1}, ${y1})`, above: y1 >= y0 });
    }
    painter.draw(grid, points);
    get('scale').textContent = painter.scale.toLocaleString('ru-RU') + ' px';
    get('plus').disabled = painter.scale >= painter.maxScale;
    get('minus').disabled = painter.scale <= 0.5;
    board.setAttribute('aria-label', points.map(p => p.name + ' ' + p.text).join(', '));
}

function calculate(fit = false) {
    const { x0, y0, x1, y1, r } = coords;
    grid.clear();
    if (method === 'circle') {
        RasterEngine.bresenhamCircle(x0, y0, r, grid);
    } else {
        methods[method](x0, y0, x1, y1, grid);
    }
    if (fit) painter.fit(coords, method === 'circle');
    draw();
}

function updateInputs() {
    for (const id of fields) get(id).value = coords[id];
}

function selectMethod(next) {
    const wasCircle = method === 'circle';
    const circle = next === 'circle';
    if (circle !== wasCircle) {
        [coords.x0, center.x] = [center.x, coords.x0];
        [coords.y0, center.y] = [center.y, coords.y0];
    }
    method = next;
    for (const button of get('methods').children) {
        button.setAttribute('aria-pressed', button.dataset.method === method);
    }
    get('end').hidden = circle;
    get('radius').hidden = !circle;
    get('aName').textContent = circle ? 'C' : 'A';
    get('alphaBox').hidden = method !== 'wu';
    get('x0').setAttribute('aria-label', circle ? 'X центра' : 'X точки A');
    get('y0').setAttribute('aria-label', circle ? 'Y центра' : 'Y точки A');
    updateInputs();
    calculate(circle !== wasCircle);
}

const center = { x: 0, y: 0 };
get('x1').setAttribute('aria-label', 'X точки B');
get('y1').setAttribute('aria-label', 'Y точки B');
for (const button of get('methods').children) {
    button.onclick = () => selectMethod(button.dataset.method);
}

function check(id, value) {
    const input = get(id);
    return Math.max(Number(input.min), Math.min(Number(input.max), Math.round(value)));
}

for (const id of fields) {
    const input = get(id);
    input.oninput = () => {
        if (!Number.isFinite(input.valueAsNumber)) return;
        coords[id] = check(id, input.valueAsNumber);
        calculate();
    };
    input.onchange = () => {
        input.value = coords[id];
        const { x0, y0, x1, y1, r } = coords;
        const circle = method === 'circle';
        const dx = circle ? r : 0;
        const a = painter.toScreen(x0 - dx, y0 + dx);
        const b = circle ? painter.toScreen(x0 + r, y0 - r) : painter.toScreen(x1, y1);
        const outside = p => p.left < 12 || p.top < 12 ||
            p.left > board.clientWidth - 12 || p.top > board.clientHeight - 12;
        if (outside(a) || outside(b)) fit();
    };
    input.onblur = () => { input.value = coords[id]; };
    input.onkeydown = event => {
        if (event.key === 'Enter') input.blur();
    };
}

function fit() {
    painter.fit(coords, method === 'circle');
    draw();
}

get('reset').onclick = () => {
    if (method === 'circle') {
        Object.assign(coords, { x0: 0, y0: 0, r: defaults.r });
    } else {
        Object.assign(coords, { ...defaults, r: coords.r });
    }
    updateInputs();
    calculate(true);
};

function zoom(direction, x = board.clientWidth / 2, y = board.clientHeight / 2) {
    painter.zoom(direction, x, y);
    draw();
}

get('minus').onclick = () => zoom(-1);
get('plus').onclick = () => zoom(1);
get('fit').onclick = fit;
board.addEventListener('wheel', event => {
    event.preventDefault();
    const rect = board.getBoundingClientRect();
    zoom(-event.deltaY, event.clientX - rect.left, event.clientY - rect.top);
    inspect(event);
}, { passive: false });

function inspect(event) {
    const rect = board.getBoundingClientRect();
    const p = painter.toGrid(event.clientX - rect.left, event.clientY - rect.top);
    get('cursorX').textContent = p.x;
    get('cursorY').textContent = p.y;
    get('alpha').textContent = grid.getPixel(p.x, p.y).toFixed(3).replace('.', ',');
    return p;
}

board.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    board.setPointerCapture(event.pointerId);
    drag = {
        handle: event.target.dataset.handle,
        x: event.clientX, y: event.clientY,
        ox: painter.ox, oy: painter.oy
    };
    inspect(event);
};

board.onpointermove = event => {
    if (!event.isPrimary) return;
    const p = inspect(event);
    if (!drag) return;
    if (!drag.handle) {
        painter.ox = Math.round(drag.ox + event.clientX - drag.x);
        painter.oy = Math.round(drag.oy + event.clientY - drag.y);
        draw();
    } else {
        if (drag.handle === 'R') {
            coords.r = check('r', Math.hypot(p.x - coords.x0, p.y - coords.y0));
        } else {
            const index = drag.handle === 'B' ? 1 : 0;
            coords['x' + index] = check('x' + index, p.x);
            coords['y' + index] = check('y' + index, p.y);
        }
        updateInputs();
        calculate();
    }
    inspect(event);
};

board.onlostpointercapture = () => { drag = null; };
board.onpointerleave = () => {
    for (const id of ['cursorX', 'cursorY', 'alpha']) get(id).textContent = '—';
};

let running = false;
let tested = false;
function startTest() {
    if (running) return;
    running = true;
    get('run').disabled = true;
    get('results').hidden = true;
    get('loading').hidden = false;
    get('progress').value = 0;
    get('progressText').textContent = 'Подготовка данных…';

    function progress(value) {
        get('progress').value = value;
        get('progressText').textContent = 'Измерение времени — ' + Math.round(100 * value) + '%';
    }

    function finish(stats) {
        showResults(stats);
        get('loading').hidden = true;
        get('results').hidden = false;
        get('run').disabled = false;
        running = false;
        tested = true;
    }

    function fallback() {
        setTimeout(() => finish(runBenchmark(progress)), 20);
    }

    try {
        const source = [VirtualGrid, RasterEngine, runBenchmark].join('\n') +
            '\npostMessage(runBenchmark(value => postMessage(value)))';
        const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        const worker = new Worker(url);
        URL.revokeObjectURL(url);
        worker.onmessage = event => {
            if (typeof event.data === 'number') {
                progress(event.data);
            } else {
                worker.terminate();
                finish(event.data);
            }
        };
        worker.onerror = event => {
            event.preventDefault();
            worker.terminate();
            fallback();
        };
    } catch {
        fallback();
    }
}

function switchTab(test) {
    get('drawTab').setAttribute('aria-pressed', !test);
    get('testTab').setAttribute('aria-pressed', test);
    get('draw').hidden = test;
    get('test').hidden = !test;
    if (test && !tested) startTest();
}

get('drawTab').onclick = () => switchTab(false);
get('testTab').onclick = () => switchTab(true);
get('run').onclick = startTest;
selectMethod('line');
fit();
let lastWidth = board.clientWidth;
let lastHeight = board.clientHeight;
new ResizeObserver(() => {
    if (!board.clientWidth) return;
    if (lastWidth !== board.clientWidth || lastHeight !== board.clientHeight) fit();
    lastWidth = board.clientWidth;
    lastHeight = board.clientHeight;
}).observe(board);
