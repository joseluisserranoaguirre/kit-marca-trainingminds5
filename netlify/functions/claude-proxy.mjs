// netlify/functions/claude-proxy.mjs
// Proxy para la API de Anthropic — evita CORS desde el navegador

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let body;
  try {
    body = await req.json();
  } catch (parseErr) {
    return new Response(JSON.stringify({ error: 'JSON invalido: ' + parseErr.message }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const { apiKey, prompt, maxTokens } = body;

  if (!apiKey || !prompt) {
    return new Response(JSON.stringify({ error: 'Faltan apiKey o prompt' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Sanitize API key - remove any non-ASCII characters
  const cleanKey = apiKey.replace(/[^\x20-\x7E]/g, '-');

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 55000); // 55s timeout

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cleanKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: maxTokens || 3000,
        messages: [{ role: 'user', content: prompt }]
      }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    const data = await response.json();

    if (!response.ok) {
      return new Response(JSON.stringify({ 
        error: data?.error?.message || 'Error ' + response.status 
      }), {
        status: response.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err) {
    if (err.name === 'AbortError') {
      return new Response(JSON.stringify({ 
        error: 'La generacion tomo demasiado tiempo. Intenta de nuevo.'
      }), {
        status: 504,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify({ 
      error: 'Error conectando con Anthropic: ' + (err.message || 'Error desconocido')
    }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};

export const config = {
  path: "/api/claude",
  // Netlify Functions v2 — extended timeout (up to 60s on free plan)
  method: "POST"
};
