import {
  ClientUploadMeta,
  DataItemFingerprint,
  DuplicateEvidence,
  QualityFlag,
} from '../models/platform.model';

export interface ScannedUploadEntry {
  uid: string;
  file: File;
  previewUrl: string;
  sha256: string;
  dhash: string;
  width: number;
  height: number;
  blurScore: number;
  brightness: number;
  flags: QualityFlag[];
  matches: DuplicateEvidence[];
  hasErrors: boolean;
  hasWarnings: boolean;
}

async function computeFileSha256(file: File): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return '';
  }
  const buf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function loadBitmapOrImage(previewUrl: string): Promise<{ width: number; height: number; source: HTMLImageElement }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight, source: img });
    img.onerror = (err) => reject(err);
    img.src = previewUrl;
  });
}

function analyzePixels(img: HTMLImageElement): { dhash: string; blurScore: number; brightness: number } {
  const hashCanvas = document.createElement('canvas');
  hashCanvas.width = 9;
  hashCanvas.height = 8;
  const hCtx = hashCanvas.getContext('2d', { willReadFrequently: true });
  let dhash = '';
  if (hCtx) {
    hCtx.drawImage(img, 0, 0, 9, 8);
    const data = hCtx.getImageData(0, 0, 9, 8).data;
    const gray: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      gray.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }
    let bitsStr = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        bitsStr += gray[y * 9 + x] > gray[y * 9 + (x + 1)] ? '1' : '0';
      }
    }
    let hex = '';
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(bitsStr.slice(i, i + 4), 2).toString(16);
    }
    dhash = hex;
  }

  const size = 128;
  const qCanvas = document.createElement('canvas');
  qCanvas.width = size;
  qCanvas.height = size;
  const qCtx = qCanvas.getContext('2d', { willReadFrequently: true });
  let brightness = 0;
  let blurScore = 0;
  if (qCtx) {
    qCtx.drawImage(img, 0, 0, size, size);
    const data = qCtx.getImageData(0, 0, size, size).data;
    const gray = new Float64Array(size * size);
    let sum = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      gray[p] = luma;
      sum += luma;
    }
    brightness = Math.round((sum / gray.length) * 10) / 10;

    let lapSum = 0;
    let lapSqSum = 0;
    let count = 0;
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const c = gray[y * size + x];
        const lap =
          gray[(y - 1) * size + x] +
          gray[(y + 1) * size + x] +
          gray[y * size + (x - 1)] +
          gray[y * size + (x + 1)] -
          4 * c;
        lapSum += lap;
        lapSqSum += lap * lap;
        count++;
      }
    }
    if (count > 0) {
      const mean = lapSum / count;
      blurScore = Math.round(Math.max(0, lapSqSum / count - mean * mean) * 10) / 10;
    }
  }

  return { dhash, blurScore, brightness };
}

function dhashDistance(hexA: string, hexB: string): number {
  if (!hexA || !hexB || hexA.length !== 16 || hexB.length !== 16) return 99;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    const x = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    dist += (x & 1) + ((x >> 1) & 1) + ((x >> 2) & 1) + ((x >> 3) & 1);
  }
  return dist;
}

export async function inspectUploadBatch(
  files: File[],
  existingFingerprints: DataItemFingerprint[],
): Promise<ScannedUploadEntry[]> {
  const results: ScannedUploadEntry[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const previewUrl = URL.createObjectURL(file);
    let sha256 = '';
    let dhash = '';
    let width = 0;
    let height = 0;
    let blurScore = 0;
    let brightness = 0;

    try {
      const [hash, loaded] = await Promise.all([computeFileSha256(file), loadBitmapOrImage(previewUrl)]);
      sha256 = hash;
      width = loaded.width;
      height = loaded.height;
      const metrics = analyzePixels(loaded.source);
      dhash = metrics.dhash;
      blurScore = metrics.blurScore;
      brightness = metrics.brightness;
    } catch {
      sha256 = await computeFileSha256(file).catch(() => '');
    }

    const flags: QualityFlag[] = [];
    const matches: DuplicateEvidence[] = [];
    const seenCodes = new Set<string>();
    const addFlag = (flag: QualityFlag) => {
      if (seenCodes.has(flag.code)) return;
      seenCodes.add(flag.code);
      flags.push(flag);
    };

    for (const fp of existingFingerprints) {
      if (sha256 && fp.sha256 && fp.sha256 === sha256) {
        matches.push({
          id: fp.id,
          file_name: fp.file_name,
          file_url: fp.file_url,
          uploaded_by_name: fp.uploaded_by_name,
          status: fp.status,
          match_type: 'exact',
          similarity_percent: 100,
          created_at: fp.created_at,
        });
        addFlag({
          code: 'exact_duplicate',
          severity: 'error',
          message: `Exact duplicate of "${fp.file_name}" already in project`,
        });
      } else {
        const dist = dhashDistance(dhash, fp.dhash);
        if (dist <= 10) {
          const sim = Math.round(((64 - dist) / 64) * 100);
          matches.push({
            id: fp.id,
            file_name: fp.file_name,
            file_url: fp.file_url,
            uploaded_by_name: fp.uploaded_by_name,
            status: fp.status,
            match_type: 'perceptual',
            similarity_percent: sim,
            created_at: fp.created_at,
          });
          addFlag({
            code: 'near_duplicate',
            severity: 'warning',
            message: `${sim}% visually similar to "${fp.file_name}" already in project`,
          });
        }
      }
    }

    for (const prev of results) {
      if (sha256 && prev.sha256 && prev.sha256 === sha256) {
        addFlag({
          code: 'exact_duplicate_batch',
          severity: 'error',
          message: `Exact duplicate of "${prev.file.name}" in this batch`,
        });
      } else {
        const dist = dhashDistance(dhash, prev.dhash);
        if (dist <= 10) {
          const sim = Math.round(((64 - dist) / 64) * 100);
          addFlag({
            code: 'near_duplicate_batch',
            severity: 'warning',
            message: `${sim}% visually similar to "${prev.file.name}" in this batch`,
          });
        }
      }
    }

    if (width > 0 && height > 0 && (width < 256 || height < 256)) {
      addFlag({
        code: 'low_resolution',
        severity: 'warning',
        message: `Low resolution (${width}×${height} px, recommended ≥ 256×256)`,
      });
    }
    if (brightness > 0 && brightness < 28) {
      addFlag({
        code: 'dark_frame',
        severity: 'warning',
        message: `Very dark frame (brightness ${Math.round(brightness)}/255)`,
      });
    } else if (brightness > 242) {
      addFlag({
        code: 'overexposed',
        severity: 'warning',
        message: `Overexposed frame (brightness ${Math.round(brightness)}/255)`,
      });
    }
    if (blurScore > 0 && blurScore < 45) {
      addFlag({
        code: 'blurry',
        severity: 'warning',
        message: `Possible blur detected (sharpness ${blurScore})`,
      });
    }

    results.push({
      uid: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl,
      sha256,
      dhash,
      width,
      height,
      blurScore,
      brightness,
      flags,
      matches,
      hasErrors: flags.some((f) => f.severity === 'error'),
      hasWarnings: flags.length > 0,
    });
  }

  return results;
}

export function toClientUploadMeta(entry: ScannedUploadEntry): ClientUploadMeta {
  return {
    file_name: entry.file.name,
    dhash: entry.dhash || undefined,
    width: entry.width || undefined,
    height: entry.height || undefined,
    blur_score: entry.blurScore,
    brightness: entry.brightness,
    overridden_by_uploader: entry.hasWarnings,
    flags: entry.flags,
  };
}
