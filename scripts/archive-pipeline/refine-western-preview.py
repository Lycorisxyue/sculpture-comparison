from pathlib import Path
root=Path("outputs/Sculpture_Comparison_Complete")
p=root/"static/live.js"
s=p.read_text(encoding="utf8").replace('  renderer.setPixelRatio(Math.min(devicePixelRatio,2));','  renderer.setPixelRatio(Math.min(devicePixelRatio,2));\n  renderer.toneMapping=THREE.NeutralToneMapping;')
s=s.replace('0x77695b,2.3','0x8b8075,1.45').replace('new THREE.DirectionalLight(0xfff2dc,2.4)','new THREE.DirectionalLight(0xfff7ec,1.6)')
s=s.replace('  const texture=new THREE.TextureLoader().load(piece.url,()=>liveView?.render());','''  const texture=new THREE.TextureLoader().load(piece.url,()=>{
    liveView?.render();
    liveStatus();
  });''')
s=s.replace('    part.state="relief";','    part.state=piece.modelUrl?"loading":"relief";',1)
s=s.replace('  $("save-assembly").disabled=!hasParts;','  $("save-assembly").disabled=!hasParts||states.includes("loading");')
p.write_text(s,encoding="utf8")
p=root/"server.py"
s=p.read_text(encoding="utf8")
s=s.replace('            if url.path=="/photo":','''            if url.path=="/api/western-cutout":
                row=ROWS[p["key"][0]]
                cutout=ROOT/"western_views"/row["id"]/"front.png"
                if row["side"]=="western" and cutout.is_file():
                    return self.json({"png":base64.b64encode(cutout.read_bytes()).decode()})
                return self.json({"error":"No prepared front cutout."},404)
            if url.path=="/photo":''')
p.write_text(s,encoding="utf8")
p=root/"static/app.js"
s=p.read_text(encoding="utf8").replace('    const result=await api("/api/mask",{key:row.key,x:.5,y:.49});','    const result=await api("/api/western-cutout?"+new URLSearchParams({key:row.key}))\n      .catch(()=>api("/api/mask",{key:row.key,x:.5,y:.49}));')
p.write_text(s,encoding="utf8")
p=root/"prepare_western_views.py"
s=p.read_text(encoding="utf8-sig").replace('if not .08 < mask.mean() < .85:','if not .028 < mask.mean() < .85:')
p.write_text(s,encoding="utf8")
