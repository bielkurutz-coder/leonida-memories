type Palette = {
  zenith: string
  sky: string
  horizon: string
  sunlit: string
  water: string
  far: string
  middle: string
  ink: string
  accent: string
}

const palettes: Palette[] = [
  { zenith: '#515781', sky: '#c3829a', horizon: '#f6a984', sunlit: '#ffe3a9', water: '#454a72', far: '#ad7d93', middle: '#68566f', ink: '#242638', accent: '#f59878' },
  { zenith: '#467b9b', sky: '#83bec4', horizon: '#d4e3cc', sunlit: '#fff0c9', water: '#24797d', far: '#8eb4ad', middle: '#548486', ink: '#213e49', accent: '#b67055' },
  { zenith: '#7689ac', sky: '#e7a798', horizon: '#ffcfac', sunlit: '#ffebba', water: '#747e9c', far: '#ae9aa6', middle: '#937582', ink: '#443f58', accent: '#ce826f' },
  { zenith: '#304861', sky: '#648a93', horizon: '#b7b9a0', sunlit: '#e8d9ad', water: '#436675', far: '#819790', middle: '#536e71', ink: '#233d47', accent: '#ac9876' },
  { zenith: '#6c8c9f', sky: '#b4c9be', horizon: '#e8d8b4', sunlit: '#fff0cc', water: '#5e888c', far: '#93a5a3', middle: '#63767e', ink: '#394957', accent: '#c28b70' },
  { zenith: '#687499', sky: '#b49cb3', horizon: '#e0b6ad', sunlit: '#f8d9bb', water: '#5b7290', far: '#9d90a3', middle: '#706d85', ink: '#354354', accent: '#c3918a' },
  { zenith: '#ac8496', sky: '#d9a392', horizon: '#ecc79b', sunlit: '#ffe1a9', water: '#7d808d', far: '#a48f95', middle: '#8a7579', ink: '#514c58', accent: '#b9786b' },
  { zenith: '#54788f', sky: '#93a8ae', horizon: '#d4c5b0', sunlit: '#efdabd', water: '#627d8b', far: '#819499', middle: '#59727d', ink: '#354956', accent: '#aa8d78' },
]

