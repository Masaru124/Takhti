'use client';

import { useRef, useState } from 'react';
import { Upload, FileSpreadsheet } from 'lucide-react';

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
      className={`rounded-xl border border-dashed p-6 text-center transition-colors sm:p-8 ${
        dragging ? 'border-brass bg-paper-deep' : 'border-rule-strong bg-surface'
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
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-slate-deep text-brass">
        {dragging ? <FileSpreadsheet className="h-4.5 w-4.5" /> : <Upload className="h-4.5 w-4.5" />}
      </div>
      <p className="mt-3 text-sm font-medium text-ink">
        {busy ? 'Reading file locally...' : 'Drop a file here, or select one from your device'}
      </p>
      <p className="mt-1 text-xs text-ink-muted">{hint}</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="rounded-md bg-slate-deep px-4 py-2 text-xs font-medium text-slate-ink transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          Choose file
        </button>
        {onSample && (
          <button
            type="button"
            disabled={busy}
            onClick={onSample}
            className="rounded-md border border-rule-strong bg-paper px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-ink hover:bg-surface disabled:opacity-50"
          >
            {sampleLabel}
          </button>
        )}
      </div>
    </div>
  );
}
