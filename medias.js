const canvas = document.querySelector('#preview');
const context = canvas.getContext('2d', { willReadFrequently: true });
const buttons = [...document.querySelectorAll('[data-frame]')];
const save = document.querySelector('#export');
const status = document.querySelector('#status');
const fit = document.querySelector('#fit');
const publicLink = 'https://zalavrai.pages.dev/evenement';
let overlay, opening, media, mediaUrl;
let rendering = false;
let frameRevision = 0;
let mediaRevision = 0;

function loadFrame(button) {
  const revision = ++frameRevision;
  const image = new Image();
  image.onload = () => {
    if (revision !== frameRevision) return;
    overlay = image;
    originalBounds();
    for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
    draw();
    save.disabled = !media;
  };
  image.onerror = () => { status.textContent = 'Ce cadre n’a pas pu être chargé.'; };
  image.src = 'zv-cadre-' + button.dataset.frame + '.png';
}

function originalBounds() {
  canvas.width = overlay.naturalWidth;
  canvas.height = overlay.naturalHeight;
  context.drawImage(overlay, 0, 0);
  const { width, height } = canvas;
  const alpha = context.getImageData(0, 0, width, height).data;
  const midX = Math.floor(width / 2), midY = Math.floor(height / 2);
  const open = (x,y) => alpha[(y * width + x) * 4 + 3] < 128;
  let top = midY, bottom = midY, left = midX, right = midX;
  while (top > 0 && open(midX, top - 1)) top--;
  while (bottom < height - 1 && open(midX, bottom + 1)) bottom++;
  while (left > 0 && open(left - 1, midY)) left--;
  while (right < width - 1 && open(right + 1, midY)) right++;
  opening = { x:left, y:top, w:right-left+1, h:bottom-top+1 };
}

function draw() {
  if (!overlay) return;
  const vertical = media instanceof HTMLVideoElement;
  const width = vertical ? 1080 : overlay.naturalWidth;
  const height = vertical ? 1920 : overlay.naturalHeight;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.clearRect(0, 0, canvas.width, canvas.height);
  const frameScale = width / overlay.naturalWidth;
  const frameHeight = overlay.naturalHeight * frameScale;
  const frameTop = (height - frameHeight) / 2;
  if (media) {
    const x = opening.x * frameScale;
    const y = frameTop + opening.y * frameScale;
    const w = opening.w * frameScale;
    const h = opening.h * frameScale;
    const sourceWidth = media.videoWidth || media.naturalWidth;
    const sourceHeight = media.videoHeight || media.naturalHeight;
    const scale = fit.value === 'cover' ? Math.max(w/sourceWidth, h/sourceHeight) : Math.min(w/sourceWidth, h/sourceHeight);
    context.fillStyle = '#321430';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(media, x + (w-sourceWidth*scale)/2, y + (h-sourceHeight*scale)/2, sourceWidth*scale, sourceHeight*scale);
  }
  context.drawImage(overlay, 0, frameTop, width, frameHeight);
}

for (const b of buttons) b.addEventListener('click', () => loadFrame(b));
loadFrame(buttons[0]);
fit.addEventListener('change', draw);

document.querySelector('#media').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file || rendering) return;
  const revision = ++mediaRevision;
  const nextUrl = URL.createObjectURL(file);
  try {
    const isVideo = file.type.startsWith('video/');
    const next = isVideo ? document.createElement('video') : new Image();
    if (isVideo) {
      next.preload = 'auto'; next.muted = true; next.playsInline = true;
      await new Promise((resolve, reject) => {
        next.addEventListener('loadeddata', resolve, { once:true });
        next.addEventListener('error', reject, { once:true });
        next.src = nextUrl;
      });
    } else { next.src = nextUrl; await next.decode(); }
    if (revision !== mediaRevision) { URL.revokeObjectURL(nextUrl); return; }
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    media = next; mediaUrl = nextUrl;
    draw();
    save.disabled = !overlay;
    status.textContent = isVideo ? 'Aperçu de la première image. L’export vidéo conserve le cadre pendant la lecture.' : 'Ton cadre photo est prêt.';
  } catch {
    URL.revokeObjectURL(nextUrl);
    if (revision === mediaRevision) status.textContent = 'Ce fichier ne peut pas être ouvert. Essaie avec une autre photo ou vidéo.';
  }
});

function download(blob, extension) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'zalavrai.' + extension; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function exportVideo() {
  if (!canvas.captureStream || !window.MediaRecorder) throw Error('Ce navigateur ne permet pas l’export vidéo.');
  const mimeType = ['video/webm;codecs=vp9','video/webm;codecs=vp8','video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
  const stream = canvas.captureStream(30);
  let recorder, paint, timer;
  try {
    recorder = new MediaRecorder(stream, mimeType ? {mimeType} : {});
    const chunks = [];
    const result = new Promise((resolve,reject) => {
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => resolve(new Blob(chunks, {type:recorder.mimeType}));
      recorder.onerror = () => reject(Error('L’export vidéo a été interrompu.'));
    });
    result.catch(() => {});
    media.currentTime = 0;
    draw();
    recorder.start();
    await new Promise((resolve,reject) => {
      media.onended = resolve;
      media.onerror = () => reject(Error('La vidéo ne peut pas être lue.'));
      timer = setTimeout(() => reject(Error('La lecture vidéo a dépassé le délai prévu.')), (media.duration + 15) * 1000);
      media.play().then(function tick() { draw(); if (!media.ended) paint = requestAnimationFrame(tick); }, reject);
    });
    recorder.stop();
    const blob = await result;
    if (!blob.size) throw Error('Le fichier exporté est vide.');
    download(blob, blob.type.includes('mp4') ? 'mp4' : 'webm');
  } finally {
    clearTimeout(timer); cancelAnimationFrame(paint);
    media.pause(); media.onended = null; media.onerror = null;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    for (const track of stream.getTracks()) track.stop();
  }
}

save.addEventListener('click', async () => {
  if (!media || !overlay || rendering) return;
  rendering = true;
  const locked = [...buttons, fit, document.querySelector('#media'), save];
  for (const control of locked) control.disabled = true;
  try {
    if (media instanceof HTMLVideoElement) {
      status.textContent = 'Export vidéo sans son. Garde cet onglet ouvert.';
      await exportVideo();
    } else {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw Error('La photo n’a pas pu être exportée.');
      download(blob, 'png');
    }
    status.textContent = 'Téléchargement lancé.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    rendering = false;
    for (const control of locked) control.disabled = false;
  }
});

document.querySelector('#share').addEventListener('click', async () => {
  const title = 'Papa, Maman, regardez-moi !';
  try {
    if (navigator.share) await navigator.share({title, url:publicLink});
    else { await navigator.clipboard.writeText(publicLink); status.textContent = 'Lien officiel copié.'; }
  } catch (error) {
    if (error.name !== 'AbortError') status.textContent = 'Lien à copier : ' + publicLink;
  }
});
