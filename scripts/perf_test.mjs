const backend = (process.env.BACKEND_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const frontend = process.env.FRONTEND_URL?.replace(/\/$/, '');
const sampleCount = Math.max(5, Number.parseInt(process.env.PERF_REQUESTS || '30', 10));

async function measureEndpoint(path) {
  const samples = [];
  let bytes = 0;
  const totalStarted = performance.now();
  for (let index = 0; index < sampleCount; index += 1) {
    const started = performance.now();
    const response = await fetch(`${backend}${path}`);
    const content = await response.arrayBuffer();
    const elapsed = performance.now() - started;
    if (!response.ok) throw new Error(`${path} respondió HTTP ${response.status}`);
    samples.push(elapsed);
    bytes += content.byteLength;
  }
  const wallMs = performance.now() - totalStarted;
  samples.sort((a, b) => a - b);
  return {
    endpoint: path,
    requests: sampleCount,
    avg_latency_ms: Number((samples.reduce((sum, value) => sum + value, 0) / sampleCount).toFixed(2)),
    p95_latency_ms: Number(samples[Math.min(Math.ceil(sampleCount * 0.95) - 1, sampleCount - 1)].toFixed(2)),
    requests_per_second: Number((sampleCount / (wallMs / 1_000)).toFixed(2)),
    response_bytes_total: bytes,
  };
}

async function measureFrontend() {
  const started = performance.now();
  const page = await fetch(frontend);
  if (!page.ok) throw new Error(`Front-end respondió HTTP ${page.status}`);
  const html = await page.text();
  let totalBytes = Buffer.byteLength(html);
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map((match) => match[1]);
  for (const assetPath of assets) {
    const asset = await fetch(new URL(assetPath, frontend));
    if (!asset.ok) throw new Error(`Recurso ${assetPath} respondió HTTP ${asset.status}`);
    totalBytes += (await asset.arrayBuffer()).byteLength;
  }
  return {
    frontend_url: frontend,
    compiled_html_and_assets_bytes: totalBytes,
    asset_count: assets.length,
    total_fetch_ms: Number((performance.now() - started).toFixed(2)),
  };
}

try {
  console.log(JSON.stringify({ metric: 'api', ...await measureEndpoint('/health') }));
  console.log(JSON.stringify({ metric: 'api', ...await measureEndpoint('/api/products?limit=12') }));
  if (frontend) console.log(JSON.stringify({ metric: 'frontend', ...await measureFrontend() }));
  else console.log('Define FRONTEND_URL para medir el tamaño y la descarga del HTML y los recursos compilados.');
} catch (error) {
  console.error(`Falló la medición: ${error.message}`);
  process.exitCode = 1;
}
