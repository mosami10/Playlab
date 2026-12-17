# PRISM

Open **More experiments → PRISM** in [Kinetic Room](../README.md) and enable the camera. Use a well-lit space and keep your hands inside the frame.

| Mode | What to try |
| --- | --- |
| Debug Scan | Check hand and pose landmarks before trying a gesture. |
| Air Draw | Pinch to leave strokes in the air. |
| Hand Connect | Bring both hands into view to connect landmarks. |
| Particle Text | Set a custom word, then move your hands across it. |
| Night Vision | Explore a processed view of the live feed. |
| Neon Ripple | Move your fingertips to create waves. |
| Clone Trail | Move sideways to leave a sequence of silhouettes. |
| Gravity Sandbox | Cycle between repel, attract, vortex and wormhole with Clear. |

The studio and PRISM share [one tracker implementation](js/core/tracker.js). It loads MediaPipe Holistic 0.5.1675471629 on demand and releases the stream on stop or when the page is hidden. If the model cannot load, check the network and camera permission or use the pointer tools on the main page.
