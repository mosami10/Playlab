# Kinetic Room

[![A cobalt knot made of projected wire rings](cover.png)](https://mosami10.github.io/Playlab/)

**[Open Kinetic Room](https://mosami10.github.io/Playlab/)** · [Play the arcade](https://mosami10.github.io/Playlab/arcade/) · [Launch PRISM](https://mosami10.github.io/Playlab/prism/)

Move the pointer to turn the knot. Hold it down and watch the tube expand. If you have a webcam, try the same thing with your index finger and a pinch.

Kinetic Room combines my **Playlab** games, **Gesture-Lab** camera experiments and **mosamistudio** drawing controls. The studio works without a webcam, account or build step.

## Try it locally

Download and unzip the repository. In the folder containing `index.html`, run

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [localhost:8080](http://localhost:8080). You can also open `index.html` directly for the pointer experiments. For camera access use localhost or HTTPS.

## Studio

| Key | Tool | Try this |
| --- | --- | --- |
| 1 | Orbit | Turn a 3D trefoil knot. Hold to inflate the cross-sections. |
| 2 | Air ink | Drag or pinch to draw. Change ink, undo a stroke or save a PNG. |
| 3 | Gravity | Scatter particles with the pointer, then hold to gather them into a vortex. |
| 4 | Echo | Draw intersecting wavefronts. Hold still to create concentric ripples. |
| 5 | Pulse | Chase shrinking targets for 30 seconds. Beat your personal best. |

Click the canvas to focus it. Arrow keys move the pointer, Space presses it, **P** pauses motion and **?** opens help. For hand control, enable the camera and bring your index finger and thumb together. The pinch threshold scales with the width of your hand.

## Beyond the studio

- **Arcade** opens six games from [Playlab](arcade/README.md) alongside Pulse. Doodle Void needs WebGL and an internet connection for Three.js.
- **More experiments** opens [PRISM](prism/README.md) or Mirror. PRISM includes eight camera modes. Mirror processes the camera feed with four different filters.
- The [motion code](motion.js) projects 3D cross-sections onto Canvas 2D, keeps ink in normalised coordinates and handles Pulse collisions. [room.js](room.js) connects those behaviours to the controls.

## Camera and storage

The studio and PRISM load MediaPipe Holistic from jsDelivr only when you start the camera. Frame processing runs in the browser. The app does not upload video or request audio. Stop the camera with its button or hide the tab. The studio exports the canvas without the camera feed. Pulse stores a local high score. The older arcade and PRISM pages also use browser storage for preferences and game progress, and load fonts from Google Fonts.

## Development

Run `node --test` with Node 20 or newer from the repository root. The tests cover geometry, ink limits, target timing, local links, pinch detection and camera lifecycle with mock streams. A physical webcam is still needed to evaluate tracking quality.

Deploy the root folder unchanged to a static host. All internal navigation uses relative URLs.

[My engineering work](https://mosami10.github.io/) · [LinkedIn](https://www.linkedin.com/in/sami-jaitapkar-5805012b0/)
