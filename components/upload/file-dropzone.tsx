'use client';

import { useCallback, useState } from 'react';
import { Upload, FileText, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FileDropzoneProps {
  onFileSelect: (file: File) => void;
  disabled?: boolean;
}

export function FileDropzone({ onFileSelect, disabled = false }: FileDropzoneProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const validateFile = (file: File): boolean => {
    // Check file type
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please upload a CSV file');
      return false;
    }
    
    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setError('File size must be less than 10MB');
      return false;
    }
    
    setError(null);
    return true;
  };
  
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) {
      setIsDragActive(true);
    }
  }, [disabled]);
  
  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  }, []);
  
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);
  
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    
    if (disabled) return;
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const file = files[0];
      if (validateFile(file)) {
        onFileSelect(file);
      }
    }
  }, [disabled, onFileSelect]);
  
  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (validateFile(file)) {
        onFileSelect(file);
      }
    }
    // Reset input so same file can be selected again
    e.target.value = '';
  }, [onFileSelect]);
  
  return (
    <div className="h-full w-full">
      <label
        className={cn(
          'relative flex h-full min-h-44 w-full cursor-pointer flex-col items-center justify-center rounded-[26px] border-2 border-dashed border-ink bg-white p-5 sm:min-h-56 sm:p-6 text-center text-ink shadow-[6px_6px_0_#1B1A1F] transition-[transform,background-color] duration-200 ease-out',
          'focus-within:ring-[3px] focus-within:ring-coral',
          isDragActive ? 'bg-sand' : 'hover:bg-sand',
          disabled && 'cursor-not-allowed opacity-50',
          error && 'border-destructive'
        )}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <span className="mb-3 flex size-12 sm:mb-4 sm:size-14 items-center justify-center rounded-2xl border-2 border-ink bg-sun">
          {isDragActive ? (
            <FileText className="size-7" aria-hidden="true" />
          ) : (
            <Upload className="size-7" aria-hidden="true" />
          )}
        </span>
        <span className="text-balance font-display text-2xl font-extrabold tracking-[-0.03em] sm:text-[28px]">
          {isDragActive ? 'Let go to upload' : 'Drop your Goodreads or StoryGraph CSV'}
        </span>
        <span className="mt-2 text-[15px] text-ink-muted">
          or click to pick it. The file stays in your browser. Titles, ratings and reviews go to Google Gemini.
        </span>

        <input
          type="file"
          className="sr-only"
          accept=".csv"
          onChange={handleFileInput}
          disabled={disabled}
        />
      </label>

      {error && (
        <div className="mt-3 flex items-center gap-2 text-sm font-medium text-destructive" role="alert">
          <AlertCircle className="size-4" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
