const canvas = document.getElementById("canvas")
const ctx = canvas.getContext("2d")
const marcador = document.getElementById("marcador")
const gameOverScreen = document.getElementById("gameOver")
const finalScore = document.getElementById("finalScore")

// Ajustar el tamaño del canvas para mantener la proporción
function ajustarCanvas() {
    const container = canvas.parentElement
    const containerWidth = container.clientWidth
    const scale = containerWidth / 400
    canvas.style.width = `${containerWidth}px`
    canvas.style.height = `${containerWidth}px`
}

// Ajustar el canvas cuando cambia el tamaño de la ventana
window.addEventListener('resize', ajustarCanvas)
ajustarCanvas()

const TAM = 20;
let snake, comida, direccion, puntuacion, intervalo, velocidad
let record = localStorage.getItem("record") || 0
let juegoPausado = false
let juegoIniciado = false
let ultimaActualizacion = 0
let powerUp = null
let powerUpActivo = false
let powerUpTiempo = 0
let particulas = []
let ultimaDireccion = null

// El récord guardado se ve desde que se abre la página
puntuacion = 0
actualizarMarcador()

// Sonidos: notas en hercios que toca el propio navegador, sin ficheros de audio
const NOTAS = {
    comida: [660, 880],
    powerUp: [523, 659, 784, 1047],
    gameOver: [392, 330, 262]
}
const DURACION_NOTA = 0.09
let audio = null

function sonar(notas) {
    if (!audio) return
    notas.forEach((frecuencia, i) => {
        const inicio = audio.currentTime + i * DURACION_NOTA
        const oscilador = audio.createOscillator()
        const volumen = audio.createGain()
        oscilador.type = "square"
        oscilador.frequency.value = frecuencia
        volumen.gain.setValueAtTime(0.08, inicio)
        volumen.gain.exponentialRampToValueAtTime(0.001, inicio + DURACION_NOTA)
        oscilador.connect(volumen).connect(audio.destination)
        oscilador.start(inicio)
        oscilador.stop(inicio + DURACION_NOTA)
    })
}

function iniciarJuego(){
    // El navegador solo deja sonar si el audio se abre con una pulsación
    if (!audio && typeof AudioContext !== "undefined") audio = new AudioContext()
    audio?.resume()
    snake = [{x: 200, y: 200}]
    direccion = "right"
    ultimaDireccion = "right"
    puntuacion = 0
    velocidad = 150
    comida = generarComida()
    juegoPausado = false
    const yaEnMarcha = juegoIniciado
    juegoIniciado = true
    powerUp = null
    powerUpActivo = false
    particulas = []
    gameOverScreen.style.display = "none"
    clearInterval(intervalo)
    // Reiniciar a media partida no arranca un segundo bucle
    if (!yaEnMarcha) requestAnimationFrame(actualizarJuego)
    actualizarMarcador()
    
    // Remover el event listener anterior si existe
    document.removeEventListener("keydown", cambiarDireccion)
    // Añadir el nuevo event listener
    document.addEventListener("keydown", cambiarDireccion)
}

function actualizarJuego(tiempoActual) {
    if (!juegoIniciado) return

    if (!ultimaActualizacion) ultimaActualizacion = tiempoActual
    const deltaTiempo = tiempoActual - ultimaActualizacion

    if (!juegoPausado && deltaTiempo > velocidad) {
        ultimaActualizacion = tiempoActual
        jugar()
    }

    actualizarParticulas()
    dibujar()
    requestAnimationFrame(actualizarJuego)
}

function pausarJuego() {
    if (!juegoIniciado) return
    juegoPausado = !juegoPausado
}

function dibujarPausa() {
    ctx.fillStyle = "rgba(0, 0, 0, 0.7)"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = "#4CAF50"
    ctx.font = "30px 'Press Start 2P'"
    ctx.textAlign = "center"
    ctx.fillText("PAUSA", canvas.width/2, canvas.height/2)
}

