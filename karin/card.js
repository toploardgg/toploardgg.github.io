const song = document.querySelector("#song")
const cover = document.querySelector(".cover")
const performanceView = document.querySelector(".performance")
const ending = document.querySelector(".ending")
const openButton = document.querySelector(".open")
const replay = document.querySelector(".replay")
const sound = document.querySelector(".sound")
const lines = document.querySelector("#lines")
const reader = document.querySelector(".reader")
const notice = document.querySelector("#notice")
const cursor = document.createElement("span")
cursor.className = "cursor"

const phrases = [
  ['If "I love you" was a promise', [0.33, 0.68, 1.05, 1.65, 2.49, 2.84, 3.09], 4.17],
  ["Would you break it, if you're honest?", [4.59, 4.97, 5.28, 6.04, 6.61, 6.96, 7.49], 8.33],
  ["Tell the mirror what you know she's heard before", [8.78, 9.11, 9.49, 10.93, 11.23, 11.55, 12.06, 12.56, 13.15], 14.24],
  ["I don't wanna be you, anymore", [17.39, 18.84, 20.03, 22.13, 22.89, 25.78], 27.69],
  ["Hand, hands getting cold", [30.63, 34.73, 36.07, 36.78], 37.69],
  ["Losing feeling is getting old", [38.38, 39.16, 40.27, 40.64, 41.19], 41.94],
  ["Was I made from a broken mold?", [42.67, 43.08, 43.44, 45.56, 46.01, 46.43, 48.09], 49.52],
  ["Hurt, I can't shake", [51.42, 53.16, 53.51, 54.02], 54.73],
  ["We've made every mistake", [55.56, 56.08, 56.76, 57.56], 58.79],
  ["Only you know the way that I break", [59.63, 60.29, 61.25, 61.94, 62.37, 63.54, 63.94, 64.72], 65.84]
]

const accents = {
  keyword: ["If", "Would", "if", "Tell", "Was", "Hurt,", "Only"],
  light: ["I", "you", "you,", "you're", "she's", "We've", "Hand,"],
  cool: ["mirror", "heard", "cold", "feeling", "broken", "mistake"],
  gold: ['"I', "love", 'you"', "promise", "honest?", "anymore", "break"]
}

const verses = phrases.map(([text, starts, end]) => {
  const line = document.createElement("div")
  line.className = "line"
  line.dataset.index = phrases.findIndex(entry => entry[0] === text)
  const words = text.split(" ").map((word, index) => {
    const space = index < starts.length - 1 ? " " : ""
    const content = word + space
    const span = document.createElement("span")
    const color = Object.keys(accents).find(key => accents[key].includes(word))
    span.className = color ? "word " + color : "word"
    span.style.width = content.length + "ch"
    const node = document.createTextNode("")
    span.append(node)
    line.append(span)
    const start = starts[index]
    const interval = (starts[index + 1] ?? end) - start
    const duration = Math.min(interval * .86, word.length * .19)
    const moments = Array.from(word, (_, i) => start + duration * i / word.length)
    if (space) moments.push(start + duration)
    return { content, span, node, moments }
  })
  return { line, words, text, start: starts[0] }
})

let current = -1
let frame
let context
let gain
let attempting = false

function show(scene) {
  document.body.dataset.scene = scene
  cover.inert = scene !== "ready"
  performanceView.inert = scene !== "playing"
  ending.inert = scene !== "end"
}

function positionLines() {
  const space = lines.parentElement.clientHeight
  const height = lines.offsetHeight
  const top = Math.min((space - height) / 2, space - height - 18)
  lines.style.setProperty("--top", Math.round(top) + "px")
}

function typeAt(time) {
  let active = verses.length - 1
  while (active >= 0 && time < verses[active].start) active--
  if (active !== current) {
    if (active < current) {
      lines.replaceChildren()
      current = -1
    }
    while (current < active) {
      if (current >= 0) {
        const previous = verses[current]
        previous.line.classList.add("past")
        for (const word of previous.words) word.node.data = word.content
      }
      const next = verses[++current]
      next.line.classList.remove("past")
      lines.append(next.line)
      reader.textContent = next.text
    }
    const length = Math.max(0, ...phrases.slice(0, current + 1).map(([text]) => text.length))
    lines.style.setProperty("--width", length + 2 + "ch")
    positionLines()
  }
  if (current < 0) return
  let last
  for (const word of verses[current].words) {
    const count = word.moments.filter(moment => time >= moment).length
    if (word.node.length !== count) word.node.data = word.content.slice(0, count)
    if (current === 0 && word.content === 'you" ') word.span.classList.toggle("done", count === word.content.length)
    if (count > 0) last = word.span
  }
  if (last && cursor.parentNode !== last) last.append(cursor)
}

