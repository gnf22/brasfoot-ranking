import { Upload } from 'lucide-react';
import React, { useRef } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { Input } from './Input';

interface ImageUploadInputProps {
  label: string;
  error?: string;
  registration: UseFormRegisterReturn;
  onImageBase64: (base64: string) => void;
}

export function ImageUploadInput({ label, error, registration, onImageBase64 }: ImageUploadInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_SIZE = 150;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_SIZE) {
            height *= MAX_SIZE / width;
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width *= MAX_SIZE / height;
            height = MAX_SIZE;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        
        const dataUrl = canvas.toDataURL('image/webp', 0.8);
        onImageBase64(dataUrl);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Input 
            label={label}
            error={error}
            {...registration}
          />
        </div>
        <div className="mb-[2px]">
          <input 
            type="file" 
            accept="image/*" 
            className="hidden" 
            ref={fileInputRef}
            onChange={handleFileChange}
          />
          <button 
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 bg-secondary text-secondary-foreground hover:bg-secondary/80 px-3 h-10 rounded-md border text-sm font-medium transition-colors"
            title="Ou faça upload do seu computador"
          >
            <Upload size={16} />
            <span>Upload</span>
          </button>
        </div>
      </div>
    </div>
  );
}
