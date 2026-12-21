# ¡Derrape!

Simulador de conducción y drift en 3D pixelado, con contorno de tinta y efectos de cómic. Funciona en el navegador, sin instalación ni compilación.

![Vista isométrica de un derrape en Bahía Caracola](docs/captura.png)

## Jugar en local

```sh
npm start        # python3 -m http.server 8080
```

Abre <http://localhost:8080>. Hace falta un servidor (los módulos ES no cargan desde `file://`) y un navegador con WebGL 2. Al ser estático, también sirve tal cual en GitHub Pages.

## Contenido

- **4 coches** con masa, par y agarre propios, y 9 pinturas.
- **3 circuitos**: Monte Sakura, Bahía Caracola y Neón City.
- **3 modos**: sesión libre, ataque de drift (90 s, con medallas) y contrarreloj (3 vueltas).
- Combos con multiplicador hasta x8 y premios por cambio de lado, clip en el vértice y pasar al ras de la valla.
- Motor, neumáticos y música sintetizados con WebAudio.

## Controles

| Acción | Teclado | Mando |
| --- | --- | --- |
| Conducir | WASD o flechas | RT, LT y stick izquierdo |
| Freno de mano | Espacio | A |
| Nitro (se carga derrapando) | Mayús o N | X |
| Cambio manual (se activa en Ajustes) | Q / E | LB / RB |
| Cámara (isométrica, persecución, lejana, capó, cenital) | C | Y |
| Volver a pista | R | Select |
| Música / Pausa | M / P o Esc | – / Start |

En pantallas táctiles aparecen botones.

**Para derrapar:** entra con velocidad, gira, da un toque de freno de mano y mantén el gas. Regula el ángulo con la dirección. En Ajustes se elige conducción asistida, intermedia o simulación.

## Código

| Archivo | Qué hace |
| --- | --- |
| `src/physics.js` | Neumáticos, motor, cambio, transferencia de carga y choques (120 Hz, 4 subpasos) |
| `src/track.js`, `src/tracks.js` | Geometría de los trazados y sus datos |
| `src/world.js`, `src/carmodel.js` | Escenarios y coches generados por código |
| `src/render.js` | Baja resolución, contorno, tramado y líneas de velocidad |
| `src/score.js` | Puntuación y combos |
| `src/main.js` | Bucle, modos, cámaras y menús |

`npm test` prueba trazados y física con un piloto automático. Con `?demo` en la URL se le ve conducir.

Usa [three.js](https://threejs.org) (MIT) y la fuente Jersey 10 (OFL), incluidas en `vendor/`.
