// Переносит чистовые кадры Cycles в галерею ванной: node scripts/blender/gallery.mjs
// Источник — .preview/blender/final/, тон задаёт scripts/look.mjs, имена и размеры галереи сохраняются. Потом нужен npm run materials.
import fs from 'node:fs'
import sharp from 'sharp'
import { shown } from '../look.mjs'

const from = '.preview/blender/final/', to = 'assets/renders/bathroom/'
// Файл галереи: [кадр Blender, ширина, высота]
const pictures = {
  mirror: ['gallery-mirror', 2000, 2200], shower: ['gallery-shower', 2040, 2200],
  door: ['door', 2160, 1960], grain: ['grain', 1960, 1760], shelf: ['shelf', 2480, 1580], sink: ['sink', 2320, 1720],
  shelves: ['shelves', 1912, 2480], depth: ['depth', 2240, 2000], wc: ['wc', 2220, 2240], return: ['return', 2120, 2240],
  divider: ['divider', 2320, 1820], drain: ['drain', 2600, 1680], wand: ['wand', 1840, 2160], rail: ['rail', 2160, 1960],
  switches: ['switches', 2320, 1720],
}
// Сначала проверяются все кадры, потом записываются: галерея не останется наполовину старой.
for (const [name, [shot, width, height]] of Object.entries(pictures)) {
  const size = await sharp(from + shot + '.png').metadata()
  if (size.width !== width || size.height !== height) throw new Error(`${shot}: ${size.width}x${size.height}, для ${name} нужно ${width}x${height}`)
}
await Promise.all(Object.entries(pictures).map(async ([name, [shot]]) => (await shown(from + shot + '.png', 'day')).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(to + name + '.png')))
console.log('Обновлено картинок:', Object.keys(pictures).length)
