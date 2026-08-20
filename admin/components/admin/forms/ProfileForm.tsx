import React from 'react';
import { ZoomIn, Image as ImageIcon } from 'lucide-react';
import { MockUser } from '../types';
import { ADMIN_PHOTO_FIT_FRAME, ADMIN_PHOTO_FIT_IMG } from '../utils/adminPhotoClasses';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';

interface ProfileFormProps {
    data: MockUser;
    setData: (d: MockUser) => void;
    isEditing: boolean;
    roleColor: string;
    title: string;
    icon: React.ElementType;
    onImageZoom: (src: string) => void;
    matchRoleBadge?: React.ReactNode;
}

const ProfileForm: React.FC<ProfileFormProps> = ({ 
    data, setData, isEditing, roleColor, title, icon: Icon, onImageZoom, matchRoleBadge 
}) => {
    const imageSlots = [
        { id: 'main', label: '대표 사진', src: data.image },
        { id: 'license', label: '운전면허증', src: data.images?.license },
        { id: 'cert', label: '사업자/자격증', src: data.images?.businessReg || data.images?.certificate },
        { id: 'extra', label: '기타 서류', src: data.images?.alien }
    ];

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center border-b border-white/10 pb-2 mb-4">
                <h3 className={`text-sm font-bold text-${roleColor}-400 uppercase tracking-wider flex items-center gap-2`}>
                    <Icon size={16} /> {title}
                </h3>
                {matchRoleBadge}
            </div>

            <div className="space-y-4">
                <div>
                    <label className="text-xs text-white/40 mb-1 block">성명 / 상호명</label>
                    <input 
                        disabled={!isEditing} 
                        value={data.name || ''} 
                        onChange={e => setData({...data, name: e.target.value})}
                        className={`w-full bg-black/20 border ${isEditing ? `border-${roleColor}-500/50` : 'border-white/10'} rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-${roleColor}-500 transition-colors`}
                    />
                </div>
                <div>
                    <label className="text-xs text-white/40 mb-1 block">연락처</label>
                    <input 
                        disabled={!isEditing} 
                        value={data.phone || ''} 
                        onChange={e => setData({...data, phone: e.target.value})}
                        className={`w-full bg-black/20 border ${isEditing ? `border-${roleColor}-500/50` : 'border-white/10'} rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-${roleColor}-500 transition-colors`}
                    />
                </div>
                <div>
                    <label className="text-xs text-white/40 mb-1 block">지역 / 주소</label>
                    <input 
                        disabled={!isEditing} 
                        value={data.address || ''} 
                        onChange={e => setData({...data, address: e.target.value})}
                        className={`w-full bg-black/20 border ${isEditing ? `border-${roleColor}-500/50` : 'border-white/10'} rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-${roleColor}-500 transition-colors`}
                    />
                </div>
            </div>

            <div>
                <label className="text-xs text-white/40 mb-1 block">소개글</label>
                <textarea 
                    disabled={!isEditing}
                    value={data.introduction || ''}
                    onChange={e => setData({...data, introduction: e.target.value})}
                    className={`w-full h-24 bg-black/20 border ${isEditing ? `border-${roleColor}-500/50` : 'border-white/10'} rounded-lg px-4 py-3 text-white text-sm resize-none focus:outline-none focus:border-${roleColor}-500 transition-colors custom-scrollbar`}
                />
            </div>

            <div>
                <label className="text-xs text-white/40 mb-2 block">등록된 서류 및 사진 (4장)</label>
                <div className="grid grid-cols-2 gap-3">
                    {imageSlots.map((slot) => (
                        <div 
                            key={slot.id} 
                            className={`group ${ADMIN_PHOTO_FIT_FRAME} transition-all ${slot.src ? 'hover:border-white/30 cursor-pointer' : 'border-dashed border-white/10 bg-white/5 flex flex-col items-center justify-center'}`}
                            onClick={() => slot.src && onImageZoom(slot.src)}
                        >
                            {slot.src ? (
                                <>
                                    <img
                                      src={sharpPhotoUrl(slot.src)}
                                      className={ADMIN_PHOTO_FIT_IMG}
                                      alt={slot.label}
                                      decoding="async"
                                    />
                                    <div className="absolute bottom-0 left-0 z-[1] w-full bg-gradient-to-t from-black/80 to-transparent p-2">
                                        <span className="text-[10px] font-bold text-white">{slot.label}</span>
                                    </div>
                                    <div className="absolute inset-0 z-[1] flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <ZoomIn size={24} className="text-white drop-shadow-lg" />
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center mb-1">
                                        <ImageIcon size={14} className="text-white/20" />
                                    </div>
                                    <span className="text-[10px] text-white/20">{slot.label} 없음</span>
                                </>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default ProfileForm;
