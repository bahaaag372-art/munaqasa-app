import { MAX_PORTFOLIO_IMAGE_BYTES } from './marketplaceLogic';

export async function readImageFileAsDataUrl(
  file: File,
  maxDimension = 1280
): Promise<{ dataUrl?: string; error?: string }> {
  if (file.size > MAX_PORTFOLIO_IMAGE_BYTES) {
    return { error: 'حجم الصورة يتجاوز 5 ميغابايت. يرجى اختيار صورة أصغر.' };
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('invalid_read'));
      }
    };
    reader.onerror = () => reject(new Error('read_failed'));
    reader.readAsDataURL(file);
  }).catch(() => '');

  if (!rawDataUrl) {
    return { error: 'تعذر قراءة ملف الصورة. يرجى المحاولة بصورة أخرى.' };
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { dataUrl: rawDataUrl };
  }

  const scaled = await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { width, height } = img;
      if (!width || !height || (width <= maxDimension && height <= maxDimension)) {
        resolve(rawDataUrl);
        return;
      }
      const ratio = Math.min(maxDimension / width, maxDimension / height);
      const targetWidth = Math.max(1, Math.round(width * ratio));
      const targetHeight = Math.max(1, Math.round(height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });

  return { dataUrl: scaled };
}
