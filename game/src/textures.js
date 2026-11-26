// Canvas-painted textures: the runway strip (asphalt grain, piano-key
// thresholds, designator numbers, aiming bars, dashed centreline) and the
// tiling ocean shimmer. Painting them at runtime keeps the game a single
// download with no image assets.

function paintRunwayTexture(labelNear, labelFar) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 2048;
  const g = cv.getContext('2d');

  g.fillStyle = '#252930';
  g.fillRect(0, 0, 512, 2048);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    g.fillRect(Math.random() * 512, Math.random() * 2048, 2, 2);
  }

  g.fillStyle = '#e2e8f0';
  g.fillRect(24, 20, 10, 2008);
  g.fillRect(478, 20, 10, 2008);

  const pianoKeys = (y0) => {
    g.fillStyle = '#f8fafc';
    for (let k = 0; k < 8; k++) g.fillRect(58 + k * 52, y0, 30, 110);
  };
  pianoKeys(45);
  pianoKeys(2048 - 155);

  g.fillStyle = '#f8fafc';
  g.font = 'bold 92px monospace';
  g.textAlign = 'center';
  g.fillText(labelNear, 256, 265);
  g.save();
  g.translate(256, 2048 - 265);
  g.rotate(Math.PI);
  g.fillText(labelFar, 0, 0);
  g.restore();

  g.fillRect(110, 360, 48, 120);
  g.fillRect(354, 360, 48, 120);
  g.fillRect(110, 2048 - 480, 48, 120);
  g.fillRect(354, 2048 - 480, 48, 120);

  for (let y = 320; y < 2048 - 320; y += 110) g.fillRect(249, y, 14, 62);

  const texture = new THREE.CanvasTexture(cv);
  texture.anisotropy = 8;
  return texture;
}

function paintWaterTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#0369a1';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 450; i++) {
    g.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(2, 132, 199, 0.22)';
    g.fillRect(Math.random() * 256, Math.random() * 256, 12 + Math.random() * 28, 2);
  }
  const texture = new THREE.CanvasTexture(cv);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(160, 160);
  return texture;
}
