import { readFileSync } from 'node:fs'

const targets = [
  { platform: 'windows-x64', name: 'Windows', requirements: 'Windows 10 及以上 · x64', format: 'EXE' },
  { platform: 'macos-universal2', name: 'macOS', requirements: 'macOS 12 及以上 · Intel / Apple 芯片', format: 'ZIP' },
]
const manifests = targets.map(t => `docs/public/download/myautoapi-quick-connect-${t.platform}.json`)

export default {
  watch: manifests,
  load() {
    return targets.map((target, i) => {
      const { version, path, size } = JSON.parse(readFileSync(manifests[i], 'utf8'))
      return {
        ...target, version, path, size: (size / 1_000_000).toFixed(1),
        manifest: manifests[i].slice('docs/public'.length),
      }
    })
  }
}
