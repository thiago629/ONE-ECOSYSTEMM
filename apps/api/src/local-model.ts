/**
 * Conexión opcional con un modelo abierto que ya esté funcionando en este mismo ordenador (Ollama).
 * La dirección es fija: el texto no puede salir de la máquina.
 */
export function localModel(name: string, base = 'http://127.0.0.1:11434') {
  return async (prompt: string): Promise<string> => {
    const response = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: name, prompt, stream: false }),
      redirect: 'error',
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`El modelo local respondió ${response.status}`);
    return String(((await response.json()) as { response?: unknown }).response ?? '');
  };
}
