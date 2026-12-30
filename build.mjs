import { kit, brand } from './kit.mjs'
import { readdirSync, readFileSync as read, writeFileSync as write } from 'node:fs'
import { build } from 'esbuild'
let icons = {}
for (let i of 'bike bluetooth bluetooth-connected settings arrows-maximize history clock bolt mountain chart-bar player-play player-pause player-track-next square chevron-right check x plus minus device-heart-monitor gauge target flame route calendar download trash refresh camera flag volume volume-off activity list-details adjustments-horizontal stopwatch star map chart-line arrow-left wifi-off chart-histogram layout-grid circle-check info-circle trophy brand-speedtest heart stairs droplet shirt bottle cookie sunglasses bell rocket crown meteor sun snowflake clover rainbow wind feather skull cherry fish plant cat paw atom yin-yang ghost butterfly sparkles moon-stars diamond balloon'
  .toLowerCase()
  .split(' ')) {
  icons[i] = read('node_modules/@tabler/icons/icons/outline/' + i + '.svg', 'utf-8')
}
let js = (
  await build({
    entryPoints: ['main.js'],
    bundle: true,
    write: false,
    minify: true,
    target: 'safari17',
    define: {
      AUDIO_BANK: JSON.stringify(
        Object.fromEntries(
          readdirSync('sounds')
            .filter((f) => f.endsWith('.mp3'))
            .map((f) => [f.slice(0, -4), read('sounds/' + f).toString('base64')]),
        ),
      ),
      DAY_HDR: JSON.stringify(read('hdr/kloofendal_48d_partly_cloudy_puresky.hdr').toString('base64')),
      DUSK_HDR: JSON.stringify(read('hdr/kloppenheim_06_puresky.hdr').toString('base64')),
      ATHLETE: JSON.stringify(read('athlete.bin').toString('base64')),
      KIT: JSON.stringify(kit),
      BRAND: JSON.stringify(brand),
      ICONS: JSON.stringify(icons),
    },
  })
).outputFiles[0].text
let font = (family, weight, style = 'normal') =>
  '@font-face{font-family:' +
  family +
  ';font-weight:' +
  weight +
  ';font-style:' +
  style +
  ';src:url(data:font/woff2;base64,' +
  read(
    'node_modules/@fontsource/' + family + '/files/' + family + '-latin-' + weight + '-' + style + '.woff2',
  ).toString('base64') +
  ')}'
write(
  'index.html',
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data: blob:; font-src data:"><title>100K PACE · 室内骑行</title><style>' +
    font('barlow-condensed', 700) +
    font('barlow', 900, 'italic') +
    (read('style.css', 'utf8') + read('hud.css', 'utf8') + read('next.css', 'utf8')).replace(
      'peloton.svg',
      'data:image/svg+xml;base64,' + read('peloton.svg').toString('base64'),
    ) +
    '</style><body><main></main><aside hidden></aside><div id="toast"></div><script>' +
    js.replaceAll('</script', '<\\/script') +
    '</script></body></html>',
)
write(
  'Licenses.txt',
  read('MODEL-LICENSE.txt', 'utf8') +
    '\n\n' +
    ['three', '@tabler/icons', '@fontsource/barlow', '@fontsource/barlow-condensed']
      .map((d) => d + '\n' + read('node_modules/' + d + '/LICENSE', 'utf8'))
      .join('\n\n'),
)
