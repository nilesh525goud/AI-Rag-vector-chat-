import { useRef, useState } from 'react';
import { UploadCloud, FileCheck2, AlertCircle, Loader2 } from 'lucide-react';
import { uploadDocument } from '../api/ragApi.js';

const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md', '.csv', '.json'];

export default function FileUpload({ tenantId, onUploadSuccess }) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState('idle'); // idle | uploading | processing | success | error
  const [progress, setProgress] = useState(0);
  const [feedback, setFeedback] = useState('');

  const handleFile = async (file) => {
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isAllowed = ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!isAllowed) {
      setStatus('error');
      setFeedback(`Unsupported file. Allowed: ${ACCEPTED_EXTENSIONS.join(', ')}`);
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setStatus('error');
      setFeedback('File exceeds 15 MB limit.');
      return;
    }

    setStatus('uploading');
    setProgress(0);
    setFeedback(`Uploading ${file.name}...`);

    try {
      const data = await uploadDocument({
        file,
        tenantId,
        onProgress: (pct) => setProgress(pct),
        onProcessing: () => {
          setStatus('processing');
          setFeedback('Extracting text, chunking & generating 768-dim vectors...');
        },
      });

      setStatus('success');
      setFeedback(
        `${data.document.sourceFile}: ${data.document.chunkCount} chunks indexed (${data.document.pageCount} page${data.document.pageCount > 1 ? 's' : ''}).`
      );
      if (typeof onUploadSuccess === 'function') {
        onUploadSuccess(data.document);
      }
    } catch (err) {
      setStatus('error');
      setFeedback(err.message || 'Upload failed.');
    } finally {
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFile(file);
  };

  const isBusy = status === 'uploading' || status === 'processing';

  return (
    <div className="space-y-2.5">
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isBusy && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isBusy) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isBusy) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        className={`group rounded-xl border border-dashed p-4 text-center transition ${
          isBusy
            ? 'cursor-not-allowed border-indigo-500/40 bg-indigo-500/5'
            : isDragging
              ? 'cursor-pointer border-indigo-400 bg-indigo-500/15'
              : 'cursor-pointer border-slate-700 bg-slate-900/60 hover:border-indigo-400/70 hover:bg-slate-900'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS.join(',')}
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
          disabled={isBusy}
        />
        <div className="flex flex-col items-center gap-1.5">
          {isBusy ? (
            <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
          ) : (
            <UploadCloud className="h-6 w-6 text-indigo-400 transition-transform group-hover:-translate-y-0.5" />
          )}
          <p className="text-xs font-medium text-slate-200">
            {isBusy ? 'Processing document...' : 'Drop file or click to upload'}
          </p>
          <p className="text-[11px] text-slate-400">
            PDF, DOCX, TXT, MD, CSV, JSON (max 15 MB)
          </p>
        </div>

        {status === 'uploading' && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-indigo-500 transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-lg px-2.5 py-2 text-xs ${
            status === 'error'
              ? 'border border-rose-500/30 bg-rose-500/10 text-rose-300'
              : status === 'success'
                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border border-indigo-500/30 bg-indigo-500/10 text-indigo-200'
          }`}
        >
          {status === 'error' ? (
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : status === 'success' ? (
            <FileCheck2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
          )}
          <span className="leading-relaxed">{feedback}</span>
        </div>
      )}
    </div>
  );
}
