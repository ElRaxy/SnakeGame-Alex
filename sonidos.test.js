// Ejecutar con: node --test
const { test } = require("node:test")
const assert = require("node:assert")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")

// Carga app.js con un navegador de mentira y apunta las notas que suenan
function cargarJuego() {
    const notas = []
    const elemento = () => ({
        style: {},
        parentElement: { clientWidth: 400 },
        width: 400,
        height: 400,
        getContext: () => ({})
    })
    class AudioContext {
        currentTime = 0
        resume() {}
        createGain() {
            return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: x => x }
        }
        createOscillator() {
            const oscilador = {
                frequency: {},
                connect: x => x,
                start: () => notas.push(oscilador.frequency.value),
                stop() {}
            }
            return oscilador
        }
    }
    const juego = vm.createContext({
        AudioContext,
        Audio: class { play() {} },
        document: { getElementById: elemento, addEventListener() {}, removeEventListener() {} },
        window: { addEventListener() {} },
        localStorage: { getItem: () => null, setItem() {} },
        requestAnimationFrame() {},
        clearInterval() {}
    })
    vm.runInContext(fs.readFileSync(path.join(__dirname, "app.js"), "utf8"), juego)
    vm.runInContext("iniciarJuego()", juego)
    return { notas, ejecutar: codigo => vm.runInContext(codigo, juego) }
}

test("comer suena", () => {
    const { notas, ejecutar } = cargarJuego()
    ejecutar("comida = { x: 220, y: 200 }; jugar()")
    assert.deepStrictEqual(notas, [660, 880])
})

test("la pieza dorada suena", () => {
    const { notas, ejecutar } = cargarJuego()
    ejecutar("comida = { x: 0, y: 0 }; powerUp = { x: 220, y: 200 }; jugar()")
    assert.deepStrictEqual(notas, [523, 659, 784, 1047])
})

test("chocar suena", () => {
    const { notas, ejecutar } = cargarJuego()
    ejecutar("comida = { x: 0, y: 0 }; snake = [{ x: 380, y: 200 }]; jugar()")
    assert.deepStrictEqual(notas, [392, 330, 262])
})

test("moverse sin más no suena", () => {
    const { notas, ejecutar } = cargarJuego()
    ejecutar("comida = { x: 0, y: 0 }; jugar()")
    assert.deepStrictEqual(notas, [])
})
