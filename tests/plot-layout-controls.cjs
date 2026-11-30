
'use strict';
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { _electron } = require('playwright');
const visibility = require('./electron-test-options.cjs');

async function run() {
  const executable = process.argv[2];
  if (!executable || process.argv.includes('--linecraft-test-visible')) {
    throw Error('Usage: node tests/plot-layout-controls.cjs <electron.exe>');
  }
  const root = path.resolve(__dirname, '..');
  const work = path.join(root, 'work');
  await fs.mkdir(work, { recursive: true });
  const folder = await fs.mkdtemp(path.join(work, 'plot-layout-controls-'));
  const input = path.join(folder, 'workspace-review.linecraft');
  const output = path.join(folder, 'output.pdf');
  const sample = await fs.readFile(path.join(root, 'samples', 'viewport-scales-v18.linecraft'));
  await fs.writeFile(input, sample);
  const report = {};
  const app = await _electron.launch(visibility.prepareLaunch({
    executablePath: path.resolve(executable),
    args: [path.join(root, 'desktop', 'main.cjs'), '--linecraft-no-watch', '--user-data-dir=' + path.join(folder, 'profile')],
    timeout: 30000
  }));
  const watchdog = setTimeout(() => {
    console.error('Owned hidden Plot application exceeded 90 seconds.');
    spawnSync('taskkill.exe', ['/PID', String(app.process().pid), '/T', '/F'], { windowsHide: true, timeout: 10000 });
  }, 90000);
  try {
    const page = await app.firstWindow();
    await visibility.recordVisibility(app, report);
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.waitForFunction(() => window.linecraft?.getDocumentState && window.linecraftDesktop);
    await app.evaluate(({ BrowserWindow, dialog }, files) => {
      BrowserWindow.getAllWindows()[0].setContentSize(1280, 900);
      dialog.showMessageBox = async () => ({ response: 1 });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [files.input] });
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: files.output });
    }, { input, output });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForFunction(() => !document.querySelector('#open-document').disabled, null, { polling: 100 });
    assert.equal(await page.evaluate(() => window.linecraft.runAction('open')), true);
    assert.equal(await page.evaluate(() => window.linecraft.editor.state.layouts[0]?.paper.size), 'A3');
    assert.equal(await page.evaluate(() => window.linecraft.editor.state.activeSpace), 'paper');
    console.log('Opened the synthetic A3 drawing in hidden source Electron');
    const before = await page.evaluate(() => window.linecraft.editor.serialize());
    assert.equal(await page.evaluate(() => window.linecraft.runAction('plot')), true);

    const ids = ['plot-paper', 'plot-orientation', 'plot-mode', 'plot-scale', 'plot-margin'];
    const select = page.locator('#plot-space');
    const synopsis = page.locator('#plot-summary');
    const field = id => page.locator('#' + id);
    async function visibilityOfModelFields(expected) {
      for (const id of ids) {
        assert.equal(await field(id).isVisible(), expected, id + ' visibility');
      }
    }
    async function verifySavedA3() {
      await page.waitForFunction(() => document.querySelector('#plot-summary').textContent.includes('420 × 297 mm'), null, { polling: 100 });
      assert.match(await synopsis.textContent(), /A3.*landscape.*420 × 297 mm/);
      await visibilityOfModelFields(false);
      for (const id of ids) {
        assert.equal(await field(id).isDisabled(), true, id);
      }
    }

    await verifySavedA3();
    await select.selectOption('model');
    await visibilityOfModelFields(true);
    await field('plot-paper').selectOption('Letter');
    await field('plot-orientation').selectOption('portrait');
    await field('plot-mode').selectOption('scale');
    await field('plot-scale').fill('50');
    await field('plot-margin').fill('15');
    await select.selectOption('layout');
    await verifySavedA3();
    await select.selectOption('layouts');
    await visibilityOfModelFields(false);
    assert.match(await page.locator('#plot-space-hint').textContent(), /Each retains its own physical paper size/);
    await select.selectOption('model');
    await visibilityOfModelFields(true);
    for (const [id, expected] of Object.entries({
      'plot-paper': 'Letter', 'plot-orientation': 'portrait',
      'plot-mode': 'scale', 'plot-scale': '50', 'plot-margin': '15'
    })) {
      assert.equal(await field(id).inputValue(), expected, id);
    }

    await select.selectOption('current');
    await verifySavedA3();
    await page.waitForFunction(() => !document.querySelector('#plot-submit').disabled, null, { polling: 100 });
    await page.locator('#plot-submit').click();
    await page.waitForFunction(() => !window.linecraft.get3DState().documentActionBusy, null, { polling: 100 });
    assert.equal(await page.locator('#plot-error').textContent(), '');
    await page.locator('#plot-cancel').click();
    const pdf = await fs.readFile(output);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const mediaBox = pdf.toString('latin1').match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
    assert.ok(mediaBox, 'PDF page box is absent');
    const [widthMm, heightMm] = mediaBox.slice(1).map(value => Number(value) * 25.4 / 72);
    assert.ok(Math.abs(widthMm - 420) < 0.3);
    assert.ok(Math.abs(heightMm - 297) < 0.3);
    assert.equal(await page.evaluate(() => window.linecraft.editor.serialize()), before);
    assert.deepEqual(await fs.readFile(input), sample);
    assert.deepEqual(errors, []);
    await visibility.verifyVisibility(app, report);
    console.log(JSON.stringify({
      status: 'passed', currentLayout: 'A3 landscape', explicitLayout: 'A3 landscape',
      multipleLayouts: 'model controls hidden', modelOptionsRestored: true,
      sourceDrawingUnchanged: true, pdf: { path: output, widthMm, heightMm },
      hiddenWindow: report.hiddenWindowVerified, folder
    }, null, 2));
  } catch (error) {
    console.error(error.stack || error);
    process.exitCode = 1;
  } finally {
    try {
      await app.evaluate(({ app }) => { setTimeout(() => app.exit(0), 0); });
    } catch {
      // The owned process may already have exited.
    }
    try {
      await app.close();
    } finally {
      clearTimeout(watchdog);
    }
  }
}
run().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