function setVolume(level) {
  if (gain) gain.gain.setTargetAtTime(level, context.currentTime, .025)
  else if (song.volume !== level) song.volume = level
}

function prepareVolume() {
  const AudioEngine = window.AudioContext || window.webkitAudioContext
  if (context) {
    context.resume().catch(() => {})
    return
  }
  song.volume = .95
  const fixedVolume = song.volume === 1
  song.volume = 1
  if (!fixedVolume || !AudioEngine || location.protocol === "file:") return
  try {
    context = new AudioEngine()
    gain = context.createGain()
    context.createMediaElementSource(song).connect(gain)
    gain.connect(context.destination)
    context.resume().catch(() => {})
  } catch {
    gain = null
  }
}

function tick() {
  const t = song.currentTime
  typeAt(t)
  filmAt(t)
  const remaining = song.duration - t
  if (remaining < 2.1) {
    const fraction = Math.max(0, remaining / 2.1)
    setVolume(.5 - .5 * Math.cos(Math.PI * fraction))
  }
  if (!song.paused) frame = requestAnimationFrame(tick)
}

function finish() {
  cancelAnimationFrame(frame)
  typeAt(song.duration)
  filmAt(song.duration)
  show("dark")
  window.setTimeout(() => show("end"), 1830)
}

async function start(gesture = false) {
  if (attempting) return
  attempting = true
  notice.textContent = ""
  if (gesture) prepareVolume()
  resetNo()
  if (song.error) song.load()
  if (current >= 0) {
    song.currentTime = 0
    setVolume(1)
    lines.replaceChildren()
    current = -1
  }
  try {
    await song.play()
  } catch (error) {
    show("ready")
    if (error.name !== "NotAllowedError") notice.textContent = "The song couldn't load. Tap to try again."
  } finally {
    attempting = false
  }
}

function toggleSound() {
  if (song.paused) {
    if (context) context.resume().catch(() => {})
    song.play().catch(() => {
      sound.setAttribute("aria-label", "Resume")
    })
  } else {
    song.pause()
  }
}

song.addEventListener("playing", () => {
  show("playing")
  sound.setAttribute("aria-label", "Pause")
  cancelAnimationFrame(frame)
  tick()
})

song.addEventListener("pause", () => {
  cancelAnimationFrame(frame)
  sound.setAttribute("aria-label", "Resume")
})

song.addEventListener("ended", finish)
song.addEventListener("error", () => {
  cancelAnimationFrame(frame)
  show("ready")
  notice.textContent = "The song couldn't load. Tap to try again."
})

openButton.addEventListener("click", () => start(true))
replay.addEventListener("click", () => start(true))
sound.addEventListener("click", toggleSound)
document.addEventListener("keydown", event => {
  if (event.code === "Space" && !event.repeat && !performanceView.inert && event.target !== sound) {
    event.preventDefault()
    toggleSound()
  }
})

new ResizeObserver(positionLines).observe(lines)
window.addEventListener("resize", positionLines)

function paintSky() {
  const canvas = document.querySelector("#dust")
  const pen = canvas.getContext("2d")
  const scale = Math.min(2, window.devicePixelRatio || 1)
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  pen.scale(scale, scale)
  let seed = 217
  function random() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  const count = Math.max(86, Math.round(width * height / 5250))
  for (let i = 0; i < count; i++) {
    const x = Math.floor(random() * width)
    const y = Math.floor(random() * height)
    const bright = random() ** 4
    const radius = bright > .55 ? 2 : 1
    pen.fillStyle = i % 6 === 0 ? "#ff7041" : "#ffc371"
    pen.globalAlpha = .12 + bright * .66
    pen.shadowColor = "#ff7826"
    pen.shadowBlur = bright > .3 ? 6 * scale : 0
    pen.fillRect(x, y, radius, radius)
    if (bright > .86 && Math.abs(x / width - .5) > .2) {
      pen.globalAlpha *= .78
      pen.fillRect(x - 2, y, 6, 2)
      pen.fillRect(x, y - 2, 2, 6)
    }
  }
}

new ResizeObserver(paintSky).observe(document.querySelector(".sky"))
const noButton = document.querySelector(".no")
const choices = document.querySelector(".choices")
const promptText = document.querySelector(".prompt").firstChild
const reduced = matchMedia("(prefers-reduced-motion: reduce)")
let dodges = 0
let lastMove = -Infinity
let declined = false

function resetNo() {
  noButton.style.transform = ""
  dodges = 0
  lastMove = -Infinity
}

