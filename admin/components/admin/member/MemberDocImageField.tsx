import React, { useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { ADMIN_PHOTO_FIT_FRAME, ADMIN_PHOTO_FIT_IMG } from '../utils/adminPhotoClasses';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';
import { compressImageFileForBannerDataUrl } from '../../../services/media/compressImageForBannerUpload';
import {
  MEMBER_DETAIL_IMAGE_LABELS,
  type MemberDetailImageKey,
} from './MemberRegistrationAdminDetail';

const fieldClass =
  'w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-[11px] text-white outline-none focus:border-cyan-500/40';

export type MemberDocImageFieldProps = {
  imageKey: MemberDetailImageKey;
  label?: string;
  url: string;
  onChange: (url: string) => void;
  onZoom?: (displayUrl: string) => void;
  disabled?: boolean;
};

const MemberDocImageField: React.FC<MemberDocImageFieldProps> = ({
  imageKey,
  label,
  url,
  onChange,
  onZoom,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const title = label || MEMBER_DETAIL_IMAGE_LABELS[imageKey];
  const displayUrl = url ? sharpPhotoUrl(url) : '';

  const onFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || disabled) return;
    if (!file.type.startsWith('image/')) {
      alert('이미지 파일만 선택할 수 있습니다.');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await compressImageFileForBannerDataUrl(file);
      onChange(dataUrl);
    } catch {
      alert('이미지 처리에 실패했습니다. 다른 파일을 시도해 주세요.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-white/45">{title}</span>
      <button
        type="button"
        className={`group ${ADMIN_PHOTO_FIT_FRAME} w-full text-left transition ${displayUrl ? 'hover:border-white/25' : ''}`}
        onClick={() => displayUrl && onZoom?.(displayUrl)}
        disabled={!displayUrl}
      >
        {displayUrl ? (
          <img src={displayUrl} alt="" className={ADMIN_PHOTO_FIT_IMG} decoding="async" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/25">
            <Camera size={28} strokeWidth={1.25} />
            <span className="text-[10px]">미등록</span>
          </div>
        )}
      </button>
      <div className="flex flex-wrap gap-2">
        <label
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-white/85 transition hover:bg-white/10 ${
            disabled || uploading ? 'pointer-events-none opacity-50' : ''
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={disabled || uploading}
            onChange={(e) => void onFilePick(e)}
          />
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
          {uploading ? '처리 중…' : '파일 선택'}
        </label>
        {url ? (
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold text-rose-200/90 hover:bg-rose-500/20 disabled:opacity-50"
          >
            <Trash2 size={14} />
            삭제
          </button>
        ) : null}
      </div>
      <input
        value={url}
        onChange={(e) => onChange(e.target.value)}
        placeholder="이미지 URL (https://… 또는 /uploads/…)"
        disabled={disabled || uploading}
        className={fieldClass}
      />
    </div>
  );
};

export default MemberDocImageField;
