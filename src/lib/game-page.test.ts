import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { durationLegs, exactHours, genreSentence, madridToday, playedDay, releaseInfo, storeDate, timeAgo } from './game-page'
import type { GameDuration } from './library'

const TODAY = '2026-12-09'

describe('timeAgo', () => {
    it('años y meses cumplidos', () => {
        assert.equal(timeAgo('2023-03-09', TODAY), 'hace 3 años')
        assert.equal(timeAgo('2025-12-09', TODAY), 'hace 1 año')
        assert.equal(timeAgo('2025-12-10', TODAY), 'hace 11 meses')
        assert.equal(timeAgo('2026-11-09', TODAY), 'hace 1 mes')
    })
    it('días, ayer y hoy', () => {
        assert.equal(timeAgo('2026-11-27', TODAY), 'hace 12 días')
        assert.equal(timeAgo('2026-12-08', TODAY), 'ayer')
        assert.equal(timeAgo(TODAY, TODAY), 'hoy')
    })
    it('null si aún no ha llegado', () => {
        assert.equal(timeAgo('2027-01-01', TODAY), null)
    })
})

describe('releaseInfo', () => {
    it('fecha corta y cuánto hace', () => {
        assert.deepEqual(releaseInfo({ release_date: '2023-03-09', release_date_text: '9 MAR 2023', coming_soon: false }, TODAY), {
            date: '9 mar 2023',
            ago: 'hace 3 años',
            soon: false,
        })
    })
    it('manda el día que escribe la tienda', () => {
        assert.equal(releaseInfo({ release_date: '2023-03-08', release_date_text: '9 MAR 2023', coming_soon: false }, TODAY)?.date, '9 mar 2023')
        assert.deepEqual(releaseInfo({ release_date: null, release_date_text: '27 AGO 2020', coming_soon: false }, TODAY), {
            date: '27 ago 2020',
            ago: 'hace 6 años',
            soon: false,
        })
        assert.equal(storeDate('1 SEPT 2019'), '2019-09-01')
        assert.equal(storeDate('Otoño de 2020'), null)
        assert.equal(storeDate(null), null)
    })
    it('por salir, el texto de la tienda', () => {
        assert.deepEqual(releaseInfo({ release_date: '2027-12-31', release_date_text: '2027', coming_soon: true }, TODAY), { date: '2027', ago: null, soon: true })
    })
    it('sin fecha exacta usa el texto y sin nada, null', () => {
        assert.equal(releaseInfo({ release_date: null, release_date_text: 'Otoño de 2020', coming_soon: null }, TODAY)?.date, 'Otoño de 2020')
        assert.equal(releaseInfo({ release_date: null, release_date_text: null, coming_soon: null }, TODAY), null)
    })
})

describe('genreSentence', () => {
    it('una frase en minúsculas salvo la primera', () => {
        assert.equal(genreSentence(['Acción', 'Indie', 'Rol', 'Estrategia']), 'Acción, indie, rol y estrategia')
        assert.equal(genreSentence(['Acción']), 'Acción')
        assert.equal(genreSentence([]), '')
    })
    it('«e» delante de i y las siglas como están', () => {
        assert.equal(genreSentence(['Acción', 'Indie']), 'Acción e indie')
        assert.equal(genreSentence(['Rol', 'MMO']), 'Rol y MMO')
    })
})

describe('exactHours', () => {
    it('horas y minutos exactos', () => {
        assert.equal(exactHours(3140), '52 h 20 min')
        assert.equal(exactHours(180), '3 h')
        assert.equal(exactHours(40), '40 min')
    })
})

describe('playedDay y madridToday', () => {
    it('hoy, ayer, este año y otro año', () => {
        assert.equal(playedDay(TODAY, TODAY), 'Hoy')
        assert.equal(playedDay('2026-12-08', TODAY), 'Ayer')
        assert.equal(playedDay('2026-12-04', TODAY), '4 dic')
        assert.equal(playedDay('2025-12-04', TODAY), '4 dic 2025')
    })
    it('el día es el de Madrid', () => {
        assert.equal(madridToday(new Date('2026-12-08T23:30:00Z')), '2026-12-09')
    })
})

describe('durationLegs', () => {
    const hltb: GameDuration = { main: 2439, mainExtra: 3961, completionist: 5579, source: 'hltb' }
    const none: GameDuration = { main: null, mainExtra: null, completionist: null, source: null }

    it('cada tramo con lo suyo: historia superada, extras a medias y 100 % por logros', () => {
        const [a, b, c] = durationLegs(hltb, { minutes: 3140, unlocked: 44, total: 94 })
        assert.deepEqual([a.fraction, a.done, a.note], [1, true, 'Superado'])
        assert.equal(b.fraction, (3140 - 2439) / (3961 - 2439))
        assert.deepEqual([b.done, b.note], [false, 'Faltan 14 h'])
        assert.equal(c.fraction, 44 / 94)
        assert.equal(c.note, '44 de 94 logros')
    })
    it('sin acabar la historia, los extras dicen cuánto añaden', () => {
        const [a, b] = durationLegs(hltb, { minutes: 1200, unlocked: 0, total: 10 })
        assert.equal(a.note, 'Faltan 21 h')
        assert.deepEqual([b.fraction, b.note], [0, '25 h más'])
    })
    it('sin logros, el 100 % se mide por horas', () => {
        const c = durationLegs(hltb, { minutes: 6000, unlocked: 0, total: 0 })[2]
        assert.deepEqual([c.fraction, c.done], [1, true])
    })
    it('sin duraciones siguen los tres tramos, para poder elegir objetivo', () => {
        const legs = durationLegs(none, { minutes: 90, unlocked: 2, total: 8 })
        assert.deepEqual(legs.map((l) => l.note), ['Sin duración', 'Sin duración', '2 de 8 logros'])
    })
    it('duraciones raras (extras más cortos que la historia) no rompen la barra', () => {
        const b = durationLegs({ main: 600, mainExtra: 500, completionist: null, source: 'hltb' }, { minutes: 250, unlocked: 0, total: 0 })[1]
        assert.equal(b.fraction, 0.5)
    })
    it('sin el juego, solo los que hay, a escala', () => {
        const legs = durationLegs({ main: 500, mainExtra: null, completionist: 1000, source: 'hltb' }, null, 44)
        assert.deepEqual(legs.map((l) => [l.goal, l.length, l.note]), [
            ['historia', 0.5, 'Solo lo principal'],
            ['completo', 1, 'Los 44 logros'],
        ])
        assert.deepEqual(durationLegs(none, null), [])
    })
})
