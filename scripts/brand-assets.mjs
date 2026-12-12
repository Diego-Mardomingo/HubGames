/**
 * Genera los iconos de la marca («la balda», src/components/brand/Logo.tsx) sobre cobalto, con los lomos al 50 %
 * y el juego elegido en blanco entero: favicon (svg, ico, png), iconos de la app instalada (any y maskable),
 * apple-touch-icon, badge de notificaciones (silueta blanca sobre transparente) y los logos sueltos de public/img.
 * La imagen para compartir (public/img/og-hubgames.png) sale de scripts/brand-og.html, que se captura a 1200 × 630.
 *
 *   node scripts/brand-assets.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const COBALT = '#174ee6'

// Mismo dibujo que Logo.tsx, en un lienzo de 32 × 32
const SPINES = [
    [3, 10, 16.5],
    [10, 5, 21.5],
    [24, 12, 14.5],
]
const PICK = [17, 2, 19.5]

/** El símbolo en su lienzo de 32: lomos y balda en `ink` con opacidad `dim`, el elegido en `pick`. */
function markBody({ ink = '#fff', dim = 0.5, pick = '#fff' } = {}) {
    const spines = SPINES.map(([x, y, h]) => `<rect x="${x}" y="${y}" width="5" height="${h}" rx="1.6"/>`).join('')
    return (
        `<g fill="${ink}"><g opacity="${dim}">${spines}</g><rect x="2" y="27.5" width="28" height="2.6" rx="1.3"/></g>` +
        `<rect x="${PICK[0]}" y="${PICK[1]}" width="5" height="${PICK[2]}" rx="1.6" fill="${pick}"/>`
    )
}

/**
 * Icono cuadrado de `size` px: fondo cobalto (redondeado con `radius`, 0 = a sangre) y el símbolo ocupando `scale` del lado,
 * centrado ópticamente (el dibujo va de 2 a 30 en el lienzo de 32).
 */
function tileSvg(size, { radius = 0, scale = 0.58 } = {}) {
    const box = size * scale
    const off = (size - box) / 2
    const k = box / 32
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
        `<rect width="${size}" height="${size}" rx="${radius}" fill="${COBALT}"/>` +
        `<g transform="translate(${off} ${off}) scale(${k})">${markBody()}</g></svg>`
    )
}

/** Silueta de un solo color para el badge de las notificaciones (Android solo usa el canal alfa). */
function badgeSvg(size) {
    const box = size * 0.8
    const off = (size - box) / 2
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
        `<g transform="translate(${off} ${off}) scale(${box / 32})">${markBody({ dim: 1 })}</g></svg>`
    )
}

const png = (svg, size) => sharp(Buffer.from(svg), { density: 72 * 4 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer()

/** ICO con varias PNG dentro (Windows y todos los navegadores las aceptan desde Vista). */
function ico(pngs) {
    const header = Buffer.alloc(6)
    header.writeUInt16LE(0, 0)
    header.writeUInt16LE(1, 2)
    header.writeUInt16LE(pngs.length, 4)
    let offset = 6 + 16 * pngs.length
    const entries = pngs.map(({ size, data }) => {
        const e = Buffer.alloc(16)
        e.writeUInt8(size >= 256 ? 0 : size, 0)
        e.writeUInt8(size >= 256 ? 0 : size, 1)
        e.writeUInt16LE(1, 4)
        e.writeUInt16LE(32, 6)
        e.writeUInt32LE(data.length, 8)
        e.writeUInt32LE(offset, 12)
        offset += data.length
        return e
    })
    return Buffer.concat([header, ...entries, ...pngs.map(p => p.data)])
}

function write(rel, data) {
    const file = join(ROOT, rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, data)
    console.log('✓', rel)
}

// Favicon: esquinas redondeadas (en la pestaña no hay máscara que las ponga)
const rounded = size => tileSvg(size, { radius: size * 0.225 })
const faviconSvg = tileSvg(64, { radius: 14.4 })
write('public/icons/favicon.svg', faviconSvg + '\n')
write('public/favicon.svg', faviconSvg + '\n')
const icoFile = ico(await Promise.all([16, 32, 48].map(async size => ({ size, data: await png(rounded(size), size) }))))
write('public/icons/favicon.ico', icoFile)
write('public/favicon.ico', icoFile)
write('public/icons/favicon-96x96.png', await png(rounded(96), 96))

// App instalada. «any»: redondeado, para escritorio. «maskable»: a sangre y con el símbolo dentro de la zona segura
// (círculo del 80 %), para Android. iOS redondea el apple-touch-icon por su cuenta.
write('public/icons/icon-192x192.png', await png(rounded(192), 192))
write('public/icons/icon-512x512.png', await png(rounded(512), 512))
write('public/icons/web-app-manifest-192x192.png', await png(tileSvg(192, { scale: 0.5 }), 192))
write('public/icons/web-app-manifest-512x512.png', await png(tileSvg(512, { scale: 0.5 }), 512))
write('public/icons/apple-touch-icon.png', await png(tileSvg(180), 180))
write('public/icons/badge-96x96.png', await png(badgeSvg(96), 96))

// Logos sueltos (enlaces antiguos y correos): cuadrados a sangre de 500 px
const logo500 = await png(tileSvg(500), 500)
write('public/img/HGLogo.png', logo500)
write('public/img/HGLogo.webp', await sharp(logo500).webp({ quality: 92 }).toBuffer())
write('public/img/HubGamesLogo.webp', await sharp(logo500).webp({ quality: 92 }).toBuffer())
