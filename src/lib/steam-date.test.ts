import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseSteamDate } from '../../scripts/steam-utils'

describe('parseSteamDate', () => {
    it('lee los meses de la tienda en español, también los que new Date no entiende', () => {
        assert.equal(parseSteamDate('15 DIC 2026'), '2026-12-15')
        assert.equal(parseSteamDate('3 ENE 2027'), '2027-01-03')
        assert.equal(parseSteamDate('27 AGO 2020'), '2020-08-27')
        assert.equal(parseSteamDate('9 abr. 2025'), '2025-04-09')
    })

    it('no se queda un día por detrás', () => {
        assert.equal(parseSteamDate('16 NOV 2026'), '2026-11-16')
        assert.equal(parseSteamDate('Dec 15, 2026'), '2026-12-15')
        assert.equal(parseSteamDate('15 Dec, 2026'), '2026-12-15')
    })

    it('sin día concreto, null o lo que entienda Date', () => {
        assert.equal(parseSteamDate('Próximamente'), null)
        assert.equal(parseSteamDate('Por confirmarse'), null)
        assert.equal(parseSteamDate(undefined), null)
        assert.equal(parseSteamDate('2027'), '2027-01-01')
    })
})
