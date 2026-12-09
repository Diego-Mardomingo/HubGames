import { permanentRedirect } from 'next/navigation'

/**
 * La página aparte de logros (#25) vive ahora en la ficha: 308 a la lista completa. Como manejador de ruta y no como
 * página, la respuesta es una redirección de verdad también para los buscadores: en una página, el `loading.tsx` de la
 * ficha ya habría empezado a enviar un 200.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ appid: string }> }) {
    const { appid } = await params
    permanentRedirect(`/juego/${encodeURIComponent(appid)}#logros`)
}
