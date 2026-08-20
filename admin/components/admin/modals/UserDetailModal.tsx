
import React, { useState } from 'react';
import { X, Handshake, HardHat, Briefcase, Edit, Trash2, Save, Zap, ZoomIn, User, XCircle, MapPin, Lock, ShieldCheck, Link as LinkIcon, Smartphone, Calendar, FileText, Hash } from 'lucide-react';
import { MockUser } from '../types';
import { adminConfirm, adminAlert } from '../../../utils/adminDialog';
import JobLocationMap from '../../common/map/JobLocationMap';
import { ADMIN_THEME, AdminThemeType } from '../styles/adminTheme';
import { AdminAction, hasAdminPermission } from '../../../services/auth/authGuard';
import { AdminGrade } from '../../../types';
import { ADMIN_PHOTO_FIT_IMG } from '../utils/adminPhotoClasses';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';

interface UserDetailModalProps {
    user: MockUser;
    onClose: () => void;
    onDelete: (id: string) => void;
    adminGrade: AdminGrade; 
}

// --- Futuristic Data Card Component ---
const FuturisticDataCard = ({ 
    data, 
    roleColor, 
    title, 
    icon: Icon,
    isEditing,
    onEditChange,
    onImageZoom
}: { 
    data: MockUser, 
    roleColor: string, 
    title: string, 
    icon: any,
    isEditing: boolean,
    onEditChange: (field: keyof MockUser, value: string) => void,
    onImageZoom: (src: string) => void
}) => {
    // Helper for input styling
    const inputClass = `w-full bg-transparent border-b ${isEditing ? `border-${roleColor}-500/50 text-white` : 'border-transparent text-white/80'} focus:outline-none focus:border-${roleColor}-500 text-sm py-1 transition-all`;
    const memberNoLabel = data.role === 'Worker' ? '개인회원번호' : '기업회원번호';

    return (
        <div className={`relative p-6 rounded-3xl bg-slate-900/60 border border-${roleColor}-500/20 shadow-[0_0_30px_rgba(0,0,0,0.3)] backdrop-blur-xl overflow-hidden group h-full flex flex-col`}>
            {/* Background Deco */}
            <div className={`absolute top-0 right-0 w-32 h-32 bg-${roleColor}-500/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none`}></div>
            <div className={`absolute bottom-0 left-0 w-24 h-24 bg-${roleColor}-500/5 rounded-full blur-2xl translate-y-1/2 -translate-x-1/2 pointer-events-none`}></div>

            {/* Header */}
            <div className="flex items-center gap-3 mb-6 relative z-10 border-b border-white/5 pb-4">
                <div className={`w-10 h-10 rounded-xl bg-${roleColor}-500/10 border border-${roleColor}-500/30 flex items-center justify-center shadow-[0_0_15px_rgba(0,0,0,0.3)]`}>
                    <Icon size={20} className={`text-${roleColor}-400`} />
                </div>
                <div>
                    <h3 className={`text-sm font-bold text-${roleColor}-400 uppercase tracking-widest`}>{title}</h3>
                    <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-white/40">{data.id}</span>
                        <div className={`px-1.5 py-0.5 rounded text-[9px] font-bold border bg-${roleColor}-500/10 border-${roleColor}-500/20 text-${roleColor}-300`}>
                            {data.status}
                        </div>
                    </div>
                </div>
            </div>

            {/* Content Grid */}
            <div className="flex-1 space-y-6 relative z-10 overflow-y-auto custom-scrollbar pr-2">
                {/* Main Info */}
                <div className="grid grid-cols-1 gap-4">
                    {/* [추가] 회원번호 필드 */}
                    <div className="space-y-1">
                        <label className="text-[10px] text-white/30 font-bold uppercase flex items-center gap-1.5">
                            <Hash size={10} /> {memberNoLabel}
                        </label>
                        <input 
                            disabled 
                            value={data.memberNo || '미발급'} 
                            className={`text-sm tracking-wide ${inputClass} text-white/60 bg-white/5 px-2 rounded-md border-none`}
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="text-[10px] text-white/30 font-bold uppercase flex items-center gap-1.5">
                            <User size={10} /> 성명 / 상호명
                        </label>
                        <input 
                            disabled={!isEditing} 
                            value={data.name || ''} 
                            onChange={(e) => onEditChange('name', e.target.value)}
                            className={`text-lg font-bold ${inputClass} bg-white/5 px-3 rounded-lg border-none`}
                        />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-[10px] text-white/30 font-bold uppercase flex items-center gap-1.5">
                                <Smartphone size={10} /> 연락처
                            </label>
                            <input 
                                disabled={!isEditing} 
                                value={data.phone || ''} 
                                onChange={(e) => onEditChange('phone', e.target.value)}
                                className={`text-cyan-300 ${inputClass}`}
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] text-white/30 font-bold uppercase flex items-center gap-1.5">
                                <Calendar size={10} /> 등록일시
                            </label>
                            <div className="text-sm text-white/60 py-1">{data.date ? new Date(data.date).toLocaleDateString() : '-'}</div>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <label className="text-[10px] text-white/30 font-bold uppercase flex items-center gap-1.5">
                            <MapPin size={10} /> 주소 (활동지역)
                        </label>
                        <input 
                            disabled={!isEditing} 
                            value={data.address || ''} 
                            onChange={(e) => onEditChange('address', e.target.value)}
                            className={inputClass}
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="text-[10px] text-white/30 font-bold uppercase flex items-center gap-1.5">
                            <FileText size={10} /> 소개글
                        </label>
                        <textarea 
                            disabled={!isEditing} 
                            value={data.introduction || ''} 
                            onChange={(e) => onEditChange('introduction', e.target.value)}
                            className={`w-full bg-black/20 rounded-xl p-3 text-xs text-white/80 leading-relaxed resize-none border ${isEditing ? `border-${roleColor}-500/30` : 'border-white/5'} focus:outline-none h-24`}
                        />
                    </div>
                </div>

                {/* Images Grid */}
                <div>
                    <label className="text-[10px] text-white/30 font-bold uppercase flex items-center gap-1.5 mb-2">
                        <LinkIcon size={10} /> 첨부 서류
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                        <div 
                            className={`relative aspect-square rounded-xl overflow-hidden border border-white/10 group cursor-pointer bg-black/40`}
                            onClick={() => data.image && onImageZoom(data.image)}
                        >
                            {data.image ? (
                                <img
                                  src={sharpPhotoUrl(data.image)}
                                  alt="Profile"
                                  className={`${ADMIN_PHOTO_FIT_IMG} transition-opacity duration-300 group-hover:opacity-95`}
                                  decoding="async"
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-white/20"><User size={24}/></div>
                            )}
                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <ZoomIn size={20} className="text-white" />
                            </div>
                            <div className="absolute bottom-0 left-0 right-0 z-[1] bg-black/60 p-1 text-[9px] text-center text-white/70 backdrop-blur-sm">대표 사진</div>
                        </div>
                        {data.images?.license && (
                            <div 
                                className="relative aspect-square rounded-xl overflow-hidden border border-white/10 group cursor-pointer bg-black/40"
                                onClick={() => onImageZoom(data.images!.license!)}
                            >
                                <img
                                  src={sharpPhotoUrl(data.images.license)}
                                  alt="License"
                                  className={`${ADMIN_PHOTO_FIT_IMG} transition-opacity duration-300 group-hover:opacity-95`}
                                  decoding="async"
                                />
                                <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <ZoomIn size={20} className="text-white" />
                                </div>
                                <div className="absolute bottom-0 left-0 right-0 bg-black/60 p-1 text-[9px] text-center text-white/70 backdrop-blur-sm">면허/자격증</div>
                            </div>
                        )}
                        {/* More slots can be added here */}
                    </div>
                </div>
            </div>
        </div>
    );
};

