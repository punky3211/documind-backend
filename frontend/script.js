// Configuración del worker de PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// URL pública del backend desplegado en Render
const BACKEND_URL = 'https://documind-backend-h6pp.onrender.com';

// Estado global de la aplicación
let extractedText = '';

// Referencias al DOM
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const browseBtn = document.getElementById('browseBtn');
const fileInfo = document.getElementById('fileInfo');
const fileNameEl = document.getElementById('fileName');
const fileSizeEl = document.getElementById('fileSize');
const analyzeBtn = document.getElementById('analyzeBtn');
const clearBtn = document.getElementById('clearBtn');
const textPreview = document.getElementById('textPreview');
const charCount = document.getElementById('charCount');
const loader = document.getElementById('loader');

const summaryOutput = document.getElementById('summaryOutput');
const keywordsOutput = document.getElementById('keywordsOutput');
const entitiesOutput = document.getElementById('entitiesOutput');

const chatHistory = document.getElementById('chatHistory');
const qaForm = document.getElementById('qaForm');
const questionInput = document.getElementById('questionInput');
const askBtn = document.getElementById('askBtn');

// Eventos de carga de archivos
browseBtn.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('click', (e) => {
  if (e.target !== browseBtn) fileInput.click();
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  if (e.dataTransfer.files.length) {
    handleFile(e.dataTransfer.files[0]);
  }
});

fileInput.addEventListener('change', (e) => {
  if (e.target.files.length) {
    handleFile(e.target.files[0]);
  }
});

// Procesamiento y validación del archivo
async function handleFile(file) {
  const validTypes = ['application/pdf', 'text/plain'];
  const extension = file.name.split('.').pop().toLowerCase();

  if (!validTypes.includes(file.type) && !['pdf', 'txt'].includes(extension)) {
    alert('Formato no soportado. Por favor selecciona un archivo PDF o TXT.');
    return;
  }

  fileNameEl.textContent = `📄 ${file.name}`;
  fileSizeEl.textContent = `${(file.size / 1024).toFixed(1)} KB`;
  fileInfo.classList.remove('hidden');

  try {
    textPreview.value = 'Extrayendo texto del documento...';
    if (extension === 'pdf') {
      extractedText = await extractTextFromPDF(file);
    } else {
      extractedText = await file.text();
    }

    extractedText = extractedText.trim();

    if (extractedText.length < 20) {
      alert('El documento no contiene suficiente texto procesable (puede ser un PDF escaneado como imagen).');
      resetApp();
      return;
    }

    textPreview.value = extractedText;
    charCount.textContent = `${extractedText.length.toLocaleString()} caracteres`;
    analyzeBtn.disabled = false;
    clearBtn.disabled = false;
  } catch (error) {
    console.error('Error al leer archivo:', error);
    alert('Ocurrió un error al extraer el contenido del documento.');
    resetApp();
  }
}

// Extracción de texto desde PDF usando PDF.js
async function extractTextFromPDF(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map(item => item.str).join(' ');
    fullText += pageText + '\n\n';
  }
  return fullText;
}

// Análisis con IA a través del backend en Render
analyzeBtn.addEventListener('click', async () => {
  if (!extractedText) return;

  loader.classList.remove('hidden');
  try {
    const response = await fetch(`${BACKEND_URL}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: extractedText })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Error al analizar el documento.');
    }

    renderAnalysisResults(data);
    questionInput.disabled = false;
    askBtn.disabled = false;
  } catch (error) {
    console.error(error);
    alert('Error al analizar con IA: ' + error.message);
  } finally {
    loader.classList.add('hidden');
  }
});

// Mostrar resultados en pantalla
function renderAnalysisResults(data) {
  summaryOutput.classList.remove('placeholder-text');
  const ideasHtml = (data.ideas_principales || []).map(idea => `• ${idea}`).join('\n');
  summaryOutput.innerHTML = `<strong>Resumen:</strong>\n${data.resumen}\n\n<strong>Ideas Principales:</strong>\n${ideasHtml}`;

  keywordsOutput.innerHTML = (data.palabras_clave || [])
    .map(kw => `<span class="tag">#${kw}</span>`)
    .join('');

  entitiesOutput.innerHTML = (data.datos_relevantes || [])
    .map(item => `<li>${item}</li>`)
    .join('');
}

// Sistema de Preguntas y Respuestas (Q&A) a través del backend en Render
qaForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const question = questionInput.value.trim();
  if (!question || !extractedText) return;

  appendMessage(question, 'user-msg');
  questionInput.value = '';
  questionInput.disabled = true;
  askBtn.disabled = true;

  try {
    const response = await fetch(`${BACKEND_URL}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: extractedText,
        question
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Error al procesar la pregunta.');
    }

    appendMessage(data.answer, 'ai-msg');
  } catch (error) {
    console.error(error);
    appendMessage('Error al procesar la pregunta. Verifica tu conexión o el estado del servidor.', 'ai-msg');
  } finally {
    questionInput.disabled = false;
    askBtn.disabled = false;
    questionInput.focus();
  }
});

function appendMessage(text, className) {
  const div = document.createElement('div');
  div.className = `chat-msg ${className}`;
  div.textContent = text;
  chatHistory.appendChild(div);
  chatHistory.scrollTop = chatHistory.scrollHeight;
}

// Limpiar todo el estado
clearBtn.addEventListener('click', resetApp);

function resetApp() {
  extractedText = '';
  fileInput.value = '';
  fileInfo.classList.add('hidden');
  textPreview.value = '';
  charCount.textContent = '0 caracteres';
  analyzeBtn.disabled = true;
  clearBtn.disabled = true;
  questionInput.disabled = true;
  askBtn.disabled = true;

  summaryOutput.className = 'output-content placeholder-text';
  summaryOutput.textContent = 'Carga un documento y presiona "Analizar Documento" para generar el resumen automático.';
  keywordsOutput.innerHTML = '<span class="placeholder-text">Sin datos aún</span>';
  entitiesOutput.innerHTML = '<li class="placeholder-text">Sin datos aún</li>';
  chatHistory.innerHTML = '<div class="chat-msg ai-msg">Hola. Una vez que analices un documento, pregúntame cualquier detalle específico sobre su contenido.</div>';
}