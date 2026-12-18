import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const PORT = 54174;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const projectRoot = new URL('../../../', import.meta.url).pathname;
const fixtureRoot = new URL('../fotos_equirrectangulares/', import.meta.url);

async function waitForServer() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(BASE_URL);
      if (response.ok) return;
    } catch { /* server is still starting */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('El servidor de prueba del visor no inició a tiempo.');
}

function stage(id, name, panoramaUrl, tipo = 'etapa') {
  return { id, name, tipo, visor: { panoramaUrl, annotations: [] } };
}

async function fulfillGroup(page, url, stages) {
  await page.route(url, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ entry_stage_id: stages[0].id, stages }),
  }));
}

// Selector de etapas del panel lateral (LotPanel): botones con aria-pressed,
// deshabilitados mientras carga una etapa.
const stageButton = (page, name) => page.getByRole('group', { name: 'Etapa' }).getByRole('button', { name });

// La etapa elegida terminó de cargar: está marcada y no queda aviso de carga.
async function waitForCommitted(page, name) {
  await page.waitForFunction(
    (expected) => document.querySelector('[aria-label="Etapa"] [aria-pressed="true"]')?.textContent.includes(expected)
      && !document.querySelector('.stage-transition-status'),
    name,
    { timeout: 15_000 },
  );
}

async function testLatestSelectionWins(browser, images) {
  // En español: los selectores buscan los textos del visor ("Etapa") y el idioma sale del navegador.
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce', locale: 'es-AR' });
  // Verifica que la GPU reciba el dibujo de las insignias, además de revisar el DOM.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawElementsInstanced;
    gl.drawElementsInstanced = function (mode, count, type, offset, instances) {
      if (count === 6 && instances > 1) {
        const program = this.getParameter(this.CURRENT_PROGRAM);
        if (program && this.getUniformLocation(program, 'uViewport') && this.getUniformLocation(program, 'uAtlas')) {
          window.drewLotBadges = true;
        }
      }
      return draw.call(this, mode, count, type, offset, instances);
    };
  });
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('THREE.')) runtimeErrors.push(message.text());
  });
  const dataUrl = `${BASE_URL}/__tests/latest.json`;
  const stages = [
    stage('a', 'Etapa A', `${BASE_URL}/__tests/a.jpg`, 'general'),
    stage('b', 'Etapa B', `${BASE_URL}/__tests/b.jpg`),
    stage('c', 'Etapa C', `${BASE_URL}/__tests/c.jpg`),
  ];
  // El relleno recomendado y el número se dibujan en WebGL.
  // El panorama fixture es de 612×306 y el lote queda cerca del centro.
  for (const { id, visor } of stages) {
    visor.homeYaw = 0;
    visor.annotations = [{
      id: `lote-${id}`, type: 'polygon', status: 'available', tooltip: `Lote ${id}`,
      panorama_coordinates: [[288, 142], [324, 142], [324, 164], [288, 164]],
    }];
  }
  // La etapa C carece de superficies para probar también su retiro al cambiar.
  for (const { visor } of stages.slice(0, 2)) {
    visor.renderSurfaces = {
      manzanas: [{ id: 'fondo', points: [[275, 138], [335, 138], [335, 180], [275, 180]] }],
      calles: [{ id: 'ruta', axis: true, points: [[275, 165], [335, 165], [335, 170], [275, 170]] }],
    };
  }
  await fulfillGroup(page, dataUrl, stages);
  for (const [name, body] of Object.entries(images)) {
    await page.route(`${BASE_URL}/__tests/${name}.jpg`, (route) => route.fulfill({
      status: 200, contentType: 'image/jpeg', headers: { 'Access-Control-Allow-Origin': '*' }, body,
    }));
  }
  await page.goto(`${BASE_URL}/?data=${encodeURIComponent(dataUrl)}&lote=lote-a&recommended=lote-a&preview=1`);
  await waitForCommitted(page, 'Etapa A');
  // El enlace abre la ficha aun con movimiento reducido (vuelo sin órbita).
  await page.locator('.lp-ficha').waitFor({ state: 'visible' });
  await page.locator('.lp-ficha-back').click();
  await page.waitForFunction(() => window.drewLotBadges);
  assert.equal(await page.locator('.psv-marker--lot').count(), 0);
  assert.equal(await page.locator('.psv-marker--lot-badge').count(), 0);

  // Mientras una etapa carga los botones se deshabilitan: cada click espera a
  // que vuelvan a estar habilitados, así que la secuencia es la del usuario.
  for (const name of ['Etapa B', 'Etapa C', 'Etapa A', 'Etapa B']) {
    await stageButton(page, name).click();
    await waitForCommitted(page, name);
    assert.equal(await page.locator('.psv-marker--lot').count(), 0);
    assert.equal(await page.locator('.psv-marker--lot-badge').count(), 0);
    assert.equal(await page.locator('.psv-marker--render-surface').count(), 0);
  }
  // La cámara vuelve al centro en cada etapa. La ficha debe abrir al tocar
  // el lote de la foto nueva y cerrar al tocar el fondo.
  const panorama = await page.locator('.psv-canvas-container').boundingBox();
  const centerX = panorama.x + panorama.width / 2;
  const centerY = panorama.y + panorama.height / 2;
  await page.mouse.move(centerX, centerY);
  await page.locator('.psv-webgl-lot-hover').waitFor({ state: 'attached' });
  await page.mouse.click(centerX, centerY);
  await page.locator('.lp-ficha').waitFor({ state: 'visible' });
  // PSV agrupa los clics separados por menos de 300 ms como un doble clic.
  await page.waitForTimeout(350);
  await page.mouse.click(panorama.x + panorama.width * 0.75, panorama.y + panorama.height * 0.25);
  await page.locator('.lp-ficha').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('[aria-label="Etapa"] button:disabled').count(), 0);
  assert.equal(await page.locator('.stage-transition-error').count(), 0);
  assert.deepEqual(runtimeErrors, []);
  await page.close();
}

