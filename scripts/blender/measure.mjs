// Измерения готового кадра: node scripts/blender/measure.mjs vanity|shower файл.png
// Вертикали, выбеленные и чёрные пиксели, цвет рядом с образцами.
import sharp from 'sharp'

const [view, file] = process.argv.slice(2)
// Доли кадра. edge: x у верхнего и нижнего конца ребра; patch: x, y, ширина, высота; lamps: видимые светильники и их отражения.
const views = {
  vanity: {
    edges: {
      'косяк двери': [.0264, .20, .54], 'левая перегородка полок': [.2571, .16, .50], 'правая перегородка полок': [.7443, .16, .50],
      'левый край тумбы': [.3643, .63, .76], 'правый край тумбы': [.6371, .63, .76], 'шкаф в зеркале': [.4993, .29, .44]
    },
    patches: {
      потолок: [.40, .03, .2, .05], 'стена слева': [.09, .30, .04, .1], 'стена справа': [.92, .42, .05, .1], фартук: [.29, .53, .15, .03],
      пол: [.36, .93, .28, .03], 'торец столешницы': [.12, .594, .7, .012], 'дерево тумбы': [.39, .64, .22, .1], 'корпус машины': [.12, .83, .13, .02]
    },
    lamps: [[.20, .06, .10, .04], [.70, .06, .10, .04], [.29, .18, .07, .035], [.64, .18, .07, .035], [.33, .245, .07, .03], [.59, .265, .07, .03]],
    wood: 'дерево тумбы'
  },
  shower: {
    edges: {
      'угол слева': [.2186, .35, .78], 'торец инсталляции': [.5014, .06, .87], 'щель дверец': [.6843, .07, .43], 'угол справа': [.8686, .50, .87]
    },
    patches: {
      потолок: [.30, .02, .15, .04], 'стена слева': [.12, .40, .07, .08], 'стена справа': [.89, .36, .06, .08], 'фасад инсталляции': [.62, .65, .22, .07],
      пол: [.25, .93, .3, .04], дерево: [.52, .30, .3, .1], унитаз: [.66, .84, .08, .04]
    },
    lamps: [[.25, .07, .10, .05], [.70, 0, .10, .04]],
    wood: 'дерево'
  }
}
const samples = {
  'камень • образец Pamesa': 'references/materials/pamesa-erding-pearl.jpg',
  'дерево • образец EGGER': 'assets/textures/bathroom/egger/H1369_40.jpg'
}

const load = async path => {
  const {data, info} = await sharp(path).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject: true})
  return {data, w: info.width, h: info.height}
}
const mean = ({data, w, h}, [x, y, dx, dy] = [0, 0, 1, 1]) => {
  const sum = [0, 0, 0], x1 = Math.floor((x + dx) * w), y1 = Math.floor((y + dy) * h)
  let count = 0
  for (let j = Math.floor(y * h); j < y1; j++) for (let i = Math.floor(x * w); i < x1; i++, count++) for (let c = 0; c < 3; c++) sum[c] += data[3 * (j * w + i) + c]
  return sum.map(v => v / count)
}
const lab = rgb => {
  const [r, g, b] = rgb.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  const [x, y, z] = [(.4124 * r + .3576 * g + .1805 * b) / .95047, .2126 * r + .7152 * g + .0722 * b, (.0193 * r + .1192 * g + .9505 * b) / 1.08883]
    .map(v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const show = rgb => {
  const [l, a, b] = lab(rgb)
  return `RGB ${rgb.map(Math.round).join(' ')}  L ${l.toFixed(0)} a ${a.toFixed(1)} b ${b.toFixed(1)}`
}

const shot = await load(file), {edges, patches, lamps} = views[view]
console.log(`${file}: ${shot.w} × ${shot.h}`)

// В каждой строке берётся самый сильный перепад яркости в узком окне с точностью до доли пикселя.
// Наклон — медиана по парам строк, поэтому рисунок камня рядом с ребром его не сдвигает.
console.log('Вертикали, отклонение от края кадра:')
for (const [name, [x, y0, y1]] of Object.entries(edges)) {
  const centre = Math.round(x * shot.w), reach = Math.max(3, Math.round(shot.w * .005)), points = []
  const top = Math.round(y0 * shot.h), bottom = Math.floor(y1 * shot.h)
  const at = (i, j) => { const k = 3 * (j * shot.w + i); return shot.data[k] + shot.data[k + 1] + shot.data[k + 2] }
  const force = (i, j) => (at(i + 1, j) - at(i - 1, j))
  // Сначала общее для всех строк положение и знак перепада, потом уточнение в каждой строке.
  let best = centre, sign = 1, strongest = 0
  for (let i = centre - reach; i <= centre + reach; i++) {
    let total = 0
    for (let j = top; j < bottom; j++) total += force(i, j)
    if (Math.abs(total) > strongest) { strongest = Math.abs(total); best = i; sign = Math.sign(total) }
  }
  for (let j = top; j < bottom; j++) {
    let i = best
    for (let n = best - 2; n <= best + 2; n++) if (sign * force(n, j) > sign * force(i, j)) i = n
    const [l, m, r] = [i - 1, i, i + 1].map(n => sign * force(n, j)), curve = l - 2 * m + r
    if (m > 12) points.push([j, i + (curve ? Math.max(-.5, Math.min(.5, .5 * (l - r) / curve)) : 0)])
  }
  const slopes = [], half = points.length >> 1
  for (let k = 0; k < half; k++) slopes.push((points[k + half][1] - points[k][1]) / (points[k + half][0] - points[k][0]))
  slopes.sort((a, b) => a - b)
  console.log(`  ${name}: ${(Math.atan(slopes[slopes.length >> 1]) * 180 / Math.PI).toFixed(3)}°, строк ${points.length}`)
}

let white = 0, whiteLamps = 0, black = 0
for (let j = 0; j < shot.h; j++) for (let i = 0; i < shot.w; i++) {
  const k = 3 * (j * shot.w + i), low = Math.min(shot.data[k], shot.data[k + 1], shot.data[k + 2]), high = Math.max(shot.data[k], shot.data[k + 1], shot.data[k + 2])
  if (low >= 250) lamps.some(([x, y, w, h]) => i > x * shot.w && i < (x + w) * shot.w && j > y * shot.h && j < (y + h) * shot.h) ? whiteLamps++ : white++
  if (high <= 3) black++
}
const percent = n => (100 * n / shot.w / shot.h).toFixed(3) + ' %'
console.log(`Выбелено вне светильников: ${percent(white)}, светильники: ${percent(whiteLamps)}, чёрных: ${percent(black)}`)
console.log('Цвет:')
for (const [name, path] of Object.entries(samples)) console.log(`  ${name}: ${show(mean(await load(path)))}`)
for (const [name, box] of Object.entries(patches)) console.log(`  ${name}: ${show(mean(shot, box))}`)
