from pathlib import Path
import json
root=Path("outputs/Sculpture_Comparison_Complete")
index=json.loads((root/"western_views/index.json").read_text(encoding="utf8"))
reviews={key:{"views":entry["views"],"view_label_source":entry["view_label_source"]}
         for key,entry in index.items() if "view_label_source" in entry}
(root/"western_views/reviewed.json").write_text(json.dumps(reviews,indent=2),encoding="utf8")
p=root/"collect_western_views.py"
s=p.read_text(encoding="utf-8-sig")
s=s.replace('    INDEX.write_text(json.dumps(catalogue','''    reviewed = CACHE / "reviewed.json"
    if reviewed.is_file():
        for key, review in json.loads(reviewed.read_text(encoding="utf8")).items():
            if key in catalogue and "error" not in catalogue[key]:
                catalogue[key].update(review)
    INDEX.write_text(json.dumps(catalogue''')
p.write_text(s,encoding="utf8")
p=root/"README.md"
s=p.read_text(encoding="utf8")
s=s.replace("4. The live preview below the boards displays relief meshes from the paired Western cutouts.","4. The live preview below the boards loads available textured Western GLBs by catalogue ID. Other paired Western cutouts appear as photo-textured reliefs.")
s+='''

## Western archive models

In Collage workshop, matched Western objects automatically load their textured GLB when available. Use the Textured model list to put a ready model on the Western board directly. Position, scale, rotation and mirror are shared with the board preview. Saving to 3D assembly embeds the mesh and its texture in the downloadable composite GLB.

The Cleveland Museum of Art batch uses museum alternate images selected by visual review. Angle assignments are approximate. Each GLB stores the source record, source photographs and reconstruction method. Multi-view silhouette models estimate the outside volume from several photographs. The TripoSR trials infer geometry from the front photograph and project museum photographs onto the mesh from several directions. Seams and misaligned details may remain visible. Museum-linked viewers are listed separately in catalogue details.

western_views/index.json records the photo audit for all four museum sources. western_views/reviewed.json preserves manual angle assignments when refreshing the index. prepare_western_views.py prepares transparent SAM cutouts. build_western_models.py regenerates textured meshes from at least three prepared views. triposr_trial.py uses separately installed TripoSR source, its official checkpoint, and the extra Python packages omegaconf, einops, trimesh, imageio and scikit-image. The bundled GLBs need only the included runtime to display.
'''
p.write_text(s,encoding="utf8")