async function testFailureKeepsPreviousAndRetryWorks(browser, images) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'es-AR' });
  const dataUrl = `${BASE_URL}/__tests/retry.json`;
  await fulfillGroup(page, dataUrl, [
    stage('a', 'Inicial', `${BASE_URL}/__tests/retry-a.jpg`, 'general'),
    stage('b', 'Reintento', `${BASE_URL}/__tests/retry-b.jpg`),
  ]);
  await page.route(`${BASE_URL}/__tests/retry-a.jpg`, (route) => route.fulfill({
    status: 200, contentType: 'image/jpeg', headers: { 'Access-Control-Allow-Origin': '*' }, body: images.a,
  }));
  let failedOnce = false;
  await page.route(`${BASE_URL}/__tests/retry-b.jpg`, (route) => {
    if (!failedOnce) {
      failedOnce = true;
      return route.abort('failed');
    }
    return route.fulfill({
      status: 200, contentType: 'image/jpeg',
      headers: { 'Access-Control-Allow-Origin': '*' }, body: images.b,
    });
  });

  await page.goto(`${BASE_URL}/?data=${encodeURIComponent(dataUrl)}`);
  await waitForCommitted(page, 'Inicial');
  await stageButton(page, 'Reintento').click();
  const retry = page.getByRole('button', { name: 'Reintentar' });
  await retry.waitFor({ state: 'visible', timeout: 15_000 });
  // El panorama que se ve sigue siendo el de la etapa anterior.
  assert.equal(await page.locator('.stage-transition-error').count(), 1);
  await retry.click();
  await waitForCommitted(page, 'Reintento');
  assert.equal(await page.locator('.stage-transition-error').count(), 0);
  assert.equal(failedOnce, true);
  await page.close();
}

const server = spawn(
  'npm', ['run', 'dev', '-w', 'visor', '--', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
  { cwd: projectRoot, stdio: ['ignore', 'pipe', 'pipe'] },
);
let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader'] });
  const images = {
    a: await readFile(new URL('exterior_occidente.jpg', fixtureRoot)),
    b: await readFile(new URL('exterior_oriente.jpg', fixtureRoot)),
    c: await readFile(new URL('interior_casa.jpg', fixtureRoot)),
  };
  await testLatestSelectionWins(browser, images);
  await browser.close();
  browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader'] });
  await testFailureKeepsPreviousAndRetryWorks(browser, images);
  console.log('stage-switcher: 2 escenarios OK');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
