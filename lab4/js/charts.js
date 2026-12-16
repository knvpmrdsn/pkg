const series = {
    step:   { name: 'Пошаговый', color: '#f1b85e' },
    dda:    { name: 'ЦДА', color: '#79a7ff' },
    line:   { name: 'Брезенхем · отрезок', color: '#56e1c4' },
    circle: { name: 'Брезенхем · окружность', color: '#ff8296' },
    wu:     { name: 'Ву', color: '#bd9bff' }
};

function milliseconds(value) {
    return value.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function chart(container, values, labels, caption) {
    const max = Math.max(...Object.values(values).flat(), 1);
    const step = Math.ceil(max / 5);
    const x = i => 49 + (i + 1) * 466 / labels.length;
    const y = ms => 238 - 195 * ms / (5 * step);
    let html = '<svg viewBox="0 0 540 306" role="img" aria-label="' + caption + '" font-size="16">';
    html += '<text x="12" y="21">мс</text>';

    for (let i = 0; i <= 5; i++) {
        const height = y(i * step);
        html += `<path d="M49 ${height}H515" stroke="#363e49" stroke-width="1"/>
                 <text x="39" y="${height + 5}" text-anchor="end">${i * step}</text>`;
    }
    labels.forEach((value, i) => {
        if (labels.length < 8 || i % 2 === 1) {
            html += `<text x="${x(i)}" y="264" text-anchor="middle">${value}</text>`;
        }
    });
    html += `<text x="282" y="296" text-anchor="middle">${caption}</text>`;

    for (const [key, times] of Object.entries(values)) {
        const { name, color } = series[key];
        const points = times.map((time, i) => x(i) + ',' + y(time)).join(' ');
        html += `<polyline points="${points}" stroke="${color}" stroke-width="2.5" fill="none"/>`;
        times.forEach((time, i) => {
            html += `<circle cx="${x(i)}" cy="${y(time)}" r="4" fill="${color}">
                        <title>${name} — ${labels[i]} → ${milliseconds(time)} мс</title>
                     </circle>`;
        });
    }
    container.innerHTML = html + '</svg>';
}

function showResults({ byCount, byLength, lengths }) {
    const counts = Array.from({ length: 10 }, (_, i) => (i + 1) * 10);
    chart(document.getElementById('quantity'), byCount, counts, 'Количество фигур, тыс.');
    chart(document.getElementById('length'), byLength, lengths, 'Длина отрезка, пиксели');

    const body = document.getElementById('times');
    body.replaceChildren();
    for (const [key, { name, color }] of Object.entries(series)) {
        const values = byCount[key];
        const row = body.insertRow();
        row.insertCell().innerHTML = `<i style="background:${color}"></i>${name}`;
        row.insertCell().textContent = (values.length * 10000).toLocaleString('ru-RU');
        row.insertCell().textContent = milliseconds(values[values.length - 1]);
    }
}
