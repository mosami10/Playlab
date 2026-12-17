# Kinetic Room

[![Kinetic Room, a trefoil knot drawn with cobalt rings](cover.png)](https://mosami10.github.io/Playlab/)

**[Open the room](https://mosami10.github.io/Playlab/)** · [Arcade](https://mosami10.github.io/Playlab/#pulse) · [Motion](https://mosami10.github.io/Playlab/#loom) · [Camera-free detector check](https://mosami10.github.io/Playlab/check.html)

One canvas for drawing, games and motion experiments. Move a pointer or use the arrow keys on the canvas. A click, touch, Space or a pinch presses. Choose **All activities** or select the active tab again for the full activity menu. Number keys choose an activity in the current tab. P pauses and resumes.

## Hand controls

Choose **Enable camera**, grant video permission and show one hand. Point with your index finger. Touch your thumb to your index finger to press, then separate them to release. Hold the pointer over **Choose activity** until its ring fills to switch hands-free. In Loom, bring both hands into the frame. Pinch once to start an arcade round.

| Section | Activities |
| --- | --- |
| Studio | Orbit turns a projected 3D knot. Air ink draws strokes. Gravity attracts and repels particles. Echo traces wavefronts. |
| Arcade | Pulse tests pointing accuracy. Rebound catches a ball. Slalom weaves through gates. Recall repeats patterns. Bloom pops rising flowers. |
| Motion | Loom weaves two hands together. Harp plays strings with sound enabled. Scatter breaks up a word. Kaleido mirrors trails. Halftone transforms live video into dots. |

## Troubleshooting and privacy

If the pointer stays still, check the camera status and mirrored preview. Try the detector check with a moving sample from Google. It uses the real model without requesting camera access. If the model fails, basic motion mode follows changes between frames. It cannot recognise a pinch. Use Space or a pointer to press.

The app downloads MediaPipe Tasks Vision from jsDelivr or unpkg and model weights from Google. Video processing stays in your browser. There is no audio recording. Hide the tab or choose Stop camera to release the stream. Best scores stay in local storage. The camera preview is separate from PNG exports, and Halftone has no export control.

## Development

Serve the root folder over HTTPS or run the following commands with Python 3 and Node 20+ installed.

```sh
node --test
python3 -m http.server 8080 --bind 127.0.0.1
```

Visit [localhost:8080](http://localhost:8080/). No package install or build step is needed.

- [room.js](room.js) manages input, activity selection, camera status and rendering.
- [tracker.js](tracker.js) shares one camera stream and one detector across all activities.
- [motion.js](motion.js), [effects.js](effects.js) and [arcade.js](arcade.js) contain the artwork and games.
- Legacy arcade and PRISM page addresses redirect to the shared canvas.

[Engineering portfolio](https://mosami10.github.io/) · [LinkedIn](https://www.linkedin.com/in/sami-jaitapkar-5805012b0/)
