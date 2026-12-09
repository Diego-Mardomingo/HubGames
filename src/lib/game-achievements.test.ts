import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { Achievement } from './achievements'
import { DIFFICULTY_TIERS, achievementsIn, easiestMissing, lastUnlock, matchesRarity, orderForShow, rarityColumns, showCounts, type AchievementView } from './game-achievements'

let nextId = 1

function ach(overrides: Partial<Achievement> = {}): Achievement {
    return {
        appid: 10,
        apiname: `A${nextId++}`,
        achieved: false,
        unlocktime: null,
        display_name: 'Logro',
        description: null,
        icon: null,
        icongray: null,
        hidden: false,
        global_percent: 50,
        ...overrides,
    }
}

// Un juego pequeño: dos comunes (uno conseguido), una épica oculta bloqueada, una legendaria conseguida y una sin dato.
const comunOk = ach({ display_name: 'Bravo', achieved: true, unlocktime: '2024-01-02T10:00:00Z', global_percent: 60 })
const comunNo = ach({ display_name: 'Alfa', global_percent: 45 })
const epicaOculta = ach({ display_name: 'Charlie', hidden: true, global_percent: 3 })
const legOk = ach({ display_name: 'Delta', achieved: true, unlocktime: '2024-03-05T10:00:00Z', global_percent: 0.5 })
const sinDato = ach({ display_name: 'Eco', achieved: true, unlocktime: '2023-12-31T10:00:00Z', global_percent: null })
const GAME = [comunOk, comunNo, epicaOculta, legOk, sinDato]

describe('matchesRarity', () => {
    it('sin rareza deja pasar todo, también lo que no tiene dato', () => {
        assert.ok(matchesRarity(sinDato, null))
        assert.ok(matchesRarity(legOk, null))
    })
    it('con rareza, solo los de esa rareza y nunca los que no tienen dato', () => {
        assert.ok(matchesRarity(legOk, 'leg'))
        assert.ok(!matchesRarity(comunOk, 'leg'))
        assert.ok(!matchesRarity(sinDato, 'comun'))
    })
})

describe('showCounts', () => {
    it('sin rareza cuenta cada pestaña sobre todo el juego', () => {
        assert.deepEqual(showCounts(GAME, null), { faltan: 2, conseguidos: 3, todos: 5 })
    })
    it('con rareza, cada pestaña cuenta solo dentro de esa rareza', () => {
        assert.deepEqual(showCounts(GAME, 'comun'), { faltan: 1, conseguidos: 1, todos: 2 })
        assert.deepEqual(showCounts(GAME, 'rara'), { faltan: 0, conseguidos: 0, todos: 0 })
    })
})

describe('achievementsIn', () => {
    const ALL: AchievementView = { show: 'todos', rarity: null, query: '', order: 'nombre' }
    const names = (view: Partial<AchievementView>, list = GAME) => achievementsIn(list, { ...ALL, ...view }).map((a) => a.display_name)
    it('combina pestaña y rareza', () => {
        assert.deepEqual(names({ show: 'conseguidos', rarity: 'comun' }), ['Bravo'])
        assert.deepEqual(names({ show: 'faltan' }), ['Alfa', 'Charlie'])
        assert.deepEqual(names({ show: 'faltan', rarity: 'leg' }), [])
    })
    it('ordena por fáciles, raros (sin dato al final en los dos), recientes o nombre', () => {
        assert.deepEqual(names({ order: 'facil' }), ['Bravo', 'Alfa', 'Charlie', 'Delta', 'Eco'])
        assert.deepEqual(names({ order: 'raro' }), ['Delta', 'Charlie', 'Alfa', 'Bravo', 'Eco'])
        assert.deepEqual(names({ order: 'fecha' }), ['Delta', 'Bravo', 'Eco', 'Alfa', 'Charlie'])
        assert.deepEqual(names({}), ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Eco'])
    })
    it('ordena por nombre en español', () => {
        const list = ['Ñandú', 'Nube', 'Árbol'].map((display_name) => ach({ display_name }))
        assert.deepEqual(names({}, list), ['Árbol', 'Nube', 'Ñandú'])
    })
    it('busca sin tildes ni mayúsculas en nombre y descripción', () => {
        const list = [ach({ display_name: 'Fenómenos', description: 'Mata a 10' }), ach({ display_name: 'Otro' })]
        assert.deepEqual(names({ query: ' FENOMENOS ' }, list), ['Fenómenos'])
        assert.deepEqual(names({ query: 'mata' }, list), ['Fenómenos'])
    })
    it('buscar no destapa los ocultos que te faltan', () => {
        assert.deepEqual(names({ query: 'charlie' }), [])
        assert.deepEqual(names({ query: 'charlie' }, [{ ...epicaOculta, achieved: true }]), ['Charlie'])
    })
    it('no modifica la lista original', () => {
        const copy = [...GAME]
        names({})
        assert.deepEqual(GAME, copy)
    })
})

describe('easiestMissing', () => {
    it('los que te faltan, del más común al más raro', () => {
        assert.deepEqual(easiestMissing(GAME, 3), [comunNo, epicaOculta])
        assert.deepEqual(easiestMissing(GAME, 1), [comunNo])
    })
})

describe('orderForShow', () => {
    it('los conseguidos van por fecha y al salir de ellos se deja', () => {
        assert.equal(orderForShow('conseguidos', 'raro'), 'fecha')
        assert.equal(orderForShow('faltan', 'fecha'), 'facil')
        assert.equal(orderForShow('todos', 'raro'), 'raro')
    })
})

describe('rarityColumns', () => {
    it('solo las rarezas que tiene el juego, de común a legendaria, sin los que no tienen dato', () => {
        const cols = rarityColumns(GAME)
        assert.deepEqual(
            cols.map((c) => [c.tier, c.unlocked, c.total]),
            [
                ['comun', 1, 2],
                ['epica', 0, 1],
                ['leg', 1, 1],
            ],
        )
    })
    it('suma los puntos conseguidos y los posibles de cada rareza', () => {
        const [comun, epica, leg] = rarityColumns(GAME)
        // 60 % → 2 puntos, 45 % → 3, 3 % → 15, 0,5 % → 30 (achievementPoints, máximo 30).
        assert.equal(comun.earned, 2)
        assert.equal(comun.possible, 5)
        assert.equal(epica.earned, 0)
        assert.equal(epica.possible, 15)
        assert.equal(leg.earned, leg.possible)
    })
    it('sin logros, sin columnas', () => {
        assert.deepEqual(rarityColumns([]), [])
    })
})

describe('lastUnlock', () => {
    it('la fecha del último desbloqueado', () => {
        assert.equal(lastUnlock(GAME), '2024-03-05T10:00:00Z')
    })
    it('null si no hay ninguno desbloqueado con fecha', () => {
        assert.equal(lastUnlock([comunNo, ach({ achieved: true, unlocktime: null })]), null)
    })
})

describe('DIFFICULTY_TIERS', () => {
    it('reutiliza la escala de rarezas', () => {
        assert.equal(DIFFICULTY_TIERS.facil, 'comun')
        assert.equal(DIFFICULTY_TIERS.muy_dificil, 'leg')
    })
})
