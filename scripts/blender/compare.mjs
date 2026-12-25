// Лист сравнения «эталон — сейчас — новый»: node scripts/blender/compare.mjs vanity|shower [высота]
import sharp from 'sharp'

const [view, height = '1050'] = process.argv.slice(2), h = +height, gap = 24, title = 56
const files = {
  vanity: ['references/renders/bathroom-vanity-v1.png', 'assets/renders/bathroom/mirror.png'],
  shower: ['references/renders/bathroom-shower-and-wc-v1.png', 'assets/renders/bathroom/shower.png']
}[view]
const names = ['Эталон', 'Сейчас', 'Новый, Cycles'], parts = []
let left = gap
for (const [i, file] of [...files, `.preview/blender/bathroom-${view}.png`].entries()) {
  const {data, info} = await sharp(file).resize({height: h}).png().toBuffer({resolveWithObject: true})
  const label = `<svg width="${info.width}" height="${title}"><text x="0" y="36" font-family="Helvetica" font-size="26" fill="#222">${names[i]}</text></svg>`
  parts.push({input: Buffer.from(label), left, top: 0}, {input: data, left, top: title})
  left += info.width + gap
}
const out = `.preview/blender/compare-${view}.png`
await sharp({create: {width: left, height: h + title + gap, channels: 3, background: '#f4f2ef'}}).composite(parts).png().toFile(out)
console.log(out)
