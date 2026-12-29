// Ejecutar con: node --test
const { test } = require("node:test")
const assert = require("node:assert")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")

// Carga app.js con un navegador de mentira y apunta los textos del tablero y los fotogramas pedidos
function cargarJuego(recordGuardado = null, conAudio = true) {
    const textos = []
    const fotogramas = []
    const elementos = {}
    const pintura = {}
    const guardado = { record: recordGuardado }
    const ctx = new Proxy(pintura, {
        get: (_, nombre) => {
            if (nombre === "fillText") return texto => textos.push(texto)
            if (nombre === "clearRect") return () => { textos.length = 0 }
            return () => ({ addColorStop() {} })
        },
        set: (p, nombre, valor) => { p[nombre] = valor; return true }
    })
    class AudioContext {
        currentTime = 0
        resume() {}
        createGain() {
            return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: x => x }
        }
        createOscillator() {
            return { frequency: {}, connect: x => x, start() {}, stop() {} }
        }
    }
    const juego = vm.createContext({
        ...(conAudio && { AudioContext }),
        Audio: class { play() {} },
        document: {
            getElementById: id => elementos[id] ??= {
                style: {}, parentElement: { clientWidth: 400 }, width: 400, height: 400, getContext: () => ctx
            },
            addEventListener() {},
            removeEventListener() {}
        },
        window: { addEventListener() {} },
        localStorage: { getItem: k => guardado[k], setItem: (k, v) => { guardado[k] = String(v) } },
        requestAnimationFrame: f => fotogramas.push(f),
        clearInterval() {}
    })
    vm.runInContext(fs.readFileSync(path.join(__dirname, "app.js"), "utf8"), juego)
    return {
        textos,
        fotogramas,
        pintura,
        marcador: () => elementos.marcador.textContent,
        ejecutar: codigo => vm.runInContext(codigo, juego)
    }
}

function empezar(preparar, record) {
    const juego = cargarJuego(record)
    juego.ejecutar("iniciarJuego()")
    juego.ejecutar("comida = { x: 0, y: 0 };" + preparar)
    return juego
}

test("«PAUSA» se ve mientras dura la pausa", () => {
    const { textos, fotogramas, ejecutar } = empezar("pausarJuego()")
    for (let i = 1; i <= 3; i++) fotogramas.shift()(i * 16)
    assert.deepStrictEqual(textos, ["PAUSA"])
    ejecutar("pausarJuego()")
    fotogramas.shift()(64)
    assert.deepStrictEqual(textos, [])
})

test("en pausa la serpiente no avanza", () => {
    const { fotogramas, ejecutar } = empezar("pausarJuego()")
    for (let i = 1; i <= 5; i++) fotogramas.shift()(i * 1000)
    ejecutar("jugar()")
    assert.strictEqual(ejecutar("JSON.stringify(snake)"), '[{"x":200,"y":200}]')
})

test("reiniciar a media partida no arranca otro bucle", () => {
    assert.strictEqual(empezar("iniciarJuego(); iniciarJuego()").fotogramas.length, 1)
})

test("se puede volver a jugar después de chocar", () => {
    const { fotogramas, ejecutar } = empezar("snake = [{ x: 380, y: 200 }]; jugar()")
    fotogramas.shift()(16)
    assert.strictEqual(fotogramas.length, 0)
    ejecutar("iniciarJuego()")
    assert.strictEqual(fotogramas.length, 1)
})

test("el récord guardado se ve al abrir la página", () => {
    assert.match(cargarJuego("12").marcador(), /Record: 12$/)
})

test("el marcador enseña el récord nuevo al acabar", () => {
    assert.match(empezar("puntuacion = 9; gameOver()", "2").marcador(), /Record: 9$/)
})

test("sumar puntos nunca frena la serpiente", () => {
    for (const [antes, despues] of [[150, 140], [60, 50], [50, 50], [30, 30]]) {
        const { ejecutar } = empezar(`velocidad = ${antes}; puntuacion = 5; actualizarVelocidad()`)
        assert.strictEqual(ejecutar("velocidad"), despues)
    }
})

test("WASD funciona con Bloq Mayús", () => {
    const { ejecutar } = empezar("cambiarDireccion({ key: 'W' })")
    assert.strictEqual(ejecutar("direccion"), "up")
})

test("sin sonido en el navegador se juega igual", () => {
    const { ejecutar } = cargarJuego(null, false)
    ejecutar("iniciarJuego(); comida = { x: 220, y: 200 }; jugar()")
    assert.strictEqual(ejecutar("puntuacion"), 1)
})

test("la comida no cae sobre la pieza dorada", () => {
    // El azar propone primero la casilla de la pieza dorada y después otra
    const { ejecutar } = empezar(`
        powerUp = { x: 0, y: 0 }
        const azar = [0, 0, 0.5, 0.25]
        Math.random = () => azar.shift()
    `)
    assert.strictEqual(ejecutar("JSON.stringify(generarComida())"), '{"x":200,"y":100}')
})

test("la rejilla recupera su grosor después de la pieza dorada", () => {
    const { pintura, ejecutar } = empezar("powerUpActivo = true; dibujar()")
    assert.strictEqual(pintura.lineWidth, 1)
    ejecutar("powerUpActivo = false; dibujar()")
    assert.strictEqual(pintura.lineWidth, 1)
})
