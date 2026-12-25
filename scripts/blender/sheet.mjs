// Лист кадров: node scripts/blender/sheet.mjs куда.png высота колонок файл.png[=подпись] …
import sharp from 'sharp'
import path from 'node:path'

const [out, height, columns, ...files] = process.argv.slice(2), h = +height, gap = 14, title = 30, rows = []
for (let i = 0; i < files.length; i += +columns) {
  rows.push(await Promise.all(files.slice(i, i + +columns).map(async file => {
    const [name, label = path.basename(name, '.png')] = file.split('=')
    const {data, info} = await sharp(name).resize({height: h}).png().toBuffer({resolveWithObject: true})
    return {data, w: info.width, label}
  })))
}
const width = Math.max(...rows.map(row => row.reduce((sum, {w}) => sum + w + gap, gap))), parts = []
rows.forEach((row, j) => {
  let left = gap
  for (const {data, w, label} of row) {
    const top = j * (h + title)
    parts.push({input: Buffer.from(`<svg width="${w}" height="${title}"><text y="21" font-family="Helvetica" font-size="17" fill="#222">${label}</text></svg>`), left, top}, {input: data, left, top: top + title})
    left += w + gap
  }
})
await sharp({create: {width, height: rows.length * (h + title) + gap, channels: 3, background: '#f4f2ef'}}).composite(parts).png().toFile(out)
