const $ = id => document.getElementById(id);

const fileInput = $('fileInput');
const methodSelect = $('method');
const originalCanvas = $('originalCanvas');
const resultCanvas = $('resultCanvas');
const originalContext = originalCanvas.getContext('2d', { willReadFrequently: true });
const resultContext = resultCanvas.getContext('2d', { willReadFrequently: true });

let originalData = null;
let imageName = '';
let processingTimer = null;

function setStatus(message) {
  $('status').textContent = message;
}

function loadImage(file) {
  if (!file || !file.type.startsWith('image/')) {
    setStatus('Выберите файл изображения.');
    return;
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    originalCanvas.width = image.naturalWidth;
    originalCanvas.height = image.naturalHeight;
    resultCanvas.width = image.naturalWidth;
    resultCanvas.height = image.naturalHeight;
    originalContext.drawImage(image, 0, 0);
    originalData = originalContext.getImageData(0, 0, image.naturalWidth, image.naturalHeight);
    resultContext.putImageData(originalData, 0, 0);
    imageName = file.name;
    $('fileName').textContent = imageName;
    $('originalInfo').textContent = `${image.naturalWidth} × ${image.naturalHeight} px`;
    $('resultInfo').textContent = `${image.naturalWidth} × ${image.naturalHeight} px`;
    $('resetButton').disabled = false;
    $('originalWrap').classList.add('has-image');
    $('resultWrap').classList.add('has-image');
    setStatus('Изображение загружено. Результат обновляется автоматически.');
    URL.revokeObjectURL(url);
    scheduleProcessing();
  };
  image.onerror = () => {
    setStatus('Не удалось открыть изображение.');
    URL.revokeObjectURL(url);
  };
  image.src = url;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function updateSettings() {
  const method = methodSelect.value;
  $('windowField').hidden = method === 'sharpen';
  $('niblackField').hidden = method !== 'niblack';
  $('sauvolaField').hidden = method !== 'sauvola';
  $('adaptiveField').hidden = method !== 'adaptive';
  $('sharpenField').hidden = method !== 'sharpen';
}

function makeGray(data, width, height) {
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return gray;
}

function createIntegralImages(gray, width, height) {
  const stride = width + 1;
  const sum = new Float64Array((width + 1) * (height + 1));
  const squareSum = new Float64Array((width + 1) * (height + 1));
  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    let rowSquareSum = 0;
    for (let x = 1; x <= width; x++) {
      const value = gray[(y - 1) * width + (x - 1)];
      rowSum += value;
      rowSquareSum += value * value;
      const index = y * stride + x;
      sum[index] = sum[index - stride] + rowSum;
      squareSum[index] = squareSum[index - stride] + rowSquareSum;
    }
  }
  return { sum, squareSum, stride };
}

function rectangleSum(array, stride, x1, y1, x2, y2) {
  return array[y2 * stride + x2] - array[y1 * stride + x2]
       - array[y2 * stride + x1] + array[y1 * stride + x1];
}

function applyThreshold(source, width, height, method) {
  const gray = makeGray(source.data, width, height);
  const integral = createIntegralImages(gray, width, height);
  const output = new ImageData(width, height);
  const radius = Math.floor(Number($('windowSize').value) / 2);
  const kNiblack = Number($('niblackK').value);
  const kSauvola = Number($('sauvolaK').value);
  const constant = Number($('adaptiveC').value);

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(width, x + radius + 1);
      const area = (x2 - x1) * (y2 - y1);
      const sum = rectangleSum(integral.sum, integral.stride, x1, y1, x2, y2);
      const squareSum = rectangleSum(integral.squareSum, integral.stride, x1, y1, x2, y2);
      const mean = sum / area;
      const variance = Math.max(0, squareSum / area - mean * mean);
      const deviation = Math.sqrt(variance);
      let threshold;
      if (method === 'niblack') {
        threshold = mean + kNiblack * deviation;
      } else if (method === 'sauvola') {
        threshold = mean * (1 + kSauvola * (deviation / 128 - 1));
      } else {
        threshold = mean - constant;
      }
      const value = gray[y * width + x] <= threshold ? 0 : 255;
      const index = (y * width + x) * 4;
      output.data[index] = value;
      output.data[index + 1] = value;
      output.data[index + 2] = value;
      output.data[index + 3] = 255;
    }
  }
  return output;
}

function applySharpen(source, width, height) {
  const amount = Number($('sharpenAmount').value);
  const input = source.data;
  const output = new ImageData(width, height);
  const result = output.data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const left = (y * width + Math.max(0, x - 1)) * 4;
      const right = (y * width + Math.min(width - 1, x + 1)) * 4;
      const up = (Math.max(0, y - 1) * width + x) * 4;
      const down = (Math.min(height - 1, y + 1) * width + x) * 4;
      const center = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const laplacian = 4 * input[center + channel]
          - input[left + channel] - input[right + channel]
          - input[up + channel] - input[down + channel];
        result[center + channel] = clamp(input[center + channel] + amount * laplacian, 0, 255);
      }
      result[center + 3] = input[center + 3];
    }
  }
  return output;
}

function processImage() {
  if (!originalData) return;

  try {
    const method = methodSelect.value;
    const width = originalData.width;
    const height = originalData.height;
    const result = method === 'sharpen'
      ? applySharpen(originalData, width, height)
      : applyThreshold(originalData, width, height, method);

    resultContext.putImageData(result, 0, 0);
    $('resultInfo').textContent = `${width} × ${height} px`;
    setStatus('Обработка завершена.');
  } catch (error) {
    console.error(error);
    setStatus('Не удалось обработать изображение. Попробуйте файл меньшего размера.');
  }
}

function scheduleProcessing() {
  if (!originalData) return;

  clearTimeout(processingTimer);
  setStatus('Параметры изменены. Обновление результата...');
  processingTimer = setTimeout(processImage, 120);
}

function resetResult() {
  if (!originalData) return;
  resultContext.putImageData(originalData, 0, 0);
  setStatus('Исходное изображение восстановлено.');
}


fileInput.addEventListener('change', event => {
  loadImage(event.target.files[0]);
  event.target.value = '';
});
methodSelect.addEventListener('change', () => {
  updateSettings();
  scheduleProcessing();
});

$('windowSize').addEventListener('input', e => {
  $('windowValue').textContent = e.target.value;
  scheduleProcessing();
});

$('niblackK').addEventListener('input', e => {
  $('niblackValue').textContent = Number(e.target.value).toFixed(2);
  scheduleProcessing();
});

$('sauvolaK').addEventListener('input', e => {
  $('sauvolaValue').textContent = Number(e.target.value).toFixed(2);
  scheduleProcessing();
});

$('adaptiveC').addEventListener('input', e => {
  $('adaptiveValue').textContent = e.target.value;
  scheduleProcessing();
});

$('sharpenAmount').addEventListener('input', e => {
  $('sharpenValue').textContent = Number(e.target.value).toFixed(1);
  scheduleProcessing();
});
$('resetButton').addEventListener('click', resetResult);
updateSettings();
