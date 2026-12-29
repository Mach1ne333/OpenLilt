// Original procedural illustration for the example notebook. Keep the seed fixed
// so a source checkout can recreate the banner without a network request.
import sharp from 'sharp'
export async function lake(output) {
  let seed = 927
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const num = (n) => Number(n.toFixed(2))
  const W = 1800,
    H = 400
  let svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="s" x2="0" y2="1"><stop stop-color="#e6eeea"/><stop offset="1" stop-color="#fff5db"/></linearGradient>
      <linearGradient id="w" x2="0" y2="1"><stop stop-color="#c2d6ce"/><stop offset=".23" stop-color="#d6e2d9"/><stop offset="1" stop-color="#7fa9a3"/></linearGradient>
      <linearGradient id="mist" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#f3f1da" stop-opacity=".72"/></linearGradient>
      <linearGradient id="pink" x2="0" y2="1"><stop stop-color="#ef9c67"/><stop offset="1" stop-color="#ffcf86"/></linearGradient>
    </defs>
    <path fill="url(#s)" d="M0 0H1800V300H0z"/>
    <circle fill="url(#pink)" cx="1250" cy="113" r="57"/>`
  const path = (d, fill, alpha = 1) => {
    svg += `<path d="${d}" fill="${fill}" opacity="${num(alpha)}"/>`
  }
  const line = (x, y, w, h, fill, opacity) =>
    path(
      `M${num(x)} ${num(y)}l${num(w * 0.76)} ${-h / 2} ${num(w * 0.24)} ${h / 2} -${num(w * 0.51)} ${h / 2}z`,
      fill,
      opacity,
    )
  for (let i = 0; i < 45; i++)
    line(rand() * W - 100, 50 + rand() * 100, 30 + rand() * 420, rand() * 4, '#fffbef', rand() * 0.42)
  function pine(x, y, h, fill) {
    const w = h * (0.125 + rand() * 0.11),
      n = 8 + Math.floor(h / 12)
    if (h < 10) {
      path(`M${x - w} ${y}l${w} -${h} ${w} ${h}Z`, fill)
      return
    }
    const bend = (rand() - 0.5) * h * 0.09
    let d = `M${num(x + bend)} ${num(y - h)}`
    for (let side of [-1, 1]) {
      if (side > 0) d += `L${num(x + 0.011 * h)} ${y}L${num(x + 0.011 * h)} ${num(y - 0.16 * h)}`
      for (let k = 0; k < n; k++) {
        const f = (side === -1 ? k + 1 : n - k) / n
        const a = x + bend * (1 - f)
        const sy = y - h + f * h * 0.83
        const v = w * (0.13 + f * 0.88) * side * (0.58 + rand() * 0.65)
        d += `L${num(a + v * 0.16)} ${num(sy - h * 0.078)} l${num(v * 0.58)} ${num(h * 0.045)} ${-num(v * 0.1)} ${-num(h * 0.005)} L${num(a + v)} ${num(sy + rand() * 0.04 * h)} l${-num(v * 0.45)} ${-num(h * 0.005)}`
      }
      if (side === -1) d += `L${num(x - h * 0.012)} ${num(y - 0.16 * h)}L${num(x - h * 0.012)} ${y}`
    }
    path(d + 'Z', fill)
  }
  const profile = (points, x) => {
    const t = (x / W) * (points.length - 1)
    const n = Math.min(points.length - 2, Math.max(0, Math.floor(t)))
    return points[n] + (points[n + 1] - points[n]) * (t - n)
  }
  function ridge(points, fill, base, scale, trees = 0) {
    const heights = []
    let r = 0,
      d = `M0 ${base}`
    for (let x = 0; x <= W; x += 2) {
      r = r * 0.95 + (rand() - 0.5) * scale
      const y = profile(points, x) + r + Math.sin(x / 19) * scale + Math.sin(x / 43) * scale * 1.4
      heights.push(y)
      d += `L${x} ${num(y)}`
    }
    path(d + `V${base}Z`, fill)
    if (trees)
      for (let x = 0; x < W; x += 2 + Math.floor(rand() * 4)) {
        const y = heights[Math.floor(x / 2)]
        if (y < base) pine(x, num(y + 5), num(trees * (0.35 + rand() * 0.85)), fill)
      }
  }
  ridge(
    [100, 62, 100, 94, 125, 164, 135, 115, 146, 165, 137, 95, 136, 172, 183, 169, 132, 92, 55, 64, 100],
    '#b1c7be',
    280,
    2.7,
  )
  ridge(
    [
      98, 144, 120, 153, 118, 94, 126, 165, 147, 180, 200, 175, 184, 214, 164, 152, 113, 138, 129, 92,
      104,
    ],
    '#94b5ac',
    280,
    3.5,
  )
  path('M0 115H1800V250H0z', 'url(#mist)')
  ridge(
    [86, 116, 157, 145, 160, 199, 175, 172, 199, 215, 204, 224, 235, 203, 171, 187, 157, 112, 99],
    '#719d94',
    270,
    2.5,
    11,
  )
  path('M0 145H1800V274H0z', 'url(#mist)')
  ridge(
    [72, 113, 168, 176, 205, 207, 234, 256, 248, 257, 250, 235, 210, 200, 156, 135, 85],
    '#50877c',
    273,
    2,
    20,
  )
  path('M0 200H1800V277H0z', 'url(#mist)')
  path('M0 269H1800V400H0z', 'url(#w)')
  for (let i = 0; i < 1200; i++)
    line(
      rand() * W,
      269 + rand() * 131,
      3 + rand() * 77,
      0.3 + rand() * 1.3,
      rand() > 0.55 ? '#f4f3db' : '#548780',
      rand() * 0.43,
    )
  for (let i = 0; i < 86; i++)
    line(
      1182 + rand() * 115,
      270 + rand() * 120,
      6 + rand() * 64,
      1 + rand() * 2,
      '#fff2c5',
      rand() * 0.66,
    )
  function headland(x1, x2, top, base, color, height, side) {
    const land = (x) =>
      base -
      (base - top) * Math.pow(Math.max(0, side ? (x - x1) / (x2 - x1) : 1 - (x - x1) / (x2 - x1)), 1.4) +
      Math.cos(x / 40) * 5
    let d = `M${x1} ${base}`
    for (let x = x1; x < x2; x += 4) {
      const y = land(x) + rand() * 4
      d += `L${x} ${num(y)}`
      const power = Math.max(0, (base - y) / (base - top))
      pine(x, num(y + 5), num(6 + (0.18 + rand() * 0.82) * power * height), color)
    }
    path(d + `L${x2} ${base}Z`, color)
    for (let i = 0; i < (x2 - x1) * 0.5; i++) {
      const x = x1 + rand() * (x2 - x1)
      line(x, base + rand() * (base - land(x)) * 0.32, 3 + rand() * 50, rand() * 3, color, rand() * 0.65)
    }
  }
  headland(-10, 834, 180, 282, '#366f65', 99, false)
  headland(1300, 1830, 213, 293, '#38756a', 75, true)
  headland(-10, 580, 225, 321, '#1b554d', 170, false)
  headland(1490, 1830, 235, 332, '#235f56', 120, true)
  for (const [x, y, h] of [
    [18, 317, 285],
    [128, 309, 205],
    [193, 314, 213],
    [280, 318, 160],
    [1740, 326, 218],
    [1800, 351, 250],
    [1660, 322, 142],
  ])
    pine(x, y, h, '#174e46')
  headland(-40, 305, 328, 410, '#123e39', 140, false)
  headland(1645, 1830, 346, 407, '#17463f', 147, true)
  for (const [x, y, k] of [
    [772, 82, 1],
    [834, 59, 0.8],
    [881, 79, 0.5],
    [735, 94, 0.45],
    [795, 106, 0.62],
  ]) {
    svg += `<path transform="translate(${x} ${y})scale(${k})" d="M-17 -6 Q-4 -4 0 2Q4 -6 15 -7Q6 -7 0 -2Q-4 -8 -17 -6" fill="#305c55"/>`
  }
  path('M994 333Q1044 341 1092 332L1071 345H1014Z', '#25554b')
  path('M1029 338l6-16 7 1 8 15z', '#b45f39')
  path('M1027 321l12-8 10 8z', '#37584d')
  path('M1031 328l33 20 2-1-33-21Z', '#354e43')
  line(987, 349, 120, 2, '#2d4a40', 0.75)
  for (let i = 0; i < 16; i++)
    line(1002 + rand() * 63, 351 + rand() * 15, 8 + rand() * 21, 1, '#245a50', rand() * 0.65)
  const { data, info } = await sharp(Buffer.from(svg + '</svg>'))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i += 3) {
    const grain = (rand() + rand() - 1) * 10
    for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.max(0, data[i + c] + grain))
  }
  await sharp(data, { raw: info }).png({ palette: true, colours: 192, dither: 0.45 }).toFile(output)
}