function dodge(event) {
  if (declined || dodges >= 3 || reduced.matches || performance.now() - lastMove < 480) return
  const slot = choices.getBoundingClientRect()
  const w = noButton.offsetWidth
  const h = noButton.offsetHeight
  const x = slot.right - w
  const y = slot.top
  const maxX = innerWidth - w - 16
  const maxY = innerHeight - h - 16
  const gap = Math.min(105, innerHeight * .13)
  const candidates = [
    [Math.max(16, x - w * 1.35), Math.min(maxY, y + gap)],
    [Math.min(maxX, x + w * .65), Math.max(16, y - gap * 2.5)],
    [Math.min(maxX, x + w * .3), Math.min(maxY, y + gap)],
    [16, 18], [maxX, 18]
  ]
  const target = candidates.find(([left, top]) =>
    Math.hypot(left + w / 2 - event.clientX, top + h / 2 - event.clientY) > w &&
    (top > slot.bottom + 8 || top + h < slot.top - 8))
  if (!target) return
  dodges++
  lastMove = performance.now()
  noButton.style.transform = "translate(" + (target[0] - x) + "px," + (target[1] - y) + "px)"
}

noButton.addEventListener("pointerenter", event => {
  if (event.pointerType === "mouse") dodge(event)
})
noButton.addEventListener("pointerdown", event => {
  if (event.pointerType !== "mouse") dodge(event)
})
noButton.addEventListener("click", event => {
  if (event.detail && performance.now() - lastMove < 480) return
  resetNo()
  declined = !declined
  promptText.data = declined ? "That's okay." : "Do you love me?"
  openButton.hidden = declined
  noButton.textContent = declined ? "Back" : "No"
})
window.addEventListener("resize", resetNo)

const echo = document.querySelector(".echo")
const trail = document.querySelector(".trail")
const focusLine = document.querySelector(".focus")
const flare = document.querySelector(".flare")
const terminal = document.querySelector(".window")
const scenes = [
  { from: 2.89, to: 4.58, line: 0, word: 6, symbol: "== ", zoom: true },
  { from: 12.25, to: 17.22, line: 2, word: 6, symbol: "// " },
  { from: 46.31, to: 51.25, line: 6, word: 5, symbol: "// " }
]
const focusText = document.createTextNode("")
const operator = document.createElement("b")
const caret = cursor.cloneNode()
focusLine.append(operator, focusText, caret)
let shot

function filmAt(t) {
  const scene = reduced.matches ? null : scenes.find(item => item.from <= t && t < item.to)
  if (!scene) {
    if (shot) {
      echo.style.opacity = 0
      terminal.style.opacity = 1
      terminal.style.transform = ""
    }
    shot = null
    return
  }
  const words = verses[scene.line].words.slice(scene.word)
  if (shot !== scene) {
    shot = scene
    operator.textContent = scene.symbol
    focusLine.classList.toggle("cool", !scene.zoom)
    trail.replaceChildren()
    const phrase = words.map(word => word.content).join("")
    focusLine.style.width = (phrase.length + scene.symbol.length + 1) + "ch"
    if (!scene.zoom) {
      for (let i = 0; i < 8; i++) {
        const row = document.createElement("span")
        row.textContent = "// " + phrase
        row.style.filter = "blur(" + (.25 + i * .45) + "px)"
        trail.append(row)
      }
    }
  }
  const elapsed = t - scene.from
  const progress = elapsed / (scene.to - scene.from)
  const edge = Math.min(1, elapsed / .48, (scene.to - t) / .56)
  const mix = edge * edge * (3 - 2 * edge)
  echo.style.opacity = mix
  terminal.style.opacity = 1 - mix
  terminal.style.transform = "scale(" + (1 + mix * .15) + ")"
  const live = words.map(word => word.node.data).join("")
  if (live !== focusText.data) focusText.data = live
  const tilt = scene.zoom ? 4 - progress * 2 : 1 + 2 * progress
  const scale = scene.zoom ? 1.84 + .24 * progress : 1.13 + .10 * progress
  focusLine.style.transform = "translate(-50%," + (scene.zoom ? "-110%" : "20%") + ") rotate(" + tilt + "deg) scale(" + scale + ")"
  for (let i = 0; i < trail.children.length; i++) {
    const row = trail.children[i]
    const depth = i + 1
    const rise = 1.34 * depth + progress * .6
    row.style.transform = "translate(-" + (49 - depth * 1.3) + "%, -" + rise + "em) rotate(" + tilt + "deg) scale(" + (1.17 - depth * .073) + ")"
    row.style.opacity = Math.max(0, Math.min(1, (elapsed - 1.16 - i * .13) * 2.6)) * (.83 - i * .092)
  }
  flare.style.opacity = scene.zoom ? 0 : Math.sin(Math.PI * progress) ** 3 * .92
  flare.style.transform = "translate(" + (progress * 5 - 3) + "em, -" + (1.6 + progress * 2) + "em)"
}

show("ready")
