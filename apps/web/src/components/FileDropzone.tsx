'use client';

import { useRef, useState } from 'react';
import { Upload, FileSpreadsheet, Sparkles } from 'lucide-react';

interface FileDropzoneProps {
  accept: string;
  hint: string;
  busy?: boolean;
  onFile: (file: File) => void;
  onSample?: () => void;
  sampleLabel?: string;
}

export function FileDropzone({
  accept,
  hint,
  busy = false,
  onFile,
  onSample,
  sampleLabel = 'Try with sample file',
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onFile(file);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`rounded-xl border-2 border-dashed p-6 text-center transition ${
        dragging ? 'border-brass bg-sunk/60' : 'border-rule bg-surface'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-sunk text-ink-secondary">
        {dragging ? <FileSpreadsheet className="h-5 w-5 text-brass" /> : <Upload className="h-5 w-5" />}
      </div>
      <p className="mt-3 text-sm font-medium text-ink">
        {busy ? 'Reading file locally...' : 'Drop your file here, or choose from device'}
      </p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="rounded-lg bg-ink px-4 py-2 text-xs font-medium text-paper transition hover:opacity-90 disabled:opacity-50"
        >
          Choose file
        </button>
        {onSample && (
          <button
            type="button"
            disabled={busy}
            onClick={onSample}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-paper px-3.5 py-2 text-xs font-medium text-ink transition hover:border-brass disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-brass" />
            {sampleLabel}
          </button>
        )}
      </div>
    </div>
  );
}