function jugar(){
    if (juegoPausado) return

    const cabeza = { ...snake[0]}
    if (direccion === "up") cabeza.y -= TAM
    if (direccion === "down") cabeza.y += TAM
    if (direccion === "left") cabeza.x -= TAM
    if (direccion === "right") cabeza.x += TAM

    ultimaDireccion = direccion

    if (
        cabeza.x < 0 || cabeza.x >= canvas.width ||
        cabeza.y < 0 || cabeza.y >= canvas.height ||
        colisionarConCuerpo(cabeza)
    ) {
        gameOver()
        return
    }

    snake.unshift(cabeza) 
    
    if (cabeza.x === comida.x && cabeza.y === comida.y) {
        sonar(NOTAS.comida)
        puntuacion++
        actualizarVelocidad()
        comida = generarComida()
        crearParticulas(cabeza.x, cabeza.y)
        
        if (Math.random() < 0.2 && !powerUp) {
            powerUp = generarPowerUp()
        }
    } else if (powerUp && cabeza.x === powerUp.x && cabeza.y === powerUp.y) {
        sonar(NOTAS.powerUp)
        activarPowerUp()
        powerUp = null
    } else {
        snake.pop()
    }

    if (powerUpActivo) {
        powerUpTiempo--
        if (powerUpTiempo <= 0) {
            powerUpActivo = false
        }
    }

    actualizarMarcador()
}

function gameOver() {
    juegoIniciado = false
    sonar(NOTAS.gameOver)
    if (puntuacion > record) {
        localStorage.setItem("record", puntuacion)
        actualizarMarcador()
        finalScore.textContent = `¡Nuevo récord! Puntuación: ${puntuacion}`
    } else {
        finalScore.textContent = `Puntuación: ${puntuacion}`
    }
    gameOverScreen.style.display = "block"
}

