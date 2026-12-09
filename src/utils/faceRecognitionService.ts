import * as faceapi from '@vladmandic/face-api';

let modelsLoaded = false;
let loadingPromise: Promise<void> | null = null;

export interface FaceDetectionResult {
  descriptor: number[];
  landmarks: Array<{ x: number; y: number }>;
  box: { x: number; y: number; width: number; height: number };
  ear: number;
  yawRatio: number;
  score: number;
}

/**
 * Lazy-load offline AI models from ./models (bundled in public/models).
 * Total size ~6.5MB: TinyFaceDetector + FaceLandmark68TinyNet + FaceRecognitionNet (ResNet-34).
 */
export async function loadFaceAiModels(): Promise<void> {
  if (modelsLoaded) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const modelBase = './models';
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(modelBase),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(modelBase),
      faceapi.nets.faceRecognitionNet.loadFromUri(modelBase),
    ]);
    modelsLoaded = true;
  })();

  try {
    await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}

function ptDist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Compute Eye Aspect Ratio (EAR) from 68-point facial landmarks (left eye 36-41, right eye 42-47).
 * Open eyes typically ~0.27-0.36; closed/blinking eyes drop below ~0.23.
 */
export function computeEyeAspectRatio(pts: Array<{ x: number; y: number }>): number {
  if (pts.length < 68) return 0.3;

  const singleEar = (p1: any, p2: any, p3: any, p4: any, p5: any, p6: any) => {
    const v1 = ptDist(p2, p6);
    const v2 = ptDist(p3, p5);
    const h = ptDist(p1, p4);
    return h > 0 ? (v1 + v2) / (2 * h) : 0.3;
  };

  const leftEar = singleEar(pts[36], pts[37], pts[38], pts[39], pts[40], pts[41]);
  const rightEar = singleEar(pts[42], pts[43], pts[44], pts[45], pts[46], pts[47]);
  return (leftEar + rightEar) / 2;
}

/**
 * Compute horizontal head yaw ratio: nose tip (30) relative to left jaw (0) and right jaw (16).
 * Straight face ~0.50; slight turn left/right shifts below 0.38 or above 0.62.
 */
export function computeHeadYawRatio(pts: Array<{ x: number; y: number }>): number {
  if (pts.length < 68) return 0.5;
  const leftJaw = pts[0];
  const rightJaw = pts[16];
  const noseTip = pts[30];
  const totalWidth = rightJaw.x - leftJaw.x;
  if (Math.abs(totalWidth) < 1) return 0.5;
  return (noseTip.x - leftJaw.x) / totalWidth;
}

/**
 * Detect a single face, extract 68 landmarks + 128-D ResNet-34 face descriptor.
 */
export async function detectFaceAndDescriptor(
  videoEl: HTMLVideoElement
): Promise<FaceDetectionResult | null> {
  if (!modelsLoaded) {
    await loadFaceAiModels();
  }
  if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) {
    return null;
  }

  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 224,
    scoreThreshold: 0.5,
  });

  const detection = await faceapi
    .detectSingleFace(videoEl, options)
    .withFaceLandmarks(true)
    .withFaceDescriptor();

  if (!detection) return null;

  const pts = detection.landmarks.positions.map((p) => ({ x: p.x, y: p.y }));
  const box = detection.detection.box;

  return {
    descriptor: Array.from(detection.descriptor),
    landmarks: pts,
    box: { x: box.x, y: box.y, width: box.width, height: box.height },
    ear: computeEyeAspectRatio(pts),
    yawRatio: computeHeadYawRatio(pts),
    score: detection.detection.score,
  };
}

/**
 * Draw 68-point facial landmarks & bounding box on an overlay canvas.
 */
export function drawFaceLandmarksOverlay(
  canvasEl: HTMLCanvasElement | null,
  videoEl: HTMLVideoElement | null,
  result: FaceDetectionResult | null,
  accentColor: string = '#38bdf8'
): void {
  if (!canvasEl || !videoEl) return;
  const w = videoEl.videoWidth || 640;
  const h = videoEl.videoHeight || 480;

  if (canvasEl.width !== w || canvasEl.height !== h) {
    canvasEl.width = w;
    canvasEl.height = h;
  }

  const ctx = canvasEl.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);

  if (!result) return;

  // Draw subtle bounding corners
  const { x, y, width, height } = result.box;
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2;
  const corner = Math.min(24, width * 0.2);

  // Top-left
  ctx.beginPath();
  ctx.moveTo(x, y + corner);
  ctx.lineTo(x, y);
  ctx.lineTo(x + corner, y);
  // Top-right
  ctx.moveTo(x + width - corner, y);
  ctx.lineTo(x + width, y);
  ctx.lineTo(x + width, y + corner);
  // Bottom-left
  ctx.moveTo(x, y + height - corner);
  ctx.lineTo(x, y + height);
  ctx.lineTo(x + corner, y + height);
  // Bottom-right
  ctx.moveTo(x + width - corner, y + height);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x + width, y + height - corner);
  ctx.stroke();

  // Draw all 68 AI facial landmark dots
  ctx.fillStyle = accentColor;
  for (const pt of result.landmarks) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Capture a lightweight JPEG snapshot from video element for audit proof (~25-45KB).
 */
export function captureCompressedSnapshot(
  videoEl: HTMLVideoElement,
  maxWidth: number = 360
): string | null {
  if (!videoEl || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) return null;

  const scale = Math.min(1, maxWidth / videoEl.videoWidth);
  const w = Math.round(videoEl.videoWidth * scale);
  const h = Math.round(videoEl.videoHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(videoEl, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.72);
}