function randomSource(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

type Random = ReturnType<typeof randomSource>
const round = (value: number) => Math.round(value * 10) / 10

function path(d: string, fill: string, opacity = 1) {
  return `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`
}

function line(d: string, color: string, width = 1, opacity = 1) {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`
}

function use(id: string, transform: string, color: string, opacity = 1) {
  return `<use href="#${id}" transform="${transform}" color="${color}" opacity="${opacity}"/>`
}

function trunk(x: number, y: number, scale: number, color: string, lean = 0) {
  return use('palm', `translate(${x} ${y}) rotate(${lean}) scale(${scale})`, color)
}

function palmDefinition() {
  // One feathered frond is instanced at several angles. Its individual leaflets follow the curve.
  let feather = ''
  for (let i = 1; i <= 17; i++) {
    const t = i / 18
    const x = round(88 * t)
    const y = round(49 * t * t - 52 * t)
    const size = round((.35 + Math.sin(t * Math.PI) * .75) * 20)
    feather += `M${x} ${y}q${round(size * .4)} -2 ${round(size * .84)} -${round(size * .75)}q-${round(size * .37)} ${round(size * .85)} -${round(size * .84)} ${round(size * .75)}Z`
    feather += `M${x} ${y}q${round(size * .43)} 1 ${round(size * .69)} ${size}q-${round(size * .38)} -${round(size * .65)} -${round(size * .69)} -${size}Z`
  }
  const branches = [[0, 1.1], [-38, .88], [29, .94], [63, .77], [-66, .65], [177, 1], [143, .84], [207, 1.06], [240, .77]]
  return `<g id="frond">${path(feather, 'currentColor')}${line('M0 0Q44-26 91 0', 'currentColor', 1.8)}</g>
    <g id="palm">${path('M-7 1C1-54 26-115 19-170L24-172C38-110 14-38 8 1Z', 'currentColor')}
    ${line('M-2-1C5-55 29-122 22-169', '#ead8bc', 1.1, .22)}
    <g transform="translate(22 -171)">${branches.map(([r, s]) => use('frond', `rotate(${r}) scale(${s})`, 'inherit')).join('')}</g></g>`
}

const palm = palmDefinition()

function definitions(p: Palette, scene: number) {
  const skyColors = [p.zenith, p.sky, p.horizon, p.sunlit]
  const stops = [0, .43, .79, 1]
  return `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2=".12" y2="1">${skyColors.map((color, i) => `<stop offset="${stops[i]}" stop-color="${color}"/>`).join('')}</linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2=".2" y2="1"><stop stop-color="${p.horizon}"/><stop offset=".17" stop-color="${scene === 1 ? '#85c5b6' : p.far}"/><stop offset="1" stop-color="${p.water}"/></linearGradient>
    <linearGradient id="stone" x1="0" y1="0" x2="1" y2=".35"><stop stop-color="${p.middle}"/><stop offset=".58" stop-color="${p.far}"/><stop offset="1" stop-color="${p.horizon}"/></linearGradient>
    <linearGradient id="sand" x2=".12" y2="1"><stop stop-color="${p.horizon}"/><stop offset=".4" stop-color="#dda77f"/><stop offset="1" stop-color="#ab8184"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="${p.sunlit}" stop-opacity=".65"/><stop offset=".52" stop-color="${p.horizon}" stop-opacity=".2"/><stop offset="1" stop-color="${p.horizon}" stop-opacity="0"/></radialGradient>
    <radialGradient id="lens" cx=".48" cy=".43" r=".78"><stop offset=".48" stop-color="#172944" stop-opacity="0"/><stop offset="1" stop-color="#16243a" stop-opacity=".26"/></radialGradient>
    <pattern id="windows" width="8" height="6.6" patternUnits="userSpaceOnUse"><path fill="${p.sunlit}" opacity=".66" d="M1 1h2.2v1.4H1zM5 4h1.4v1.1H5z"/><path d="M0 5.8h8" stroke="${p.ink}" stroke-width=".55" opacity=".47"/></pattern>
    <pattern id="grain" width="8" height="9" patternUnits="userSpaceOnUse"><path fill="#fff" d="M.5 1h.7v.9H.5zm3 3h.8v.5h-.8zm3.8 2.5h.5v.8h-.5z"/><path fill="#18152a" d="M2 7h.9v.7H2zm4-5h.6v.8H6z"/></pattern>
    ${palm}
    </defs>`
}

function treeLine(base: number, height: number, color: string, rng: Random) {
  let d = `M-5 ${base}`
  for (let x = -5; x < 970; x += 12) {
    const top = round(base - height * (.5 + .25 * Math.sin(x / 47) + rng() * .45))
    d += `Q${x + 2} ${top - 3} ${x + 6} ${top}t6 1`
  }
  return path(d + `V${base + 3}H-5Z`, color)
}

function clouds(scene: number, p: Palette, rng: Random) {
  let shape = ''
  if (scene === 1) {
    // The high sun is out of frame. Soft cumulus backs pick up cool shadow underneath.
    const cloud = 'M-9 31q8-4 17-4 7-6 15-4 0-5 9-9 9-6 16-2 4-7 7-8 2-6 12-6 8-2 14 5 6-1 10 7 4 1 4 5 5-3 12-1 9-3 16 6 7-2 15 3 7-1 16 4-32 1-62 3-46 1-71 0Z'
    return [[14, 104, 1.28], [220, 153, .64], [438, 76, 1.4], [696, 128, .79], [808, 103, 1.15]].map(([x, y, s]) =>
      `<g transform="translate(${x} ${y}) scale(${s})">${path(cloud, p.far, .55)}<g transform="translate(0 -4)">${path(cloud, p.sunlit, .78)}</g>${path('M12 25q9-2 16-12 10-1 13 3 7-10 13-7 8-2 15 9 6-4 12-3 9-2 15 5 8-3 19 2l14 4q-65 7-117-1Z', p.far, .4)}${line('M20 28q22 2 33-2 35 3 71 0', p.far, 1, .49)}</g>`,
    ).join('')
  }
  const height = scene === 3 ? 135 : 62
  for (let i = 0; i < 9; i++) {
    const x = Math.round(rng() * 820 - 90)
    const y = Math.round(height + rng() * 150)
    const width = Math.round(85 + rng() * 190)
    const h = Math.round(2 + rng() * 5)
    shape += `<g transform="translate(${x} ${y}) scale(${round(width / 100)} 1)">${path(`M0 0q18 -${h} 34 -${h - 1}t28 -2q11 -1 34 2-14 2-40 3t-56 0Z`, i % 3 ? p.sunlit : p.middle, i % 3 ? .27 : .24)}</g>`
  }
  return shape
}

function sky(scene: number, p: Palette, rng: Random) {
  const lightX = [630, 205, 133, 716][scene]
  const lightY = [229, 24, 267, 228][scene]
  let result = '<rect width="960" height="364" fill="url(#sky)"/>'
  result += `<ellipse cx="${lightX}" cy="${lightY}" rx="${scene === 3 ? 260 : 330}" ry="210" fill="url(#glow)"/>`
  if (scene === 0) result += `<circle cx="${lightX}" cy="${lightY}" r="29" fill="${p.sunlit}"/>`
  result += clouds(scene, p, rng)
  if (scene === 3) {
    const points = Array.from({ length: 13 }, () => `M${Math.round(rng() * 940)} ${Math.round(rng() * 105)}h1.5v1h-1.5Z`).join('')
    result += path(points, p.sunlit, .7)
  } else {
    const x = scene === 2 ? 341 : 737
    result += `<g transform="translate(${x} 119)">${line('M0 0q5-3 9 2 3-6 9-6m20 16q4-3 7 1 3-5 7-5m22-12q3-2 5 1 2-4 6-4', p.middle, 1.8, .85)}</g>`
  }
  return result
}

function water(y: number, p: Palette, rng: Random, glint: number) {
  const layers = ['', '', '', '']
  for (let i = 0; i < 170; i++) {
    const x = round(rng() * 1010 - 40)
    const t = rng()
    const lineY = round(y + t * (542 - y))
    const width = round((2 + t * 42) * (.45 + rng()))
    const layer = Math.abs(x - glint) < 25 + t * 80 ? 0 : 1 + i % 3
    layers[layer] += `M${x} ${lineY}q${round(width * .5)} -1 ${width} 0`
  }
  return path(`M0 ${y}H960V540H0Z`, 'url(#water)')
    + layers.map((d, i) => line(d, [p.sunlit, p.horizon, p.middle, p.sunlit][i], [1.3, 1.2, .8, .6][i], [.7, .49, .3, .34][i])).join('')
}

function city(p: Palette, rng: Random) {
  const base = 309
  let result = water(base, p, rng, 630)
  let blocks = '', reflections = '', reflectedLights = ''
  for (let x = -5; x < 970;) {
    const width = Math.round(11 + rng() * 23)
    const h = Math.round(14 + rng() * (29 + 47 * Math.sin(x / 135) ** 2))
    blocks += `M${x} ${base}v-${h}h${width}v${h}Z`
    x += width + Math.round(1 + rng() * 7)
  }
  result += path(blocks, p.far) + path(blocks, 'url(#windows)', .38)
  const towers = [
    [158, 34, 52], [247, 47, 99], [284, 30, 77], [338, 43, 119], [392, 35, 137],
    [441, 63, 96], [515, 45, 67], [567, 37, 82], [647, 45, 95], [710, 27, 61], [763, 52, 58], [863, 32, 45],
  ]
  for (const [x, w, h] of towers) {
    const top = base - h
    const side = Math.round(w * .22)
    const topEdge = `M${x} ${base}V${top + 6}h${side}v-6h${w - side * 2}v5h${side}V${base}Z`
    result += path(topEdge, p.middle) + path(topEdge, 'url(#windows)') +
      path(`M${x + w - side} ${top}l${side} 5v${h - 5}h-${side}Z`, p.ink, .44) +
      line(`M${x + 2} ${top + 7}v${h - 8}m${side - 3} -${h - 5}h${w - 2 * side}`, p.sunlit, 1.1, .74)
    for (let depth = 3; depth < h * .55; depth += 3 + Math.floor(depth / 15)) {
      const left = round(x + rng() * 5 - 2 + Math.sin(depth) * depth * .08)
      const length = round(w * (.82 - depth / h + .15 * rng()))
      reflections += `M${left} ${base + depth}h${length}`
      if (rng() > .53) reflectedLights += `M${round(left + rng() * w)} ${base + depth + 2}h${round(1 + rng() * 6)}`
    }
  }
  result += line(reflections, p.middle, 2.3, .38) + line(reflectedLights, p.sunlit, 1.2, .55)
  // A stepped beacon and slim antenna interrupt the row of flat residential roofs.
  result += path('M389 177v-13l6-4v-11h4v-6h4v7h4v10l8 4v15Z', p.middle)
    + line('M391 166h18m-13-12h9m-4-10v-15', p.sunlit, 1.5, .86)
    + path('M516 308v-68l8-5v-5h28l7 8v70Z', p.middle)
    + line('M522 240h32m-32 7h35m-35 8h35m-35 8h35m-35 8h35m-35 8h35m-35 8h35m-35 8h35', p.horizon, 1.6, .75)
    + treeLine(base, 9, p.ink, rng)
  // A rounded Ocean Drive facade catches the evening light on its stepped cornices.
  result += `<g transform="translate(57 -42) scale(1.05 1.15)">` + path('M0 275 63 259v-28l23-5v-12l38-8 10 4v11l34 8v16l46 16v70H0Z', 'url(#stone)')
    + path('m125 206 9 4v11l34 8v16l46 16v70h-89Z', p.middle)
    + path('M0 276 125 248v80H0Z', 'url(#windows)', .75)
    + line('M0 270 124 243l88 21M0 278l125-27 89 21M0 304l125-23 89 16M87 229l38-8 42 11M96 219l27-6 11 4', p.sunlit, 3)
    + line('M128 214v107m6-101v101m6-97v97', p.accent, 2.2)
    + path('M-57 330v-46l60-13v55Z', p.middle) + line('M-36 291l38-8m-38 16 38-8m-38 16 38-8', p.horizon, 2) + '</g>'
    + path('M0 322q100-14 224-14t185 2l-5 5-286 13L0 352Z', p.ink)
    + line('M4 331q153-20 240-19l137 1', p.accent, 2, .82)
    + path('M0 476q80-17 146 14t165 50H0Z', p.ink)
    + trunk(49, 499, 1.51, p.ink, 8) + trunk(101, 481, .85, p.ink, -12)
    + trunk(218, 315, .27, p.ink, 4) + trunk(239, 316, .22, p.ink, -4)
  return result
}

function keys(p: Palette, rng: Random) {
  const base = 279
  let result = water(base, p, rng, 180)
  result += path('M0 338q147-20 281-13t274-10l95 4q-201 26-336 20t-314 29ZM419 452q121-29 221-24t320-31v12q-144 37-268 30t-273 24Z', p.sunlit, .23)
    + treeLine(base, 10, p.far, rng)
    + path('M672 281q39-13 81-13t64 6q39-1 56 7Z', p.middle)
  for (const [x, scale] of [[732, .13], [743, .17], [753, .12], [788, .11]]) result += trunk(x, 274, scale, p.middle, -6)
  // Bridge deck and piers share a vanishing point to the right.
  for (const [x, y, h] of [[78, 185, 242], [243, 208, 178], [382, 229, 122], [500, 243, 84], [594, 255, 57], [668, 264, 36], [728, 271, 22], [777, 276, 11]]) {
    const w = round(h * .13)
    const pier = `M${x} ${y}h${w}l-${round(w * .25)} ${round(h * .12)}v${round(h * .88)}h-${round(w * .49)}l-${round(w * .06)} -${round(h * .88)}Z`
    result += path(pier, p.middle) + line(`M${round(x + w * .74)} ${round(y + h * .12)}v${round(h * .87)}`, p.sunlit, Math.max(1, w * .12), .86)
      + path(`M${x} ${y + h}h${w}l-${round(h * .28)} ${round(h * .24)}h-${round(w * .45)}Z`, p.ink, .2)
  }
  let rail = '', lamps = ''
  for (let x = -15; x < 802; x += x < 300 ? 16 : 10) {
    const y = round(141 + x * .172)
    rail += `M${x} ${y}v${round(8 - x * .0075)}`
  }
  for (const [x, h] of [[46, 36], [201, 29], [345, 22], [490, 16], [605, 11], [709, 7]]) {
    lamps += `M${x} ${round(144 + x * .172)}v-${h}q0-3 5-3h${Math.round(h / 5)}`
  }
  result += path('M-2 148 818 279 855 284 823 284-2 181Z', p.ink) + path('M-2 148 820 279-2 161Z', 'url(#stone)')
    + line('M0 147 824 280M0 140 804 279', p.sunlit, 2.4) + line(rail, p.middle, 1.7) + line(lamps, p.ink, 1.7, .87)
    + path('M585 357q30 0 52-6l-10 10q-20 5-35 2Z', '#ede0c9') + path('m602 354 5-9h10l7 8Z', p.middle)
    + line('M583 363q-17 3-38 2m38 2-18 3', p.sunlit, 1.6, .8)
    + path('m394 298 13-2-3 3-9 1zm5-2 3-9 1 9Z', p.sunlit, .94)
    + path('m866 269 21-4 24 3v5h-45Zm-31 4 11-6 11 4v5h-22Z', p.sunlit, .76)
    + line('M875 273v4m15-7v6m6-6v6', p.middle, 1.4)
    + path('M961 404q-62 12-114 48t-121 44q-38 19-66 44h300Z', p.middle)
    + path('M960 423q-88 18-140 61t-112 56h252Z', p.ink) + trunk(936, 444, .74, p.ink, -8)
  return result
}

function shore(p: Palette, rng: Random) {
  const surf = 'M-20 292q126-8 224 15t249 23q118 2 227 37t165 40q66 13 135 34'
  let result = water(258, p, rng, 133)
  result += path('M665 258q81-9 141-11 80-2 154-25v36Z', p.far, .85)
    + path(surf + 'V540H-20Z', 'url(#sand)')
    + `<g transform="translate(0 10)">${line(surf, p.sunlit, 7, .55)}</g>` + line(surf, '#ffeacc', 2.5, .98)
    + line('M0 278q154 1 231 17t237 20m43 7q88 0 158 22t133 32m32 6 92 22', p.sunlit, 1.7, .83)
    + path('M0 451q147-29 247 4t235 85H0Z', p.middle) + path('M0 473q156-24 257 27l98 40H0Z', p.ink)
  // Low morning light throws the elevated lifeguard station's shadow across the sand.
  let foam = '', wetSand = ''
  for (let i = 0; i < 55; i++) {
    const x = round(rng() * 970)
    const y = round(282 + .135 * x + 8 * Math.sin(x / 115) + rng() * 10)
    foam += `M${x} ${y}q3 1 7 0`
    wetSand += `M${x} ${round(y + 23 + rng() * 120)}l${round(2 + rng() * 6)} 1`
  }
  result += line(foam, p.sunlit, .9, .65) + line(wetSand, p.middle, 1, .4)
    + path('m583 429 81-4 197 58-89-2Z', p.middle, .46)
    + `<g transform="translate(627 423) rotate(-1) scale(1.2)">
    ${path('M-39-43h8v53h-6Zm63 1h7v45h-7Zm-54 16 59 23-2 4-59-23Z', p.ink)}
    ${path('M-48-42h91v9h-91Z', p.sunlit)}${path('M-46-32h88v4h-88Z', p.ink)}
    ${path('M-34-85h60v48h-60Z', '#c8bca6')}${path('m26-85 15-7v50L26-37Z', p.middle)}
    ${path('M-34-65h60v23h-60Z', p.accent)}${path('M-29-81h50v15h-50Z', '#527c84')}
    ${line('M-13-82v17m19-17v17M-34-59h60m-59 4h59', p.sunlit, 2)}
    ${path('M-47-86 28-87l21-9-71-2Z', '#a4b8ab')}${line('m-47-86 75-1 21-9', p.sunlit, 3)}
    ${line('M-47-33v-19m0 2h15m59-3h21v16M39-39l27 49m-17-48 25 43m-26-31 7-2m-3 10 7-2m-2 10 7-2m-3 10 7-2', p.ink, 2.5)}
    </g>` + trunk(86, 487, 1.25, p.ink, 13) + trunk(18, 469, .88, p.ink, -8)
  result += line('M45 540q22-43 25-69m-15 54q-17-47-32-55m42 70q13-35 35-54m-27 54q15-27 21-30m-53 30q-6-38-15-48', p.ink, 2.6)
  return result
}

function cypress(x: number, y: number, scale: number, p: Palette) {
  const branches = 'M-12 0q17-45 11-100l-26-26 23 17-7-38 15 37 27-23-23 31-1 59L18 0ZM-39-106l-14-22 28 24m46-13 22-24-17 31Z'
  return `<g transform="translate(${x} ${y}) scale(${scale})">${path(branches, p.ink)}
    ${path('M-86-122q-7-6 5-10-7-8 13-11-6-9 15-11 7-13 29-12 3-11 19-10 13-9 24 0 22-4 29 12 16-4 22 6 21 2 19 12 19 0 23 9-10 6-32 4-16 10-38 3-15 11-28 4-19 7-35-1-25 2-38-5Z', p.ink)}
    ${path('M-66-147q9-8 23-7 8-13 25-12 6-9 18-7 12-4 23 5-18-1-26 5-21-4-31 6-21-3-32 10Zm48 10q7-7 18-5 11-10 27-5 9-4 20 2-15 0-21 4-17-4-27 4Z', p.middle, .62)}
    ${line('M-62-134q0 14 5 20t3-12m11-4q-2 17 3 32 2-19 0-28m28-3q0 11 3 18m33-16q-2 27 1 35 6-20 5-32m18-5q0 15 4 24m12-24v12', p.middle, 2.4, .83)}
    ${line('M-7-6q8-38 6-90m-36-50q26-13 43-12', p.middle, 2, .65)}</g>`
}

function marsh(p: Palette, rng: Random) {
  const y = 281
  let result = water(y, p, rng, 711) + treeLine(y, 35, p.far, rng)
  result += path('M0 274q79-18 175 1t160 8q-117 18-185 9-58 10-150 11ZM960 260q-94 15-166 21t-153 26q105-3 166-10t153-8Z', p.middle)
    + cypress(294, 291, .46, p) + cypress(764, 283, .37, p)
    + path('M0 308q79 1 161 32t165 33q-103 10-148 30l-86 45L0 465ZM960 335q-102 14-166 38t-171 46q75-2 108 8-48 17-107 30 88 0 170-17t166-12Z', p.middle)
    + path('M0 339q64-8 131 19t107 23q-72 17-115 42t-58 61q97-32 193-22-78 18-139 51l-47 27H0ZM960 366q-79 26-122 43t-95 42q70-3 122-15-27 21-69 34l-149 70h313Z', p.ink)
    + cypress(66, 374, 1.9, p) + cypress(928, 352, .99, p)
    + path('M0 0h166q-18 12-39 13-2 9-19 12-10 11-27 9-8 8-25 7-18 8-32 2L0 53Z', p.ink)
  let grass = ''
  for (let i = 0; i < 78; i++) {
    const x = round(rng() * 960)
    const bank = x < 290 ? 345 + x * .13 : 569 - (x - 330) * .32
    const h = round(5 + rng() * 17)
    grass += `M${x} ${round(bank + 8)}q1 -${round(h / 2)} ${round(rng() * 11 - 3)} -${h}l-1 ${h}Z`
  }
  // A small timber dock recedes into the slough, leaving open water around the vanishing point.
  let knees = ''
  for (const [x, y, h] of [[15,437,15],[47,415,12],[82,385,7],[219,439,17],[271,455,25],[278,455,12],[298,449,11],[907,381,13],[842,387,10],[832,394,5]]) {
    knees += `M${x - 4} ${y}q3-2 4-${h} 0-2 2-1 1 ${h - 3} 4 ${h + 1}Z`
  }
  result += path(grass, p.ink) + path(knees, p.ink)
    + line('M216 442q5 2 14-1m38 16q8 2 19-1m3-3 17-1M906 384l12-1', p.sunlit, 1.1,.62)
    + path('M638 540 586 402l21-3 240 141Z', p.ink)
    + path('m648 540-60-137 18-2 225 139Z', p.accent)
    + line('m590 408 24-1m-20 9 34-2m-29 13 48-3m-42 16 64-3m-58 22 88-5m-78 28 115-5m-101 34 149-7', p.ink, 2, .85)
    + line('M589 401v-15m15 14v-16m78 90v-21m-45 58v-27', p.ink, 3)
  return result
}

const scenes = [city, keys, shore, marsh]
const illustrations = new Map<number, string>()

export function artwork(index: number): string {
  const seed = Number.isFinite(index) ? Math.abs(Math.trunc(index)) : 0
  const cached = illustrations.get(seed)
  if (cached) return cached
  const scene = seed % scenes.length
  const rng = randomSource(Math.imul(seed + 39, 374761393))
  const p = palettes[seed % palettes.length]
  const flip = Math.floor(seed / scenes.length) % 2 === 1
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
    ${definitions(p, scene)}<g${flip ? ' transform="translate(960) scale(-1 1)"' : ''}>
    ${sky(scene, p, rng)}${scenes[scene](p, rng)}</g>
    <rect width="960" height="540" fill="url(#lens)"/><rect width="960" height="540" fill="url(#grain)" opacity=".095"/>
    </svg>`.replace(/>\s+</g, '><')
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  illustrations.set(seed, url)
  return url
}
