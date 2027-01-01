// Otimização em tempo de execução: prioridade de luzes, fusão de malhas, resolução dinâmica e imagem.
const MAX_LIGHTS = 5; // sol + céu + 3 luzes locais mais próximas

// Funde, dentro de cada grupo estático, as malhas que usam o mesmo material (menos draw calls).
function mergeStatic(node) {
  const groups = new Map();
  for (const m of node.getChildMeshes(false)) {
    if (!m.material || !m.getTotalVertices || !m.getTotalVertices() || !m.isEnabled() || /^camLed/.test(m.name)) continue;
    const key = m.material.uniqueId + '|' + m.getVerticesDataKinds().sort().join();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const mat = list[0].material;
    for (const m of list) { m.unfreezeWorldMatrix(); m.computeWorldMatrix(true); }
    const merged = BABYLON.Mesh.MergeMeshes(list, true, true);
    if (!merged) continue;
    merged.name = 'static_' + node.name + '_' + mat.name;
    merged.material = mat;
    merged.isPickable = false;
    merged.setParent(node);
    merged.freezeWorldMatrix();
  }
}

export function optimizeWorld(engine, scene, camera, { apt, street, interiors, baseScale }) {
  for (const n of street.root.getChildren()) {
    if (/^chunk_|^loopRoot$/.test(n.name)) mergeStatic(n);
  }

  // luzes internas só iluminam o próprio interior; luzes da rua não atravessam paredes
  const aptMeshes = apt.root.getChildMeshes(false);
  const intMeshes = interiors.root.getChildMeshes(false);
  const indoor = aptMeshes.concat(intMeshes);
  for (const l of scene.lights) {
    if (/^(aptCeiling|aptCeilingFill|deskLampLight|monitorLight|tv)/.test(l.name)) l.includedOnlyMeshes = aptMeshes.slice();
    else if (/^intLight/.test(l.name)) l.includedOnlyMeshes = intMeshes.slice();
    else if (/^(streetLight_|poiLight_|loopLight_)/.test(l.name)) l.excludedMeshes = indoor.slice();
  }
  for (const m of scene.materials) {
    if (m.maxSimultaneousLights >= 3) m.maxSimultaneousLights = MAX_LIGHTS;
  }

  // postes e vitrines com alcance suficiente para formar poças de luz
  for (const l of scene.lights) {
    if (/^(streetLight_|loopLight_)/.test(l.name)) { l.intensity *= 2.4; l.range = 26; }
    else if (/^poiLight_/.test(l.name)) l.intensity *= 2;
  }

  // asfalto molhado: reflete os postes
  const road = scene.getMaterialByName('m_asphalt');
  if (road) { road.specularColor = new BABYLON.Color3(0.55, 0.58, 0.66); road.specularPower = 72; }

  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.exposure = 1.6;
  ip.contrast = 1.0;
  ip.vignetteEnabled = true;
  ip.vignetteWeight = 1.6;

  if (apt.shadowGen) apt.shadowGen.getShadowMap().refreshRate = 30; // cenário parado

  scene.requireLightSorting = true;
  let lightClock = 1, frames = 0, time = 0, extra = 0;

  function sortLights() {
    const p = camera.position;
    for (const l of scene.lights) {
      if (l.getClassName() === 'HemisphericLight' || l.getClassName() === 'DirectionalLight') { l.renderPriority = 1e6; continue; }
      const d = BABYLON.Vector3.Distance(p, l.getAbsolutePosition());
      l.renderPriority = -Math.round(d * 10);
    }
    scene.sortLightsByPriority();
    // a lista de luzes de cada malha não é reordenada pelo Babylon: reordena e só recompila se mudou
    for (const m of scene.meshes) {
      const list = m.lightSources;
      if (!list || list.length < 2 || !m.material) continue;
      const before = list.slice(0, MAX_LIGHTS);
      list.sort((a, b) => b.renderPriority - a.renderPriority);
      if (before.some((l, i) => l !== list[i])) m._markSubMeshesAsLightDirty();
    }
  }

  return {
    update(dt) {
      lightClock += dt;
      if (lightClock >= 0.3) { lightClock = 0; sortLights(); }
      // resolução dinâmica: reduz se o aparelho não aguentar, recupera quando sobra folga
      frames++; time += dt;
      if (time < 2) return;
      const fps = frames / time;
      frames = 0; time = 0;
      const next = fps < 38 ? Math.min(0.5, extra + 0.15) : fps > 55 ? Math.max(0, extra - 0.1) : extra;
      if (next !== extra) { extra = next; engine.setHardwareScalingLevel(baseScale() + extra); }
    }
  };
}