const UserDetailModal: React.FC<UserDetailModalProps> = ({ user, onClose, onDelete, adminGrade }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState<MockUser>({...user});
    const [targetData, setTargetData] = useState<MockUser | undefined>(user.target ? {...user.target} : undefined);
    const [zoomedImage, setZoomedImage] = useState<string | null>(null);
    
    // 권한 확인 유틸
    const canEdit = hasAdminPermission(adminGrade, AdminAction.EDIT);
    const canDelete = hasAdminPermission(adminGrade, AdminAction.DELETE);

    const isCompleted = user.status === '매칭완료';
    const isWorker = user.role === 'Worker';
    
    // Theme Colors
    const primaryColor: AdminThemeType = isCompleted ? 'emerald' : (isWorker ? 'cyan' : 'purple');
    const pTheme = ADMIN_THEME[primaryColor];
    
    const accentColor = isWorker ? 'cyan' : 'purple';
    const targetAccentColor = isWorker ? 'purple' : 'cyan';
    
    const hasTarget = !!targetData;

    const handleSave = async () => { setIsEditing(false); await adminAlert('양측 정보가 수정되었습니다.', 'success'); };
    
    const handleDeleteClick = async () => {
        if (await adminConfirm('정말 삭제 하시겠습니까?')) {
            onDelete(user.id);
        }
    };

    const handleEditChange = (isTarget: boolean, field: keyof MockUser, value: string) => {
        if (isTarget) {
            setTargetData(prev => prev ? ({ ...prev, [field]: value }) : undefined);
        } else {
            setEditData(prev => ({ ...prev, [field]: value }));
        }
    };

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 backdrop-blur-md animate-[fadeIn_0.2s_ease-out]" onClick={onClose}>
            {zoomedImage && (
                <div className="fixed inset-0 z-[10000] bg-black/95 flex items-center justify-center animate-[zoomIn_0.2s_ease-out] cursor-zoom-out p-4" onClick={(e) => { e.stopPropagation(); setZoomedImage(null); }}>
                    <img src={zoomedImage} alt="Zoomed" className="max-w-full max-h-full object-contain rounded-xl shadow-[0_0_50px_rgba(255,255,255,0.1)]" />
                    <button className="absolute top-8 right-8 text-white/50 hover:text-white transition-colors"><X size={32} /></button>
                </div>
            )}

            <div className={`w-full max-w-7xl h-[90vh] bg-[#1b1f24] border ${pTheme.border} rounded-[2rem] shadow-[8px_12px_28px_rgba(0,0,0,0.55),-4px_-4px_16px_rgba(255,255,255,0.04)] relative flex flex-col overflow-hidden ring-1 ring-white/10`} onClick={e => e.stopPropagation()}>
                
                {/* Header Bar */}
                <div className="h-20 bg-slate-950/80 backdrop-blur-xl border-b border-white/5 flex justify-between items-center px-8 shrink-0 relative overflow-hidden">
                     <div className={`absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-${primaryColor === 'emerald' ? 'emerald' : (primaryColor === 'cyan' ? 'cyan' : 'purple')}-500/50 to-transparent`}></div>
                     
                     <div className="flex items-center gap-5 relative z-10">
                        <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br from-white/5 to-white/0 border border-white/10 flex items-center justify-center shadow-inner`}>
                            {isCompleted ? <Handshake size={24} className="text-emerald-400" /> : (isWorker ? <HardHat size={24} className="text-cyan-400" /> : <Briefcase size={24} className="text-purple-400" />)}
                        </div>
                        <div>
                            <div className="flex items-center gap-3">
                                <h2 className="text-2xl font-black text-white tracking-tight uppercase font-['Gugi']">
                                    {isCompleted ? '매칭 완료 (COMPLETED)' : '매칭 상세 정보'}
                                </h2>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${isCompleted ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-slate-800 border-white/10 text-white/50'}`}>
                                    {user.status}
                                </span>
                            </div>
                            <p className="text-xs text-white/30 tracking-wider mt-0.5">ID: {user.id} • SESSION: {new Date().getTime().toString().slice(-8)}</p>
                        </div>
                     </div>

                     <div className="flex gap-3 items-center">
                        {!canEdit && <div className="flex items-center gap-1 text-[10px] text-white/30 mr-2 border border-white/10 px-2 py-1 rounded bg-white/5"><Lock size={10}/> 읽기 전용</div>}
                        
                        {canEdit && (
                            isEditing ? (
                                <button onClick={handleSave} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] active:scale-95"><Save size={14} /> 변경사항 저장</button>
                            ) : (
                                <button onClick={() => setIsEditing(true)} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-[0_0_20px_rgba(37,99,235,0.3)] active:scale-95"><Edit size={14} /> 수정 모드</button>
                            )
                        )}
                        
                        {canDelete && (
                            <button 
                                onClick={handleDeleteClick} 
                                className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-xs font-bold hover:bg-red-500/20 hover:border-red-500/50 transition-all shadow-[0_0_20px_rgba(239,68,68,0.1)] active:scale-95"
                            >
                                <Trash2 size={14} /> 삭제
                            </button>
                        )}
                        
                        <div className="w-[1px] h-8 bg-white/10 mx-2"></div>
                        <button onClick={onClose} className="p-2.5 rounded-full bg-white/5 hover:bg-white/10 hover:text-white text-white/50 transition-colors border border-white/5"><X size={20} /></button>
                     </div>
                </div>

                {/* Main Content Area */}
                <div className="flex-1 flex overflow-hidden relative">
                    {/* Grid Background */}
                    <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none"></div>

                    {/* Left Panel: Registrant */}
                    <div className="flex-1 p-6 min-w-0 border-r border-white/5 bg-gradient-to-b from-transparent to-slate-900/50">
                        <FuturisticDataCard 
                            data={editData} 
                            roleColor={accentColor} 
                            title={`등록자 (${editData.role === 'Worker' ? '개인' : '기업'})`} 
                            icon={User} 
                            isEditing={isEditing}
                            onEditChange={(f, v) => handleEditChange(false, f, v)}
                            onImageZoom={setZoomedImage}
                        />
                    </div>

                    {/* Middle Map Section (If Address Exists) */}
                    <div className="w-[280px] p-6 flex flex-col gap-4 border-r border-white/5 bg-black/20 shrink-0">
                        <div className="text-[10px] font-bold text-white/40 uppercase tracking-widest text-center mb-1">위치 정보 (Location)</div>
                        <div className="w-full h-48 rounded-2xl overflow-hidden border border-white/10 relative group">
                            {editData.address ? (
                                <JobLocationMap address={editData.address} height="100%" />
                            ) : (
                                <div className="w-full h-full bg-slate-900 flex items-center justify-center text-white/20 text-xs">주소 정보 없음</div>
                            )}
                        </div>
                        {hasTarget && targetData?.address && (
                            <div className="w-full h-48 rounded-2xl overflow-hidden border border-white/10 relative group">
                                <JobLocationMap address={targetData.address} height="100%" />
                            </div>
                        )}
                        <div className="flex-1 rounded-2xl bg-white/5 border border-white/5 p-4 flex flex-col items-center justify-center text-center">
                            <ShieldCheck size={24} className="text-emerald-500/50 mb-2" />
                            <p className="text-[10px] text-white/30 leading-relaxed">
                                양측 모두 신원 인증이<br/>완료되었습니다.
                            </p>
                        </div>
                    </div>

                    {/* Right Panel: Target (Applicant) */}
                    <div className="flex-1 p-6 min-w-0 bg-gradient-to-b from-transparent to-slate-900/50 relative">
                        {hasTarget && targetData ? (
                             <FuturisticDataCard 
                                data={targetData} 
                                roleColor={targetAccentColor} 
                                title={`신청자 / 대상자 (${targetData.role === 'Worker' ? '개인' : '기업'})`} 
                                icon={Zap} 
                                isEditing={isEditing}
                                onEditChange={(f, v) => handleEditChange(true, f, v)}
                                onImageZoom={setZoomedImage}
                            />
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-white/20 border-2 border-dashed border-white/5 rounded-3xl bg-white/[0.01]">
                                <XCircle size={48} className="mb-4 opacity-30" />
                                <p className="text-lg font-bold tracking-widest opacity-50">매칭 대상 없음</p>
                                <p className="text-xs text-white/30 mt-2">현재 신청자를 기다리고 있습니다.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default UserDetailModal;
