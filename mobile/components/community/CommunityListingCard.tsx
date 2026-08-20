import React from 'react';
import { Rocket, Heart, MessageCircle, Clock } from 'lucide-react';
import { resolveBackendMediaUrl } from '../../services/api/mediaUrl';

// 간단한 시간 포맷팅 함수 (예: "2시간 전")
const calcTimeAgoKR = (isoStr: string) => {
  if (!isoStr) return '방금 전';
  const diff = Date.now() - new Date(isoStr).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 60) return `${Math.max(0, min)}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  return `${Math.floor(hr / 24)}일 전`;
};

interface CommunityListingCardProps {
  item: any;
  onClick?: (item: any) => void;
}

const CommunityListingCard: React.FC<CommunityListingCardProps> = ({ item, onClick }) => {
  if (!item) return null;

  const title = String(item.title || item.message || item.name || '제목 없음').trim();
  const contentPreview = String(item.content || '').trim().replace(/\s+/g, ' ');
  const author = String(item.authorName || item.author || item.businessName || '익명').trim();
  const rawImage = String(item.image || item.images?.storePhoto || '').trim();
  const imageUrl = resolveBackendMediaUrl(rawImage);
  const timeAgo = calcTimeAgoKR(item.createdAt || item.updatedAt || new Date().toISOString());

  // 가상의 댓글/좋아요 수 (DB 필드가 있다면 그것을 사용, 없다면 랜덤이나 0 처리)
  // 커뮤니티 성격상 추후 확장을 고려해 기본값 세팅
  const likeCount = item.likeCount || Math.floor(Math.random() * 50);
  const commentCount = item.commentCount || Math.floor(Math.random() * 20);

  return (
    <div 
      className="community-card" 
      onClick={() => onClick && onClick(item)}
      role="button"
      tabIndex={0}
    >
      <div className="community-header">
        <div className="min-w-0 flex-1">
          <div className="community-title-wrap">
            <h3 className="community-title">{title}</h3>
          </div>
          {contentPreview ? <p className="community-preview">{contentPreview}</p> : null}
        </div>
        
        {/* 우측 로켓 또는 썸네일 이미지 */}
        <div className="community-rocket-box">
          {imageUrl ? (
            <img src={imageUrl} alt="thumbnail" className="community-rocket-img" />
          ) : (
            <Rocket className="community-rocket-icon" />
          )}
        </div>
      </div>

      <div className="community-actions">
        {/* 좋아요 */}
        <div className="community-like">
          <Heart size={16} strokeWidth={2.5} />
          <span>{likeCount}</span>
        </div>
        
        {/* 댓글 */}
        <div className="community-comment">
          <MessageCircle size={16} strokeWidth={2.5} />
          <span>{commentCount}</span>
        </div>

        {/* 메타 정보 (작성자, 시간) */}
        <div className="community-meta">
          <span className="font-semibold">{author}</span>
          <span>·</span>
          <span className="flex items-center gap-1">
            <Clock size={12} /> {timeAgo}
          </span>
        </div>
      </div>
    </div>
  );
};

export default CommunityListingCard;
