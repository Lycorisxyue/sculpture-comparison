Sculpture Comparison — black/red interface, 2026-12-03

Run the existing Open_Comparison.bat. All runtime JavaScript is bundled; Node is needed only for rebuilding: npm ci, npm run build from frontend/.
The homepage is the Garden: a 50-image continuous cylinder, with dragging, keyboard navigation, pause and full index. The previous 10-image groups were removed. The new geometry keeps front cards legible instead of scaling a whole 50-card circle to fit the screen. Original artwork details, hotspots, field notes and immersive views are still used.
Three workspace tabs remain: Database, Collage workshop, 3D assembly. SC Home returns to the homepage. Tabs overlap like page corners.
Waves.jsx and Waves.css were downloaded from the official DavidHDev/react-bits GitHub main/src/content/Backgrounds/Waves directory. The registry endpoint returned 403. These files require React only; the existing React Bits license is included. Shared Waves props use red lines, an accent on pointer movement and click ripples, reduced-motion support, and pause when entering the 3D exhibition.
CircularCarousel's original registry source remains in components/ui for reference. The live full-50 cylinder adapter is in src/main.jsx. No external images are used by it.
The earlier pendulum wipe is removed from the live React adapter and from the page. Assembly is full width, with black/red floating rounded glass panels. Museum architecture uses a dark material and red grid. Existing model, hand/face control and agent processing modules remain in place.
Black/red overrides are in static/black-red.css. No catalogue records, checkpoints or user sculptures were changed by this UI update.
