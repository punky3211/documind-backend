require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL_ID = 'gemini-3.5-flash-lite';

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Ruta de prueba para verificar que el servidor está activo
app.get('/', (req, res) => {
  res.json({ status: 'DocuMind backend activo' });
});

async function callGemini(prompt) {
  if (!API_KEY) {
    throw new Error('Falta configurar GEMINI_API_KEY en las variables de entorno.');
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_ID}:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Error de Gemini API (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

app.post('/api/analyze', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || text.trim().length < 20) {
      return res.status(400).json({ error: 'Texto insuficiente para analizar.' });
    }

    const prompt = `Analiza el siguiente documento y responde ÚNICAMENTE en JSON válido (sin bloques \`\`\`json) con esta estructura:
{
  "resumen": "Resumen claro y natural en 1 párrafo",
  "ideas_principales": ["Idea 1", "Idea 2", "Idea 3"],
  "palabras_clave": ["palabra1", "palabra2", "palabra3", "palabra4", "palabra5"],
  "datos_relevantes": ["Fecha, nombre, cifra o dato clave 1", "Dato 2"]
}

Documento:
${text.slice(0, 25000)}`;

    const rawText = await callGemini(prompt);
    const cleanJson = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleanJson);
    res.json(parsed);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || 'Error al analizar el documento.' });
  }
});

app.post('/api/ask', async (req, res) => {
  try {
    const { text, question } = req.body;
    if (!text || !question) {
      return res.status(400).json({ error: 'Falta el texto del documento o la pregunta.' });
    }

    const prompt = `Responde de forma natural, clara y precisa basándote en el siguiente documento. Si la información no aparece en el documento, indícalo con claridad.

Documento:
${text.slice(0, 25000)}

Pregunta: ${question}`;

    const answer = await callGemini(prompt);
    res.json({ answer });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || 'Error al responder la pregunta.' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});