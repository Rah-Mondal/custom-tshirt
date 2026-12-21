'use client';

import { useRef, useState } from 'react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { API_URL, errorMessage, tokenStore } from '@/lib/api';
import { UploadedFile } from '@/lib/types';

/** Posts files to the admin upload endpoint and returns their stored paths. */
export async function uploadFiles(files: File[], folder: string): Promise<UploadedFile[]> {
  const form = new FormData();
  files.forEach((file) => form.append('files', file));

  const response = await fetch(`${API_URL}/api/uploads?folder=${encodeURIComponent(folder)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenStore.access ?? ''}` },
    body: form,
  });

  const payload = await response.json();
  if (!response.ok || payload.success === false) {
    throw new Error(payload.message || 'Upload failed');
  }
  return payload.data as UploadedFile[];
}

interface ImageUploadProps {
  /** Stored relative path, e.g. `uploads/designs/x.png`. */
  value: string | null;
  onChange: (path: string | null, file?: UploadedFile) => void;
  folder: 'products' | 'designs' | 'categories' | 'previews';
  label?: string;
  hint?: string;
  className?: string;
  /** Square preview for artwork, 5:6 for t-shirt mockups. */
  aspect?: 'square' | 'tee';
}

export function ImageUpload({
  value,
  onChange,
  folder,
  label,
  hint,
  className,
  aspect = 'square',
}: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const previewUrl = value
    ? /^https?:\/\//i.test(value)
      ? value
      : `${API_URL}/${value.replace(/^\//, '')}`
    : null;

  async function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const [uploaded] = await uploadFiles([file], folder);
      onChange(uploaded.path, uploaded);
      toast.success('Image uploaded');
    } catch (error) {
      toast.error(errorMessage(error, 'Upload failed'));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className={className}>
      {label && <label className="label">{label}</label>}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          handleFiles(event.dataTransfer.files);
        }}
        className={clsx(
          'relative overflow-hidden rounded-lg border-2 border-dashed transition',
          aspect === 'square' ? 'aspect-square' : 'aspect-[5/6]',
          dragging ? 'border-accent-500 bg-accent-50' : 'border-paper-line bg-paper-soft',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
          className="hidden"
          onChange={(event) => handleFiles(event.target.files)}
        />

        {previewUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt="" className="h-full w-full object-contain p-2" />
            <button
              type="button"
              onClick={() => onChange(null)}
              className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink/80 text-white hover:bg-ink"
              aria-label="Remove image"
            >
              <X className="h-3 w-3" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-3 text-center text-ink-muted transition hover:text-ink"
          >
            {busy ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ImagePlus className="h-5 w-5" />
            )}
            <span className="text-xs font-medium">{busy ? 'Uploading…' : 'Click or drop an image'}</span>
          </button>
        )}
      </div>

      {hint && <p className="mt-1.5 text-[11px] text-ink-faint">{hint}</p>}
    </div>
  );
}