function dibujar(){
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // Dibujar grid con efecto de profundidad
    ctx.strokeStyle = "rgba(76, 175, 80, 0.1)"
    for(let i = 0; i < canvas.width; i += TAM) {
        ctx.beginPath()
        ctx.moveTo(i, 0)
        ctx.lineTo(i, canvas.height)
        ctx.stroke()
    }
    for(let i = 0; i < canvas.height; i += TAM) {
        ctx.beginPath()
        ctx.moveTo(0, i)
        ctx.lineTo(canvas.width, i)
        ctx.stroke()
    }

    // Dibujar serpiente con gradiente y efectos
    snake.forEach((segmento, index) => {
        const gradiente = ctx.createLinearGradient(
            segmento.x, segmento.y,
            segmento.x + TAM, segmento.y + TAM
        )
        
        if (index === 0) {
            // Cabeza
            gradiente.addColorStop(0, "#2E7D32")
            gradiente.addColorStop(1, "#1B5E20")
        } else {
            // Cuerpo
            gradiente.addColorStop(0, "#4CAF50")
            gradiente.addColorStop(1, "#388E3C")
        }

        ctx.fillStyle = gradiente
        ctx.shadowColor = "rgba(76, 175, 80, 0.5)"
        ctx.shadowBlur = 10
        ctx.fillRect(segmento.x, segmento.y, TAM, TAM)
        ctx.shadowBlur = 0
        ctx.strokeStyle = "#1B5E20"
        ctx.strokeRect(segmento.x, segmento.y, TAM, TAM)
    })

    // Dibujar comida con efecto de brillo
    ctx.shadowColor = "rgba(211, 47, 47, 0.5)"
    ctx.shadowBlur = 15
    ctx.fillStyle = "#D32F2F"
    ctx.beginPath()
    ctx.arc(comida.x + TAM/2, comida.y + TAM/2, TAM/2, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0

    // Dibujar power-up si existe
    if (powerUp) {
        ctx.shadowColor = "rgba(255, 215, 0, 0.5)"
        ctx.shadowBlur = 15
        ctx.fillStyle = "gold"
        ctx.beginPath()
        ctx.arc(powerUp.x + TAM/2, powerUp.y + TAM/2, TAM/2, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
    }

    // Dibujar partículas
    particulas.forEach(particula => {
        ctx.fillStyle = particula.color
        ctx.beginPath()
        ctx.arc(particula.x, particula.y, particula.radio, 0, Math.PI * 2)
        ctx.fill()
    })

    // Dibujar efecto de power-up activo
    if (powerUpActivo) {
        ctx.strokeStyle = "rgba(255, 215, 0, 0.3)"
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(canvas.width/2, canvas.height/2, 100, 0, Math.PI * 2)
        ctx.stroke()
        ctx.lineWidth = 1
    }

    // Va lo último: cada fotograma borra el tablero entero
    if (juegoPausado) dibujarPausa()
}

function generarComida(){
    let pos
    do {
        pos = {
            x: Math.floor(Math.random() * (canvas.width / TAM)) * TAM,
            y: Math.floor(Math.random() * (canvas.height / TAM)) * TAM
        }
    } while(
        snake.some(segmento => segmento.x === pos.x && segmento.y === pos.y) ||
        (powerUp && powerUp.x === pos.x && powerUp.y === pos.y)
    )
    return pos
}

function generarPowerUp() {
    let pos
    do {
        pos = {
            x: Math.floor(Math.random() * (canvas.width / TAM)) * TAM,
            y: Math.floor(Math.random() * (canvas.height / TAM)) * TAM
        }
    } while(
        snake.some(segmento => segmento.x === pos.x && segmento.y === pos.y) ||
        (comida.x === pos.x && comida.y === pos.y)
    )
    return pos
}

function activarPowerUp() {
    powerUpActivo = true
    powerUpTiempo = 50
    velocidad = Math.max(30, velocidad - 20)
}

function crearParticulas(x, y) {
    for (let i = 0; i < 10; i++) {
        particulas.push({
            x: x + TAM/2,
            y: y + TAM/2,
            radio: Math.random() * 3 + 1,
            color: `rgba(211, 47, 47, ${Math.random()})`,
            velocidadX: (Math.random() - 0.5) * 8,
            velocidadY: (Math.random() - 0.5) * 8,
            vida: 30
        })
    }
}

function actualizarParticulas() {
    particulas = particulas.filter(particula => {
        particula.x += particula.velocidadX
        particula.y += particula.velocidadY
        particula.vida--
        particula.radio *= 0.95
        return particula.vida > 0 && particula.radio > 0.1
    })
}

function cambiarDireccion(event){
    if (!juegoIniciado || juegoPausado) return

    // Prevenir el comportamiento por defecto de las flechas (scroll)
    if(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault()
    }

    const teclas = {
        "ArrowUp": "up",
        "ArrowDown": "down",
        "ArrowLeft": "left",
        "ArrowRight": "right",
        "w": "up",
        "s": "down",
        "a": "left",
        "d": "right"
    }
    
    // Con Bloq Mayús, WASD llega en mayúsculas
    const nueva = teclas[event.key] || teclas[event.key.toLowerCase()]
    if (!nueva) return

    // Prevenir movimiento en dirección opuesta
    if (
        (ultimaDireccion === "up" && nueva === "down") ||
        (ultimaDireccion === "down" && nueva === "up") ||
        (ultimaDireccion === "left" && nueva === "right") ||
        (ultimaDireccion === "right" && nueva === "left")
    ) return

    direccion = nueva
}

function colisionarConCuerpo(cabeza){
    return snake.slice(1).some(segmento => segmento.x === cabeza.x && segmento.y === cabeza.y)
}

function actualizarMarcador() {
    record = localStorage.getItem("record") || 0
    marcador.textContent = `Puntuacion: ${puntuacion} | Record: ${record}`
}

function actualizarVelocidad() {
    // Con piezas doradas se puede ir ya por debajo de 50: no se frena
    if (puntuacion % 5 === 0 && velocidad > 50) {
        velocidad -= 10
    }
}

// Controles móviles
function moverArriba() {
    if (ultimaDireccion !== "down") direccion = "up"
}

function moverAbajo() {
    if (ultimaDireccion !== "up") direccion = "down"
}

function moverIzquierda() {
    if (ultimaDireccion !== "right") direccion = "left"
}

function moverDerecha() {
    if (ultimaDireccion !== "left") direccion = "right"
}