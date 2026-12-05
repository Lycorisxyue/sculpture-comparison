# Sculpture Comparison

An archive-driven interface for comparing Buddhist and Western sculpture, producing image collages and estimated volumes, and designing their exhibition through six agents.

## Submission links
- Public source: https://github.com/Lycorisxyue/sculpture-comparison
- Dataset, assets and saved works: see `SUBMISSION_LINKS.json` (OneDrive upload in progress).
- Process film: to be supplied by the author; reference films are not submitted as this project's film.

## What is included
Authored HTML/CSS/JavaScript, frontend source and build configuration, Python backend, archive processing scripts, local AI adapters, six-agent museum council and Blender bridge. Original notices are retained. Large datasets, third-party runtime bundles, model weights, Python environments and saved artworks are not stored in Git.

## Run the existing website locally (Windows)
1. Download `01_DATASETS_ASSETS_AND_WORKS_56.zip` from the submission OneDrive folder.
2. Extract its **contents into this repository root**. It restores `archives`, static assets, `western_views`, and `user-data` at the paths expected by the code.
3. Install Python 3.12 and dependencies (`python -m pip install -r requirements.txt`), or use the bundled Windows Python in the complete project package.
4. Run `python start_submission.py`, then open http://127.0.0.1:8859/ .
5. Check Collection: this snapshot contains 56 saved works/scene records. Existing full-scene session records are excluded from recursive exhibit insertion.

Double-clicking index.html or enabling GitHub Pages does not run this Python application. This repository is source distribution, **not a deployed public website**.

## Optional local services
- Blender and Ollama are required for real agent design sessions. Install the applications and the model names recorded in `docs/EXTERNAL_DEPENDENCIES.json`.
- AI inference adapters use D:/SculptureAI by default; the public backend also accepts `SCULPTURE_AI_HOME`. The adapter scripts retain their original local model paths and need corresponding model installations/path adjustment on another computer.
- SAM 3 foreground segmentation, DINOv3 comparison, and TripoSR reconstruction use the external local GPU environment. Model weights are not redistributed here. Consult their upstream licenses and access requirements.
- SAM 3D weights were downloaded, but its inference is not operational in the current Windows setup. It is not claimed as an operational reconstruction path.
- Basic browsing and viewing saved works do not require new AI generation; first restore the dataset and asset package.

## Six-minute Connect room flow
0-120s: ground-level boxes, spheres, cones and cylinders are assembled into a connected staggered structure; agents also adjust camera routes.
120-240s: agents install the existing works and adjust placement, rotation and scale.
240-360s: agents select spatial materials. The final scene remains and is archived as a session record.

The active camera follows visible changes. All six agents discuss a shared snapshot. The most recent regression verified a complete real 360-second run in isolated data: 52 eligible works installed, 14 spaces materialized, final scene archived. Production files were not modified by that test.

## Provenance and limits
Photographic cutouts/reliefs are distinct from estimated reconstructed volumes and verified museum scans. Museum records and source URLs accompany the dataset and works. Visual similarity does not establish cultural or historical equivalence. Archive-pipeline scripts preserve historical development paths and may require local path configuration.

## Source/data split
- GitHub: this source tree and documentation.
- OneDrive: all scraped images/text/metadata, cutouts, features, meshes/textures, 56 saved works and scene records, final Blender scenes, and complete downloadable project.
- Local external dependencies: GPU model weights, AI environment, Blender and Ollama; setup manifests are provided.
