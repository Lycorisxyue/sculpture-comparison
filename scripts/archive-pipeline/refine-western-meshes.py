from pathlib import Path
root=Path("outputs/Sculpture_Comparison_Complete")
p=root/"build_western_models.py"
s=p.read_text(encoding="utf-8-sig")
s=s.replace('    facing = np.stack((normals[:,2],-normals[:,2],normals[:,0],-normals[:,0]), axis=1).argmax(axis=1)','''    lo, hi = points.min(axis=0), points.max(axis=0)
    centres = (a+b+c)/3
    radial = (centres-(lo+hi)/2)/np.maximum(hi-lo,1e-9)
    horizontal = radial[:,0]
    forward = radial[:,2]
    facing = np.stack((forward,-forward,horizontal,-horizontal), axis=1).argmax(axis=1)''')
s=s.replace('    xyz = points[used[:,0]]\n    lo, hi = points.min(axis=0), points.max(axis=0)','    xyz = points[used[:,0]]')
s=s.replace('    parser.add_argument("--id", action="append", default=[])','    parser.add_argument("--id", action="append", default=[])\n    parser.add_argument("--overwrite", action="store_true")')
s=s.replace('        if output.exists():','        if output.exists() and not args.overwrite:')
p.write_text(s,encoding="utf8")
p=root/"triposr_trial.py"
s=p.read_text(encoding="utf-8-sig")
s=s.replace('    mesh.fix_normals(multibody=True)','''    components=mesh.split(only_watertight=True)
    if not len(components):
        print(key,"no closed component",flush=True)
        continue
    largest=max(component.area for component in components)
    mesh=trimesh.util.concatenate([component for component in components if component.area>=.025*largest])
    mesh.fix_normals(multibody=True)''')
s=s.replace('        raise ValueError("TripoSR mesh failed closed-surface validation.")','        print(key,"failed closed-surface validation",flush=True)\n        continue')
p.write_text(s,encoding="utf8")
