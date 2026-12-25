import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function pwaManifestVersionPlugin(): Plugin {
  let outDir = 'dist'

  return {
    name: 'payroll-pwa-sw-version',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const distPath = path.resolve(process.cwd(), outDir)
      const swPath = path.join(distPath, 'sw.js')
      if (!fs.existsSync(swPath)) return

      const assetsDir = path.join(distPath, 'assets')
      const assetFiles = fs.existsSync(assetsDir)
        ? fs
            .readdirSync(assetsDir)
            .filter((name) => !name.endsWith('.map'))
            .map((name) => `/assets/${name}`)
        : []

      const version = `payroll-pwa-${Date.now()}`
      const raw = fs.readFileSync(swPath, 'utf8')
      const updated = raw
        .replace(/"__SW_VERSION__"/g, JSON.stringify(version))
        .replace(/\/\*__BUILT_ASSETS__\*\/\s*\[\]/g, JSON.stringify(assetFiles))

      fs.writeFileSync(swPath, updated, 'utf8')
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    pwaManifestVersionPlugin(),
  ],
})
