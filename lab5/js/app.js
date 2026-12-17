(()=>{
    'use strict';

    const EPS = 1e-7;
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');

    const $ = id => document.getElementById(id);

    let mode = 'segment';
    let interactionMode = 'navigate';
    let segments = [];
    let polygons = [];
    let draft = [];

    let windowRect = {
        xmin: -5,
        ymin: -3,
        xmax: 5,
        ymax: 3
    };

    let results = [];
    let showGrid = true;
    let scale = 30;

    let offset = {
        x: 550,
        y: 350
    };

    let drag = null;

    const worldToScreen = p => ({
        x: offset.x + p.x * scale,
        y: offset.y - p.y * scale
    });

    const screenToWorld = p => ({
        x: (p.x - offset.x) / scale,
        y: (offset.y - p.y) / scale
    });

    const near = (a, b) => Math.abs(a - b) < EPS;

    function readWindow() {
        return {
            xmin: +$('xmin').value,
            ymin: +$('ymin').value,
            xmax: +$('xmax').value,
            ymax: +$('ymax').value
        };
    }

    function validWindow(w) {
        return [
            w.xmin,
            w.ymin,
            w.xmax,
            w.ymax
        ].every(Number.isFinite)
            && w.xmin < w.xmax
            && w.ymin < w.ymax;
    }

    function setStatus(s) {}

    function draw() {
        const w = canvas.width;
        const h = canvas.height;

        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#0a1221';
        ctx.fillRect(0, 0, w, h);

        if (showGrid) {
            ctx.strokeStyle = '#1b2a41';
            ctx.lineWidth = 1;
            ctx.beginPath();

            for (
                let x = ((offset.x % scale) + scale) % scale;
                x < w;
                x += scale
            ) {
                ctx.moveTo(x, 0);
                ctx.lineTo(x, h);
            }

            for (
                let y = ((offset.y % scale) + scale) % scale;
                y < h;
                y += scale
            ) {
                ctx.moveTo(0, y);
                ctx.lineTo(w, y);
            }

            ctx.stroke();
        }

        ctx.strokeStyle = '#657994';
        ctx.lineWidth = 1.4;
        ctx.beginPath();

        ctx.moveTo(0, offset.y);
        ctx.lineTo(w, offset.y);

        ctx.moveTo(offset.x, 0);
        ctx.lineTo(offset.x, h);

        ctx.stroke();

        ctx.fillStyle = '#8295b3';
        ctx.font = '11px Segoe UI';

        ctx.fillText('x', w - 16, offset.y - 8);
        ctx.fillText('y', offset.x + 8, 13);

        if (showGrid) {
            ctx.fillStyle = '#72839d';

            for (
                let x = Math.ceil(-offset.x / scale);
                x <= (w - offset.x) / scale;
                x++
            ) {
                if (x !== 0) {
                    ctx.fillText(
                        x,
                        offset.x + x * scale + 3,
                        offset.y + 14
                    );
                }
            }

            for (
                let y = Math.ceil((offset.y - h) / scale);
                y <= offset.y / scale;
                y++
            ) {
                if (y !== 0) {
                    ctx.fillText(
                        y,
                        offset.x + 5,
                        offset.y - y * scale - 4
                    );
                }
            }
        }

        const a = worldToScreen({
            x: windowRect.xmin,
            y: windowRect.ymax
        });

        const b = worldToScreen({
            x: windowRect.xmax,
            y: windowRect.ymin
        });

        ctx.fillStyle = '#70a7ff12';
        ctx.fillRect(
            a.x,
            a.y,
            b.x - a.x,
            b.y - a.y
        );

        ctx.strokeStyle = '#70a7ff';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 4]);

        ctx.strokeRect(
            a.x,
            a.y,
            b.x - a.x,
            b.y - a.y
        );

        ctx.setLineDash([]);

        for (const s of segments) {
            line(s.a, s.b, '#ff7180', 2.4);
            point(s.a, '#ff9aa4');
            point(s.b, '#ff9aa4');
        }

        for (const p of polygons) {
            for (const ring of (p.rings || [p.points])) {
                poly(ring, '#ff7180', 2.3, false);
                ring.forEach(v => point(v, '#ff9aa4'));
            }
        }

        if (mode === 'polygon' && draft.length) {
            poly(draft, '#ffc96b', 2, true);
            draft.forEach(v => point(v, '#ffc96b'));
        }

        for (const r of results) {
            if (r.type === 'segment') {
                if (samePoint(r.a, r.b)) {
                    point(r.a, '#58d6a0');
                } else {
                    line(r.a, r.b, '#58d6a0', 4);
                    point(r.a, '#58d6a0');
                    point(r.b, '#58d6a0');
                }
            }
        }

        const polygonGroups = new Map();

        for (const r of results) {
            if (r.type !== 'polygon') continue;

            const key = r.group ?? 0;

            if (!polygonGroups.has(key)) {
                polygonGroups.set(key, []);
            }

            polygonGroups.get(key).push(r.points);
        }

        for (const pieces of polygonGroups.values()) {
            ctx.beginPath();

            for (const pts of pieces) {
                if (pts.length < 3) continue;

                const q = pts.map(worldToScreen);

                ctx.moveTo(q[0].x, q[0].y);

                for (let j = 1; j < q.length; j++) {
                    ctx.lineTo(q[j].x, q[j].y);
                }

                ctx.closePath();
            }

            ctx.fillStyle = '#58d6a020';
            ctx.fill('evenodd');

            const edges = [];

            for (const pts of pieces) {
                for (let j = 0; j < pts.length; j++) {
                    const a = pts[j];
                    const b = pts[(j + 1) % pts.length];

                    if (!samePoint(a, b)) {
                        edges.push({ a, b });
                    }
                }
            }

            const atomic = new Map();

            const pointKey = p =>
                `${Math.round(p.x / EPS)},${Math.round(p.y / EPS)}`;

            for (const e of edges) {
                const dx = e.b.x - e.a.x;
                const dy = e.b.y - e.a.y;
                const len2 = dx * dx + dy * dy;

                const cuts = [
                    { t: 0, p: e.a },
                    { t: 1, p: e.b }
                ];

                for (const other of edges) {
                    for (const v of [other.a, other.b]) {
                        const crossValue =
                            dx * (v.y - e.a.y)
                            - dy * (v.x - e.a.x);

                        if (
                            Math.abs(crossValue)
                            > EPS * Math.max(1, Math.sqrt(len2))
                        ) {
                            continue;
                        }

                        const t =
                            (
                                (v.x - e.a.x) * dx
                                + (v.y - e.a.y) * dy
                            ) / len2;

                        if (t > EPS && t < 1 - EPS) {
                            cuts.push({ t, p: v });
                        }
                    }
                }

                cuts.sort((a, b) => a.t - b.t);

                for (let k = 0; k < cuts.length - 1; k++) {
                    const a = cuts[k].p;
                    const b = cuts[k + 1].p;

                    if (samePoint(a, b)) continue;

                    const ka = pointKey(a);
                    const kb = pointKey(b);

                    const key = ka < kb
                        ? ka + '|' + kb
                        : kb + '|' + ka;

                    const item = atomic.get(key);

                    if (item) {
                        item.count++;
                    } else {
                        atomic.set(key, {
                            a,
                            b,
                            count: 1
                        });
                    }
                }
            }

            for (const item of atomic.values()) {
                if (item.count % 2 === 1) {
                    line(item.a, item.b, '#58d6a0', 3);
                }
            }
        }

        const corners = [
            { x: windowRect.xmin, y: windowRect.ymin },
            { x: windowRect.xmin, y: windowRect.ymax },
            { x: windowRect.xmax, y: windowRect.ymin },
            { x: windowRect.xmax, y: windowRect.ymax }
        ];

        for (const c of corners) {
            const q = worldToScreen(c);

            ctx.fillStyle = '#70a7ff';
            ctx.beginPath();
            ctx.arc(q.x, q.y, 5, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#d7e7ff';
            ctx.stroke();
        }
    }

    function line(a, b, color, width) {
        const p = worldToScreen(a);
        const q = worldToScreen(b);

        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';

        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
    }

    function point(p, color) {
        const q = worldToScreen(p);

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 3.8, 0, Math.PI * 2);
        ctx.fill();
    }

    function poly(points, color, width, fill) {
        if (!points.length) return;

        ctx.beginPath();

        let p = worldToScreen(points[0]);
        ctx.moveTo(p.x, p.y);

        for (let i = 1; i < points.length; i++) {
            p = worldToScreen(points[i]);
            ctx.lineTo(p.x, p.y);
        }

        if (points.length > 2) {
            ctx.closePath();
        }

        if (fill && points.length > 2) {
            ctx.fillStyle = color + '20';
            ctx.fill();
        }

        if (width > 0) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.lineJoin = 'round';
            ctx.stroke();
        }
    }

    function renderList() {
        const arr = mode === 'segment' ? segments : polygons;

        $('objectList').innerHTML = arr.length
            ? arr.map((o, i) => `
                <div class="object">
                    <span>
                        ${mode === 'segment' ? 'Отрезок' : 'Многоугольник'}
                        ${i + 1}
                    </span>
                    <button data-remove="${i}">Удалить</button>
                </div>
            `).join('')
            : '<p class="hint">Пока нет объектов.</p>';

        document.querySelectorAll('[data-remove]').forEach(b => {
            b.onclick = () => {
                (mode === 'segment' ? segments : polygons)
                    .splice(+b.dataset.remove, 1);

                results = [];
                renderList();
                draw();
            };
        });
    }

    function run() {
        results = [];
        let accepted = 0;

        if (mode === 'segment') {
            let aabbRejected = 0;
            let cohenMul = 0;
            let cohenDiv = 0;
            let lbMul = 0;
            let lbDiv = 0;
            let lbMismatch = 0;
            let cohenRejected = 0;

            segments.forEach(seg => {
                if (samePoint(seg.a, seg.b)) {
                    const p = seg.a;

                    const visible =
                        p.x >= windowRect.xmin - EPS
                        && p.x <= windowRect.xmax + EPS
                        && p.y >= windowRect.ymin - EPS
                        && p.y <= windowRect.ymax + EPS;

                    if (visible) {
                        results.push({
                            type: 'segment',
                            a: { ...p },
                            b: { ...p },
                            isPoint: true
                        });

                        accepted++;
                    } else {
                        cohenRejected++;
                    }

                    return;
                }

                const mask = aabbMask(seg, windowRect);

                if (mask) {
                    aabbRejected++;
                    return;
                }

                const c = cohenSutherland(
                    seg.a,
                    seg.b,
                    windowRect
                );

                const l = liangBarsky(
                    seg.a,
                    seg.b,
                    windowRect
                );

                cohenMul += c.ops.mul;
                cohenDiv += c.ops.div;
                lbMul += l.ops.mul;
                lbDiv += l.ops.div;

                if (
                    c.accepted !== l.accepted
                    || (
                        c.accepted
                        && (
                            !samePoint(c.a, l.a)
                            || !samePoint(c.b, l.b)
                        )
                    )
                ) {
                    lbMismatch++;
                }

                if (c.accepted) {
                    results.push({
                        type: 'segment',
                        a: c.a,
                        b: c.b
                    });

                    accepted++;
                } else {
                    cohenRejected++;
                }
            });

            $('statsPanel').innerHTML = `
                <b>Сазерленд — Коэн</b>:
                ${cohenMul} умножений,
                ${cohenDiv} делений
                <br>
                <b>Лианг — Барски</b>:
                ${lbMul} умножений,
                ${lbDiv} делений
                <br>
                AABB отброшено: ${aabbRejected};
                алгоритмом: ${cohenRejected}
                <br>
                Результаты алгоритмов совпали:
                ${lbMismatch === 0 ? 'да' : 'нет (' + lbMismatch + ')'}
            `;

            $('fileInfo').textContent =
                `Отрезков: ${segments.length}. Видимых: ${accepted}.`;

        } else {
            polygons.forEach((p, i) => {
                let pieces = [];

                for (const ring of (p.rings || [p.points])) {
                    pieces.push(
                        ...clipPolygonWA(ring, windowRect)
                    );
                }

                if (pieces.length) {
                    pieces.forEach(points => {
                        results.push({
                            type: 'polygon',
                            points,
                            fillOnly: true,
                            group: i
                        });
                    });

                    accepted++;
                }
            });

            $('statsPanel').innerHTML = `
                Алгоритм: <b>Уайлера — Атертона</b>
                <br>
                Обработано многоугольников: ${polygons.length}
                <br>
                Получено контуров результата: ${results.length}
            `;

            $('fileInfo').textContent =
                `Многоугольников: ${polygons.length}. С результатом: ${accepted}.`;
        }

        draw();
    }

    function switchMode(m) {
        mode = m;
        results = [];

        $('segTab').classList.toggle('active', m === 'segment');
        $('polyTab').classList.toggle('active', m === 'polygon');

        $('segmentControls').classList.toggle('hidden', m !== 'segment');
        $('polygonControls').classList.toggle('hidden', m !== 'polygon');

        $('algoText').textContent = m === 'segment'
            ? 'Сазерленд — Коэн (основной) и Лианг — Барски (сравнение); предварительный AABB-фильтр.'
            : 'Алгоритм Уайлера — Атертона: отсечение невыпуклых контуров, нескольких компонент и отверстий.';

        renderList();
        draw();
    }

    function parseInputFile(text) {
        const lines = text
            .split(/\r?\n/)
            .map(x => x.replace(/#.*/, '').replace(/\*.*?\*/g, '').trim())
            .filter(Boolean);

        let pos = 0;

        const take = () => {
            if (pos >= lines.length) {
                throw new Error('Файл неожиданно закончился.');
            }

            return lines[pos++]
                .split(/[\s,;]+/)
                .filter(Boolean);
        };

        const number = v => {
            const n = Number(v);

            if (!Number.isFinite(n)) {
                throw new Error(
                    'В файле обнаружено некорректное число: ' + v
                );
            }

            return n;
        };

        const head = take();

        if (head.length !== 1 || !/^\d+$/.test(head[0])) {
            throw new Error(
                'Первая строка должна содержать число отрезков.'
            );
        }

        const n = number(head[0]);

        if (!Number.isInteger(n) || n < 0 || n > 1000000) {
            throw new Error('Некорректное количество отрезков.');
        }

        const newSegments = [];

        for (let i = 0; i < n; i++) {
            const t = take();

            if (t.length < 4) {
                throw new Error(
                    'В строке отрезка ' + (i + 1) + ' должно быть 4 координаты.'
                );
            }

            newSegments.push({
                a: {
                    x: number(t[0]),
                    y: number(t[1])
                },
                b: {
                    x: number(t[2]),
                    y: number(t[3])
                }
            });
        }

        const wt = take();

        if (wt.length < 4) {
            throw new Error('Не найдены координаты отсекающего окна.');
        }

        const newWindow = {
            xmin: number(wt[0]),
            ymin: number(wt[1]),
            xmax: number(wt[2]),
            ymax: number(wt[3])
        };

        if (!validWindow(newWindow)) {
            throw new Error(
                'Координаты окна должны удовлетворять Xmin < Xmax и Ymin < Ymax.'
            );
        }

        const newPolygons = [];

        if (pos < lines.length) {
            const tag = take();

            if (tag[0].toUpperCase() !== 'POLYGONS') {
                throw new Error(
                    'После окна ожидался раздел POLYGONS m.'
                );
            }

            const m = number(tag[1]);

            if (!Number.isInteger(m) || m < 0) {
                throw new Error('Некорректное число многоугольников.');
            }

            for (let i = 0; i < m; i++) {
                const ph = take();

                if (ph[0].toUpperCase() !== 'POLYGON') {
                    throw new Error('Ожидался POLYGON k.');
                }

                const k = number(ph[1]);

                if (!Number.isInteger(k) || k < 3) {
                    throw new Error(
                        'В многоугольнике должно быть не менее 3 вершин.'
                    );
                }

                const readRing = count => {
                    const ring = [];

                    for (let j = 0; j < count; j++) {
                        const v = take();

                        if (v.length < 2) {
                            throw new Error(
                                'Вершина должна содержать X и Y.'
                            );
                        }

                        ring.push({
                            x: number(v[0]),
                            y: number(v[1])
                        });
                    }

                    return ring;
                };

                const rings = [readRing(k)];

                if (
                    pos < lines.length
                    && lines[pos].split(/[\s,;]+/)[0].toUpperCase() === 'HOLES'
                ) {
                    const hh = take();
                    const h = number(hh[1]);

                    for (let q = 0; q < h; q++) {
                        const hline = take();

                        if (hline[0].toUpperCase() !== 'HOLE') {
                            throw new Error('Ожидался HOLE k.');
                        }

                        const hk = number(hline[1]);

                        if (!Number.isInteger(hk) || hk < 3) {
                            throw new Error(
                                'Контур отверстия должен содержать не менее 3 вершин.'
                            );
                        }

                        rings.push(readRing(hk));
                    }
                }

                newPolygons.push({ rings });
            }
        }

        if (pos < lines.length) {
            throw new Error(
                'В файле остались лишние строки или неизвестная секция.'
            );
        }

        return {
            segments: newSegments,
            window: newWindow,
            polygons: newPolygons
        };
    }

    $('inputFile').addEventListener('change', async e => {
        const file = e.target.files && e.target.files[0];

        if (!file) return;

        try {
            const parsed = parseInputFile(await file.text());

            segments = parsed.segments;
            polygons = parsed.polygons;
            windowRect = parsed.window;

            $('xmin').value = windowRect.xmin;
            $('ymin').value = windowRect.ymin;
            $('xmax').value = windowRect.xmax;
            $('ymax').value = windowRect.ymax;

            results = [];

            switchMode('segment');
            renderList();
            draw();

            $('statsPanel').innerHTML = '';

            $('fileInfo').textContent =
                `Загружен ${file.name}: ${segments.length} отрезков, ${polygons.length} многоугольников.`;

            if (!segments.length && polygons.length) {
                switchMode('polygon');
            }

        } catch (err) {
            $('fileInfo').textContent =
                'Ошибка загрузки: ' + err.message;
        }
    });

    $('segTab').onclick = () => switchMode('segment');
    $('polyTab').onclick = () => switchMode('polygon');

    $('applyWindow').onclick = () => {
        const w = readWindow();

        if (!validWindow(w)) {
            setStatus(
                'Ошибка: проверьте координаты окна (min должен быть меньше max).'
            );
            return;
        }

        windowRect = w;
        results = [];
        draw();

        setStatus('Параметры окна обновлены.');
    };

    $('resetWindow').onclick = () => {
        windowRect = {
            xmin: -5,
            ymin: -3,
            xmax: 5,
            ymax: 3
        };

        $('xmin').value = -5;
        $('ymin').value = -3;
        $('xmax').value = 5;
        $('ymax').value = 3;

        results = [];
        draw();
    };

    $('addSegment').onclick = () => {
        let vals = ['x1', 'y1', 'x2', 'y2']
            .map(id => +$(id).value);

        if (!vals.every(Number.isFinite)) return;

        segments.push({
            a: {
                x: vals[0],
                y: vals[1]
            },
            b: {
                x: vals[2],
                y: vals[3]
            }
        });

        results = [];
        renderList();
        draw();

        setStatus('Отрезок добавлен.');
    };

    $('randomSegments').onclick = () => {
        segments = [
            {
                a: { x: -8, y: 1 },
                b: { x: 8, y: -1 }
            },
            {
                a: { x: -2, y: 5 },
                b: { x: 3, y: -5 }
            },
            {
                a: { x: -8, y: 4 },
                b: { x: -7, y: 5 }
            },
            {
                a: { x: -5, y: 0 },
                b: { x: 5, y: 0 }
            },
            {
                a: { x: 0, y: 0 },
                b: { x: 0, y: 0 }
            },
            {
                a: { x: -5, y: 3 },
                b: { x: 5, y: 3 }
            }
        ];

        results = [];
        renderList();
        draw();

        setStatus(
            'Загружен набор тестовых отрезков, включая граничные случаи.'
        );
    };

    $('addVertex').onclick = () => {
        const x = +$('px').value;
        const y = +$('py').value;

        if (Number.isFinite(x) && Number.isFinite(y)) {
            draft.push({ x, y });
            draw();

            setStatus(
                'Вершина добавлена: (' + x + ', ' + y + ').'
            );
        }
    };

    $('finishPolygon').onclick = () => {
        if (draft.length < 3) {
            setStatus(
                'Для многоугольника необходимо минимум 3 вершины.'
            );
            return;
        }

        polygons.push({
            rings: [draft.slice()]
        });

        draft = [];
        results = [];

        renderList();
        draw();

        setStatus('Многоугольник создан.');
    };

    $('samplePolygon').onclick = () => {
        polygons = [{
            rings: [[
                { x: -7, y: -2 },
                { x: -1, y: -4 },
                { x: 2, y: -1 },
                { x: 1, y: 4 },
                { x: -4, y: 3 }
            ]]
        }];

        draft = [];
        results = [];

        renderList();
        draw();

        setStatus('Загружен пример выпуклого пятиугольника.');
    };

    $('clearDraft').onclick = () => {
        draft = [];
        draw();
    };

    $('clearAll').onclick = () => {
        if (mode === 'segment') {
            segments = [];
        } else {
            polygons = [];
        }

        results = [];

        renderList();
        draw();

        $('result').innerHTML = '<p>Объекты удалены.</p>';
    };

    $('runClip').onclick = run;

    $('toggleGrid').onclick = () => {
        showGrid = !showGrid;

        $('toggleGrid').textContent = showGrid
            ? 'Сетка'
            : 'Сетка выкл.';

        draw();
    };

    $('resetView').onclick = () => {
        offset = {
            x: canvas.width / 2,
            y: canvas.height / 2
        };

        draw();
    };

    function canvasPos(e) {
        const r = canvas.getBoundingClientRect();

        return {
            x: (e.clientX - r.left) * canvas.width / r.width,
            y: (e.clientY - r.top) * canvas.height / r.height
        };
    }

    let drawingStart = null;
    let movedDuringDraw = false;

    function syncWindowInputs() {
        ['xmin', 'ymin', 'xmax', 'ymax'].forEach(k => {
            $(k).value = windowRect[k].toFixed(2);
        });
    }

    canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;

        const scr = canvasPos(e);
        const world = screenToWorld(scr);

        const corners = [
            {
                name: 'left bottom',
                x: windowRect.xmin,
                y: windowRect.ymin
            },
            {
                name: 'left top',
                x: windowRect.xmin,
                y: windowRect.ymax
            },
            {
                name: 'right bottom',
                x: windowRect.xmax,
                y: windowRect.ymin
            },
            {
                name: 'right top',
                x: windowRect.xmax,
                y: windowRect.ymax
            }
        ];

        const corner = corners.find(c => {
            const q = worldToScreen(c);

            return Math.hypot(
                q.x - scr.x,
                q.y - scr.y
            ) < 18;
        });

        if (corner) {
            drag = {
                type: 'corner',
                corner: corner.name,
                start: world
            };

            canvas.setPointerCapture(e.pointerId);
            e.preventDefault();

            return;
        }

        if (interactionMode === 'navigate') {
            const inside =
                world.x >= windowRect.xmin
                && world.x <= windowRect.xmax
                && world.y >= windowRect.ymin
                && world.y <= windowRect.ymax;

            if (inside) {
                drag = {
                    type: 'window',
                    start: world,
                    original: { ...windowRect }
                };
            } else {
                drag = {
                    type: 'pan',
                    startScreen: scr,
                    originalOffset: { ...offset }
                };
            }

            canvas.setPointerCapture(e.pointerId);
            e.preventDefault();

            return;
        }

        if (mode === 'polygon') {
            draft.push(world);
            results = [];
            draw();

            setStatus(
                `Добавлена вершина ${draft.length}: (${world.x.toFixed(2)}, ${world.y.toFixed(2)}).`
            );

            return;
        }

        drawingStart = world;
        movedDuringDraw = false;

        canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', e => {
        const scr = canvasPos(e);
        const world = screenToWorld(scr);

        $('mouseCoord').textContent =
            `x: ${world.x.toFixed(2)} · y: ${world.y.toFixed(2)}`;

        if (drag) {
            if (drag.type === 'window') {
                const dx = world.x - drag.start.x;
                const dy = world.y - drag.start.y;

                windowRect = {
                    xmin: drag.original.xmin + dx,
                    xmax: drag.original.xmax + dx,
                    ymin: drag.original.ymin + dy,
                    ymax: drag.original.ymax + dy
                };

                syncWindowInputs();

            } else if (drag.type === 'pan') {
                offset.x =
                    drag.originalOffset.x + (scr.x - drag.startScreen.x);

                offset.y =
                    drag.originalOffset.y + (scr.y - drag.startScreen.y);

            } else {
                const c = drag.corner;

                if (c.includes('left')) {
                    windowRect.xmin =
                        Math.min(world.x, windowRect.xmax - EPS);
                }

                if (c.includes('right')) {
                    windowRect.xmax =
                        Math.max(world.x, windowRect.xmin + EPS);
                }

                if (c.includes('bottom')) {
                    windowRect.ymin =
                        Math.min(world.y, windowRect.ymax - EPS);
                }

                if (c.includes('top')) {
                    windowRect.ymax =
                        Math.max(world.y, windowRect.ymin + EPS);
                }

                syncWindowInputs();
            }

            if (
                drag.type === 'window'
                || drag.type === 'corner'
            ) {
                if (mode === 'segment') {
                    results = [];

                    segments.forEach(seg => {
                        if (aabbMask(seg, windowRect)) return;

                        const clipped = cohenSutherland(
                            seg.a,
                            seg.b,
                            windowRect
                        );

                        if (clipped.accepted) {
                            results.push({
                                type: 'segment',
                                a: clipped.a,
                                b: clipped.b
                            });
                        }
                    });

                } else {
                    results = [];

                    polygons.forEach((polyObj, i) => {
                        for (const ring of (polyObj.rings || [polyObj.points])) {
                            clipPolygonWA(ring, windowRect).forEach(points => {
                                results.push({
                                    type: 'polygon',
                                    points,
                                    fillOnly: true,
                                    group: i
                                });
                            });
                        }
                    });
                }
            }

            draw();
            return;
        }

        if (
            interactionMode === 'draw'
            && mode === 'segment'
            && drawingStart
        ) {
            const d = Math.hypot(
                world.x - drawingStart.x,
                world.y - drawingStart.y
            );

            if (d > 0.08) {
                movedDuringDraw = true;
            }

            draw();

            line(drawingStart, world, '#ffc96b', 2);
            point(drawingStart, '#ffc96b');
            point(world, '#ffc96b');
        }
    });

    canvas.addEventListener('pointerup', e => {
        if (drag) {
            drag = null;
            setStatus('Перемещение завершено.');
            return;
        }

        if (
            interactionMode === 'draw'
            && mode === 'segment'
            && drawingStart
        ) {
            const end = screenToWorld(canvasPos(e));

            if (
                movedDuringDraw
                && Math.hypot(
                    end.x - drawingStart.x,
                    end.y - drawingStart.y
                ) > 0.08
            ) {
                segments.push({
                    a: drawingStart,
                    b: end
                });

                results = [];
                renderList();

                setStatus('Отрезок добавлен мышью.');

            } else {
                setStatus(
                    'Чтобы добавить отрезок, протяните мышь по рабочему полю.'
                );
            }

            drawingStart = null;
            movedDuringDraw = false;

            draw();
        }
    });

    canvas.addEventListener('pointercancel', () => {
        drag = null;
        drawingStart = null;
        movedDuringDraw = false;

        draw();
    });

    canvas.addEventListener('wheel', e => {
        e.preventDefault();

        const scr = canvasPos(e);
        const before = screenToWorld(scr);

        const factor = e.deltaY < 0
            ? 1.12
            : 1 / 1.12;

        scale = Math.max(
            10,
            Math.min(75, scale * factor)
        );

        offset.x = scr.x - before.x * scale;
        offset.y = scr.y + before.y * scale;

        draw();
    }, {
        passive: false
    });

    function setInteractionMode(next) {
        interactionMode = next;
        drawingStart = null;
        drag = null;

        $('drawModeBtn').textContent =
            next === 'draw'
                ? 'Режим добавления объектов: вкл.'
                : 'Режим добавления объектов: выкл.';

        $('drawModeBtn').classList.toggle(
            'primary',
            next === 'draw'
        );

        canvas.style.cursor =
            next === 'navigate'
                ? 'grab'
                : 'crosshair';

        setStatus(
            next === 'navigate'
                ? 'Режим навигации по координатной сетке.'
                : 'Режим добавления объектов включён.'
        );

        draw();
    }

    $('drawModeBtn').onclick = () => {
        setInteractionMode(
            interactionMode === 'navigate'
                ? 'draw'
                : 'navigate'
        );
    };

    $('xmin').value = windowRect.xmin;
    $('ymin').value = windowRect.ymin;
    $('xmax').value = windowRect.xmax;
    $('ymax').value = windowRect.ymax;

    setInteractionMode('navigate');
    renderList();
    draw();

})();