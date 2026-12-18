// Draws build/icon.png (1024 × 1024) from build/icon.svg with Electron's own
// renderer, so no image tools are needed. electron-builder turns the PNG into
// the macOS .icns and the other platforms' icons.
//
//   npm run icon
/* eslint-disable no-console -- a command-line tool that reports in the terminal */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'

const root = join(import.meta.dirname, '..')
const size = 1024

app.disableHardwareAcceleration()

// Electron waits for the main module to finish before it is ready, so no
// top-level await here.
void app.whenReady().then(draw)

async function draw() {
  const svg = await readFile(join(root, 'build/icon.svg'), 'utf8')
  const window = new BrowserWindow({
    width: size,
    height: size,
    show: false,
    transparent: true,
    frame: false,
    useContentSize: true,
    webPreferences: { offscreen: true }
  })
  const html = `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  await new Promise((resolve) => setTimeout(resolve, 300))
  const image = await window.webContents.capturePage({ x: 0, y: 0, width: size, height: size })
  const png = image.resize({ width: size, height: size }).toPNG()
  await writeFile(join(root, 'build/icon.png'), png)
  console.log(`Wrote build/icon.png (${String(png.length)} bytes)`)
  app.quit()
}
