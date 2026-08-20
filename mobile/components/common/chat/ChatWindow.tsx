
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { User, Bot, Info, X } from 'lucide-react';
import MobilePremiumBackButton from '../../mobile/common/MobilePremiumBackButton';
import MobileChatComposerBar from '../../mobile/common/MobileChatComposerBar';
import { useChatComposerChrome } from '../../../hooks/useChatComposerChrome';
import { useChatService, useLocalTradeRoomChat } from '../../../services/chat/chatService';
import type { ChatMessage } from '../../../services/repositories/chatRepo';
import { markTradeRoomRead } from '../../../services/menuIsolation/aggregateMenuTradeChat';
import { takePhotoBase64 } from '../../../services/camera/cameraService';
import './matchChatMessages.css';

interface ChatWindowProps {
  roomId: string;
  currentUser: { id: string; name: string };
  onClose?: () => void;
  className?: string;
  title?: string;
  isSupportMode?: boolean;
  onMessageSent?: () => void;
  matchMode?: boolean;
  sendDisplayPrefix?: string;
  /** 설정 시 매칭 대화가 제목 채팅(Trade) 로컬 방과 동일 저장소를 씀 */
  jobMatchTradeRoomKey?: string | null;
  /** 상위 화면에서 헤더를 그릴 때 내장 헤더 숨김 */
  hideHeader?: boolean;
  /** 구직 매칭확정대기 등: 이모티콘 팔레트·그리드 확장 */
  extendedMatchEmojiPicker?: boolean;
  /** Trade 방: 첫 메시지 전송 직전에 호출(방 미개설 시 목록에 안 뜨게) */
  onEnsureTradeRoom?: () => void;
  /** 매칭 풀스크린 — 테두리·이중 프레임 제거(카카오톡 스타일) */
  bareMatchLayout?: boolean;
  /** 매칭채팅방 — 다크·골드 프리미엄 하단 입력바 */
  premiumMatchComposer?: boolean;
  /** Trade 방 읽음 처리 후 목록 배지 갱신 */
  onTradeRoomRead?: () => void;
  /** Trade 로컬 방 발신 id·이름(판매자 owner:listingId 등) */
  tradeOutboundSenderId?: string;
  tradeOutboundSenderName?: string;
  /** 설정 시 Trade append 대신 호출(운영관리자 v2 등) */
  onTradeSendOverride?: (text: string, imageDataUrl?: string) => Promise<void>;
  /** true면 입력·전송 비활성(상담 종료 등) */
  composerDisabled?: boolean;
  onComposerFocus?: () => void;
  onComposerBlur?: () => void;
  onComposerInputChange?: (text: string) => void;
}

const MATCH_READ_KEY = (roomId: string) => `ilkkun_match_chat_read_${roomId}`;

function dedupeEmojiPreservingOrder(emojis: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of emojis) {
    if (seen.has(e)) continue;
    seen.add(e);
    out.push(e);
  }
  return out;
}

/** 거래·매칭 메시지 패널과 동일 출처의 추가 이모지(병합 후 중복 제거) */
const MATCH_CHAT_PANEL_EMOJIS: string[] = [
  '😀', '😃', '😄', '😁', '😅', '😂', '🤣', '🙂', '😊', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶',
  '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '😎', '🤓', '🧐',
  '😕', '😟', '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬',
  '👍', '👎', '👌', '🤌', '✌️', '🤞', '🤟', '🤘', '🤙', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '💪', '🦾', '💅', '🤳', '💯', '🔥', '✨', '⭐', '🌟', '💫', '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '❣️',
  '🎉', '🎊', '🎁', '🏆', '🥇', '🥈', '🥉', '⚡', '☀️', '🌙', '☁️', '⛈️', '🌈', '☕', '🍀', '🐶', '🐱', '🐻', '🦊', '🐸', '🐵', '🙈', '🙉', '🙊',
  '🦄', '🐲', '🐳', '🦋', '🐝', '🐧', '🦆', '🐙', '🦑', '🐬', '🦖', '🐢', '🐍', '🦎', '🐭', '🐹', '🐰', '🦁', '🐯', '🐮', '🐷', '🐽', '🐔', '🐣', '🦅', '🦉', '🦇',
  '🌺', '🌸', '💐', '🌷', '🥀', '🌻', '🌼', '🌹', '🪷', '🌿', '🍃', '🪴', '🌴', '🌵',
  '🍕', '🍔', '🍟', '🌭', '🍿', '🧁', '🍰', '🎂', '🍫', '🍬', '🍭', '🍪', '🍩', '🍜', '🍱', '🍣', '🍙', '🥟', '🍺', '🍻', '🥂', '🍾', '🧃', '🥤', '🍵',
  '🚗', '🚕', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🚜', '✈️', '🛫', '🚀', '🛸', '⛵', '🚢', '🚲', '🛵', '🏠', '🏢', '🗼', '🌉',
  '🎵', '🎶', '🎼', '🎹', '🎸', '🥁', '🎤', '🎧', '🎬', '📷', '📸', '🎮', '🕹️', '🎯', '🎲', '🃏', '🀄', '♠️', '♥️', '♦️', '♣️',
  '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏓', '🏸', '🥊', '🏋️', '🤸', '⛷️', '🏂', '🏄', '🏊', '🚴',
  '💎', '👑', '💍', '🔔', '📌', '📎', '✏️', '📝', '💼', '🛒', '💡', '🔦', '🔋', '🔑', '🧸', '🎀', '🧧', '🪙',
  '🇰🇷', '🇺🇸', '🇯🇵', '🇨🇳', '🇻🇳', '🇹🇭', '🇬🇧', '🇫🇷', '🇩🇪', '🇮🇹', '🇪🇸', '🇧🇷', '🇦🇺', '🇨🇦', '🇲🇽', '🇮🇳',
  '0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟', '✅', '❌', '❓', '❗', '‼️', '⁉️', '⭕', '🅾️',
];

async function compressImageFile(file: File, maxW = 1200, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxW) {
          height = Math.round((height * maxW) / width);
          width = maxW;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('canvas'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('image'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** 매칭 채팅용 무료(시스템·유니코드) 이모티콘 — 외부 유료 스티커 없음 */
const FREE_MATCH_EMOJIS: string[] = dedupeEmojiPreservingOrder([
  // 얼굴·감정
  '😀', '😃', '😄', '😁', '😅', '😂', '🤣', '🙂', '🙃', '😉', '😊', '😇', '🥰',
  '😍', '🤩', '😘', '😗', '☺️', '😚', '😋', '😛', '😜', '🤪', '🤗', '🤭', '🤫',
  '🤔', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤',
  '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵', '🤯', '😮',
  '😮‍💨', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱',
  '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈', '👿',
  // 손·몸
  '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙',
  '👈', '👉', '👆', '👇', '☝️', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌',
  '👐', '🤲', '🤝', '🙏', '💪', '🦾', '🦿', '🦵', '🦶', '👂', '🦻', '👃', '🧠',
  // 하트·기분
  '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❤️‍🔥', '💕', '💞',
  '💓', '💗', '💖', '💘', '💝', '💟', '♥️', '💋', '💌', '💐', '🌹', '🥀', '🌷',
  // 자연·날씨
  '☀️', '🌤️', '⛅', '🌥️', '☁️', '🌧️', '⛈️', '🌩️', '🌨️', '❄️', '☃️', '⛄', '🌬️',
  '💨', '🌪️', '🌈', '☔', '💧', '🔥', '✨', '⭐', '🌟', '💫', '🌙', '🌛', '🌜',
  '🌕', '🌸', '🌺', '🌻', '🌼', '🌷', '🍀', '🌿', '🍃', '🌲', '🌴', '🌵', '🍄',
  // 동물
  '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷',
  '🐸', '🐵', '🙈', '🙉', '🙊', '🐔', '🐧', '🐦', '🐤', '🦆', '🦅', '🦉', '🐺',
  '🐗', '🐴', '🦄', '🐝', '🐛', '🦋', '🐌', '🐞', '🐜', '🦗', '🕷️', '🦂', '🐢',
  '🐍', '🦎', '🐙', '🦑', '🦐', '🦞', '🦀', '🐡', '🐠', '🐟', '🐬', '🐳', '🐋',
  // 음식·음료
  '🍇', '🍈', '🍉', '🍊', '🍋', '🍌', '🍍', '🥭', '🍎', '🍏', '🍐', '🍑', '🍒',
  '🍓', '🫐', '🥝', '🍅', '🥥', '🥑', '🍆', '🥔', '🥕', '🌽', '🌶️', '🫑', '🥒',
  '🥬', '🥦', '🧄', '🧅', '🍄', '🥜', '🌰', '🍞', '🥐', '🥖', '🫓', '🥨', '🥯',
  '🥞', '🧇', '🧀', '🍖', '🍗', '🥩', '🥓', '🍔', '🍟', '🍕', '🌭', '🥪', '🌮',
  '🌯', '🫔', '🥙', '🧆', '🥚', '🍳', '🥘', '🍲', '🫕', '🥣', '🥗', '🍿', '🧈',
  '🧂', '🥫', '🍱', '🍘', '🍙', '🍚', '🍛', '🍜', '🍝', '🍠', '🍢', '🍣', '🍤',
  '🍥', '🥮', '🍡', '🥟', '🥠', '🥡', '🍦', '🍧', '🍨',
  '🍩', '🍪', '🎂', '🍰', '🧁', '🥧', '🍫', '🍬', '🍭', '🍮', '🍯', '🍼', '🥛',
  '☕', '🫖', '🍵', '🍶', '🍾', '🍷', '🍸', '🍹', '🍺', '🍻', '🥂', '🥃', '🥤',
  // 활동·스포츠
  '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱', '🪀', '🏓', '🏸',
  '🏒', '🏑', '🥍', '🏏', '🥅', '⛳', '🪁', '🏹', '🎣', '🤿', '🥊', '🥋', '🎽',
  '🛹', '🛼', '🛷', '⛸️', '🥌', '🎿', '⛷️', '🏂', '🏋️', '🤸', '🤺', '⛹️',
  '🤾', '🏌️', '🏇', '🧘', '🏄', '🏊', '🚴', '🏃', '🚶', '💃', '🕺', '👯', '🧗',
  // 여행·장소
  '🚗', '🚕', '🚙', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🚐', '🛻', '🚚', '🚛',
  '🚜', '🛵', '🏍️', '🛺', '🚲', '🛴', '🚏', '🛣️', '🛤️', '⛽', '🚨', '🚥', '🚦',
  '🛑', '🚧', '⚓', '⛵', '🛶', '🚤', '🛳️', '⛴️', '🛥️', '🚢', '✈️', '🛫', '🛬',
  '🪂', '💺', '🚁', '🚟', '🚠', '🚡', '🛰️', '🚀', '🛸', '🌍', '🌎', '🌏', '🌐',
  '🗺️', '🧭', '🏔️', '⛰️', '🌋', '🗻', '🏕️', '🏖️', '🏜️', '🏝️', '🏞️', '🏟️', '🏛️',
  '🏗️', '🧱', '🏘️', '🏚️', '🏠', '🏡', '🏢', '🏣', '🏤', '🏥', '🏦', '🏨', '🏩',
  '🏪', '🏫', '🏬', '🏭', '🏯', '🏰', '🗼', '🗽', '⛪', '🕌', '🛕', '⛩️', '🕍',
  // 물건·기호
  '⌚', '📱', '💻', '⌨️', '🖥️', '🖨️', '🖱️', '🖲️', '💽', '💾', '💿', '📀', '📼',
  '📷', '📸', '📹', '🎥', '📽️', '🎞️', '📞', '☎️', '📟', '📠', '📺', '📻', '🎙️',
  '🎚️', '🎛️', '⏱️', '⏲️', '⏰', '🕰️', '⌛', '⏳', '📡', '🔋', '🔌', '💡',
  '🔦', '🕯️', '🧯', '🛢️', '💸', '💵', '💴', '💶', '💷', '💰', '💳', '💎', '⚖️',
  '🛠️', '🔨', '⚒️', '🔧', '🔩', '⚙️', '⛓️', '🧲', '🔫', '💣', '🧨',
  '🔪', '🏺', '🗿', '🎁', '🎈', '🎏', '🎀', '🎊', '🎉', '🎎', '🏮', '🎐', '🧧',
  // 음악·예술
  '🎵', '🎶', '🎼', '🎹', '🥁', '🎷', '🎺', '🎸', '🪕', '🎻', '🎤', '🎧', '📯',
  '🎬', '🎭', '🖼️', '🎨', '🧩', '♟️', '🎯', '🎲', '🎮', '🕹️', '🎰', '🧸', '🖍️',
  // 기타 자주 쓰는 것
  '👀', '👅', '👄', '🧑', '👤', '👥', '👶', '🧒', '👦', '👧', '🧑‍🤝‍🧑', '👫', '👬',
  '👭', '💼', '📎', '📌', '📍', '✏️', '✒️', '🖊️', '🖋️', '📝', '💬', '💭', '🗯️',
  '❗', '❕', '❓', '❔', '‼️', '⁉️', '🔅', '🔆', '〽️', '⚠️', '🚸', '🔱', '⚜️',
  '✅', '☑️', '✔️', '❌', '❎', '➕', '➖', '➗', '✖️', '💯', '🔟', '🔢', '#️⃣', '*️⃣',
  '0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔠', '🔡', '🔤',
  '🆗', '🆒', '🆕', '🆙', '💤', '🌀', '♻️', '✳️', '❇️', '〰️', '➰', '➿', '©️',
  ...MATCH_CHAT_PANEL_EMOJIS,
]);

function norm(s: unknown) {
  return String(s ?? '').trim();
}

/** 전송 시 붙는 `[표시이름] ` 접두사는 작성자 줄에 이미 나오므로 본문에서는 숨김 */
function messageBodyForDisplay(text: string) {
  return String(text ?? '').replace(/^\[[^\]]+\]\s*/, '');
}

/** 이모티콘은 테두리 박스 밖(첫 줄)에만 두고, 박스 안에는 글자만 둠 */
function splitEmojiLineAndPlainText(text: string): { emojiLine: string; plain: string } {
  const t = String(text ?? '');
  if (!t) return { emojiLine: '', plain: '' };

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    let emojiLine = '';
    let plain = '';
    for (const { segment } of seg.segment(t)) {
      if (/^\s+$/.test(segment)) {
        plain += segment;
        continue;
      }
      if (/\p{Extended_Pictographic}/u.test(segment)) {
        emojiLine += segment;
      } else {
        plain += segment;
      }
    }
    return {
      emojiLine: emojiLine.trim(),
      plain: plain.replace(/\s+/g, ' ').trim(),
    };
  }

  const chain = /\p{Extended_Pictographic}(?:\u200D\p{Extended_Pictographic})*\uFE0F?/gu;
  const emojiLine = [...t.matchAll(chain)].map((m) => m[0]).join('');
  const plain = t.replace(chain, ' ').replace(/\s+/g, ' ').trim();
  return { emojiLine, plain };
}

function graphemesForDisplay(str: string): string[] {
  if (!str) return [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str),
      (x) => x.segment,
    );
  }
  return [str];
}

/** 오전/오후 + 12시간제 (예: 오전 9:05, 오후 3:30) */
function formatTimeKorean(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  let h = d.getHours();
  const min = d.getMinutes();
  const ap = h >= 12 ? '오후' : '오전';
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return `${ap} ${h12}:${String(min).padStart(2, '0')}`;
}

const ChatWindow: React.FC<ChatWindowProps> = ({
  roomId,
  currentUser,
  onClose,
  className = '',
  title = '일꾼 고객지원 센터',
  isSupportMode = true,
  onMessageSent,
  matchMode = false,
  sendDisplayPrefix,
  jobMatchTradeRoomKey = null,
  hideHeader = false,
  extendedMatchEmojiPicker = false,
  onEnsureTradeRoom,
  bareMatchLayout = false,
  premiumMatchComposer = false,
  onTradeRoomRead,
  tradeOutboundSenderId,
  tradeOutboundSenderName,
  onTradeSendOverride,
  composerDisabled = false,
  onComposerFocus,
  onComposerBlur,
  onComposerInputChange,
}) => {
  const useTradeSync = !!(matchMode && jobMatchTradeRoomKey);
  /** bareMatchLayout+matchMode 이면 premium UI 강제(구버전 번들·prop 누락 대비) */
  const matchPremiumUi = !!(bareMatchLayout && matchMode) || premiumMatchComposer;
  const outboundSenderId = String(tradeOutboundSenderId || currentUser.id);
  const matchEmojiPalette = useMemo(
    () =>
      extendedMatchEmojiPicker
        ? dedupeEmojiPreservingOrder([
              ...FREE_MATCH_EMOJIS,
              '🫠',
              '🥹',
              '🫡',
              '🫶',
              '🫰',
              '🫳',
              '🫴',
              '🪿',
              '🪽',
              '🪼',
              '🪻',
              '🪷',
              '🪸',
              '🪹',
              '🪺',
              '🫎',
              '🫏',
              '🫛',
              '🫚',
              '🫙',
              '🫘',
              '🫗',
              '🫖',
              '🫕',
              '🫔',
              '🫓',
              '🫒',
              '🫑',
              '🫐',
              '🫎',
              '🪾',
              '🪣',
              '🪤',
              '🪥',
              '🪦',
              '🪧',
              '🪨',
              '🪩',
              '🪪',
              '🪫',
              '🪬',
              '🪭',
              '🪮',
              '🪯',
              '🫜',
              '🫝',
              '🫞',
              '🫟',
              '🫠',
              '🫢',
              '🫣',
              '🫤',
              '🫥',
              '🫦',
              '🫧',
              '🫨',
              '🫩',
              '🫪',
              '🫫',
              '🫬',
              '🫭',
              '🫮',
              '🫯',
              '🫱',
              '🫲',
              '🫳',
              '🫴',
              '🫵',
              '🫶',
              '🫷',
              '🫸',
              '🫹',
              '🫺',
              '🫻',
              '🫼',
              '🫽',
              '🫾',
              '🫿',
              '🩰',
              '🩱',
              '🩲',
              '🩳',
              '🩴',
              '🩵',
              '🩶',
              '🩷',
              '🩸',
              '🩹',
              '🩺',
              '🩻',
              '🩼',
              '🪀',
              '🪁',
              '🪂',
              '🪃',
              '🪄',
              '🪅',
              '🪆',
              '🪇',
              '🪈',
              '🪉',
              '🪊',
              '🪋',
              '🪌',
              '🪍',
              '🪎',
              '🪏',
              '🪐',
              '🪑',
              '🪒',
              '🪓',
              '🪔',
              '🪕',
              '🪖',
              '🪗',
              '🪘',
              '🪙',
              '🪚',
              '🪛',
              '🪜',
              '🪝',
              '🪞',
              '🪟',
              '🪠',
              '🪡',
              '🪢',
              '🪣',
              '🪤',
              '🪥',
              '🪦',
              '🪧',
              '🪨',
              '🪩',
              '🪪',
              '🪫',
              '🪬',
              '🪭',
              '🪮',
              '🪯',
              '🪰',
              '🪱',
              '🪲',
              '🪳',
              '🪴',
              '🪵',
              '🪶',
              '🪷',
              '🪸',
              '🪹',
              '🪺',
              '🪻',
              '🪼',
              '🪽',
              '🪾',
              '🪿',
          ])
        : FREE_MATCH_EMOJIS,
    [extendedMatchEmojiPicker],
  );
  const { messages: repoMessages, sendMessage: repoSendMessage } = useChatService(roomId, currentUser, {
    disableAi: matchMode,
    enabled: !useTradeSync,
  });
  const tradeChat = useLocalTradeRoomChat(useTradeSync ? jobMatchTradeRoomKey : null, currentUser, {
    outboundSenderId: tradeOutboundSenderId,
    outboundSenderName: tradeOutboundSenderName,
  });
  const messages = useTradeSync ? tradeChat.messages : repoMessages;
  const sendMessage = useTradeSync ? tradeChat.sendMessage : repoSendMessage;
  const readStorageRoomId = useTradeSync && jobMatchTradeRoomKey ? jobMatchTradeRoomKey : roomId;
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const programmaticScrollRef = useRef(false);
  /** 상대 안읽음이 있을 때: 스크롤(또는 짧은 목록 한 화면 노출) 전에는 읽음 처리 금지 — IO가 열자마자 읽음 처리되는 것 방지 */
  const readReceiptUpdateAllowedRef = useRef(false);
  const hasUnreadFromOtherRef = useRef(false);
  const [lastReadTime, setLastReadTime] = useState(0);
  const voiceIntervalRef = useRef<number | null>(null);
  const voiceDelayRef = useRef<number | null>(null);
  const composerChrome = useChatComposerChrome(true);

  useEffect(() => {
    readReceiptUpdateAllowedRef.current = false;
  }, [readStorageRoomId]);

  useEffect(() => {
    const raw = sessionStorage.getItem(MATCH_READ_KEY(readStorageRoomId));
    if (raw) setLastReadTime(parseInt(raw, 10) || 0);
    else setLastReadTime(0);
  }, [readStorageRoomId]);

  const isOwnMessage = useCallback(
    (m: ChatMessage) => {
      if (m.isAi) return false;
      if (String(m.senderId) === String(outboundSenderId)) return true;
      if (String(m.senderId) === String(currentUser.id)) return true;
      const outName = norm(tradeOutboundSenderName || currentUser.name);
      if (outName && norm(m.senderName) === outName) return true;
      return false;
    },
    [currentUser.id, outboundSenderId, tradeOutboundSenderName, currentUser.name],
  );

  /** 상대 메시지: 매칭 채팅에서는 헤더 상대명(title)과 senderName 일치도 인정(단일 기기 테스트·API 불일치 보완) */
  const isCounterpartMessage = useCallback(
    (m: ChatMessage) => {
      if (m.isAi) return false;
      if (matchMode && norm(title) && norm(m.senderName) === norm(title)) return true;
      return !isOwnMessage(m);
    },
    [matchMode, title, isOwnMessage],
  );

  const isMessageUnreadFromOther = useCallback(
    (m: ChatMessage) => {
      if (!matchMode) return false;
      if (!isCounterpartMessage(m)) return false;
      const t = new Date(m.timestamp).getTime();
      return t > lastReadTime;
    },
    [matchMode, isCounterpartMessage, lastReadTime],
  );

  const hasUnreadFromOther = useMemo(() => {
    if (!matchMode) return false;
    return messages.some((m) => isMessageUnreadFromOther(m));
  }, [matchMode, messages, isMessageUnreadFromOther]);

  useEffect(() => {
    hasUnreadFromOtherRef.current = hasUnreadFromOther;
  }, [hasUnreadFromOther]);

  /** 새 상대 메시지가 읽음 시각보다 뒤면, 다시 스크롤(또는 짧은 목록 규칙) 전까지 읽음 처리하지 않음 */
  useEffect(() => {
    if (!matchMode || messages.length === 0) return;
    let maxPartnerT = 0;
    for (const m of messages) {
      if (!isCounterpartMessage(m)) continue;
      const t = new Date(m.timestamp).getTime();
      if (t > maxPartnerT) maxPartnerT = t;
    }
    if (maxPartnerT > lastReadTime) readReceiptUpdateAllowedRef.current = false;
  }, [matchMode, messages, lastReadTime, isCounterpartMessage]);

  const markReadToLatest = useCallback(() => {
    if (messages.length === 0) return;
    let maxT = 0;
    for (const m of messages) {
      const t = new Date(m.timestamp).getTime();
      if (t > maxT) maxT = t;
    }
    if (maxT <= lastReadTime) return;

    sessionStorage.setItem(MATCH_READ_KEY(readStorageRoomId), String(maxT));
    setLastReadTime(maxT);
    if (useTradeSync && jobMatchTradeRoomKey && currentUser.id) {
      markTradeRoomRead(jobMatchTradeRoomKey, currentUser.id);
      onTradeRoomRead?.();
    }
  }, [messages, readStorageRoomId, useTradeSync, jobMatchTradeRoomKey, currentUser.id, onTradeRoomRead, lastReadTime]);

  const tryMarkReadNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !matchMode) return;
    if (programmaticScrollRef.current) return;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (gap >= 96) return;
    if (hasUnreadFromOther && !readReceiptUpdateAllowedRef.current) return;
    markReadToLatest();
  }, [matchMode, markReadToLatest, hasUnreadFromOther]);

  /** 방 진입·메시지 갱신 시 기본은 마지막 메시지. 사용자가 위로 올린 뒤에만 유지 */
  const userScrolledAwayRef = useRef(false);
  const lastScrollRoomRef = useRef(readStorageRoomId);
  useEffect(() => {
    if (lastScrollRoomRef.current !== readStorageRoomId) {
      lastScrollRoomRef.current = readStorageRoomId;
      userScrolledAwayRef.current = false;
    }
  }, [readStorageRoomId]);

  const onMessagesScroll = useCallback(() => {
    readReceiptUpdateAllowedRef.current = true;
    const el = scrollRef.current;
    if (el && matchMode && !programmaticScrollRef.current) {
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      userScrolledAwayRef.current = gap >= 96;
    }
    tryMarkReadNearBottom();
  }, [tryMarkReadNearBottom, matchMode]);

  /** 스크롤 없이 전체가 한 화면이면 곧바로 “봄”으로 간주해 읽음 처리 허용 */
  useEffect(() => {
    if (!matchMode || messages.length === 0) return;
    const el = scrollRef.current;
    if (!el) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (el.scrollHeight <= el.clientHeight + 48) {
          readReceiptUpdateAllowedRef.current = true;
          tryMarkReadNearBottom();
        }
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [matchMode, messages.length, tryMarkReadNearBottom]);

  useEffect(() => {
    const root = scrollRef.current;
    const sentinel = bottomSentinelRef.current;
    if (!matchMode || !root || !sentinel) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio >= 0.25) {
            if (programmaticScrollRef.current) continue;
            if (hasUnreadFromOtherRef.current && !readReceiptUpdateAllowedRef.current) continue;
            markReadToLatest();
          }
        }
      },
      { root, rootMargin: '0px 0px 48px 0px', threshold: [0, 0.25, 0.5, 1] },
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [matchMode, markReadToLatest, messages.length]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (matchMode && userScrolledAwayRef.current) {
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (gap >= 96) return;
      userScrolledAwayRef.current = false;
    }
    programmaticScrollRef.current = true;
    const stickBottom = () => {
      el.scrollTop = el.scrollHeight;
    };
    stickBottom();
    requestAnimationFrame(() => {
      stickBottom();
      requestAnimationFrame(() => {
        stickBottom();
        programmaticScrollRef.current = false;
        if (!matchMode) tryMarkReadNearBottom();
      });
    });
  }, [messages, matchMode, lastReadTime, isMessageUnreadFromOther, tryMarkReadNearBottom, readStorageRoomId]);

  const onMessagesTouchEnd = useCallback(() => {
    readReceiptUpdateAllowedRef.current = true;
    tryMarkReadNearBottom();
  }, [tryMarkReadNearBottom]);

  useEffect(() => {
    if (!matchMode) return;
    if (voiceDelayRef.current) {
      window.clearTimeout(voiceDelayRef.current);
      voiceDelayRef.current = null;
    }
    if (voiceIntervalRef.current) {
      window.clearInterval(voiceIntervalRef.current);
      voiceIntervalRef.current = null;
    }
    if (!hasUnreadFromOther) {
      window.speechSynthesis?.cancel();
      return;
    }
    const threeMin = 3 * 60 * 1000;
    voiceDelayRef.current = window.setTimeout(() => {
      void import('../../../services/notification/pushService').then((m) => {
        // 해당 채팅방 보는 중이면 suppress — 방 밖·백그라운드만 재알림
        m.notifyUnreadMessageReminder(`chatwindow:${readStorageRoomId}`, {
          roomKey: jobMatchTradeRoomKey || readStorageRoomId,
        });
      });
    }, threeMin);
    return () => {
      if (voiceDelayRef.current) {
        window.clearTimeout(voiceDelayRef.current);
        voiceDelayRef.current = null;
      }
      if (voiceIntervalRef.current) {
        window.clearInterval(voiceIntervalRef.current);
        voiceIntervalRef.current = null;
      }
    };
  }, [matchMode, hasUnreadFromOther, readStorageRoomId]);

  useEffect(() => {
    return () => {
      if (voiceDelayRef.current) window.clearTimeout(voiceDelayRef.current);
      if (voiceIntervalRef.current) window.clearInterval(voiceIntervalRef.current);
    };
  }, []);

  const handleSend = async () => {
    const raw = inputText.trim();
    if ((!raw && !pendingImage) || isSending) return;
    setIsSending(true);
    let body = '';
    if (matchMode && sendDisplayPrefix) {
      if (raw && pendingImage) body = `[${sendDisplayPrefix}] ${raw}`;
      else if (raw) body = `[${sendDisplayPrefix}] ${raw}`;
      else if (pendingImage) body = `[${sendDisplayPrefix}] [사진]`;
    } else {
      body = raw || (pendingImage ? '[사진]' : '');
    }
    try {
      if (useTradeSync) {
        /** Trade 매칭 방: 입력란에 글자 1자 이상 있을 때만 목록에 방 개설 */
        if (raw.length > 0) onEnsureTradeRoom?.();
        if (onTradeSendOverride) {
          await onTradeSendOverride(body, pendingImage || undefined);
        } else {
          await sendMessage(body, pendingImage || undefined);
        }
      } else {
        await sendMessage(body);
      }
      if (onMessageSent) onMessageSent();
      setInputText('');
      setPendingImage(null);
      setShowEmojiPicker(false);
      composerChrome.afterMessageSent();
    } finally {
      setIsSending(false);
    }
  };

  const onPickMatchImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 12 * 1024 * 1024) return;
    try {
      const dataUrl = await compressImageFile(file);
      setPendingImage(dataUrl);
    } catch {
      /* ignore */
    }
  };

  const handleTakePhoto = useCallback(async () => {
    const dataUrl = await takePhotoBase64();
    if (dataUrl) {
      setPendingImage(dataUrl);
    }
  }, []);

  const insertEmoji = useCallback((emoji: string) => {
    setInputText((t) => t + emoji);
    inputRef.current?.focus();
  }, []);

  /** 노치·펀치홀 아래로 제목이 오도록 safe-area + 추가 여백 */
  const headerStyle: React.CSSProperties = {
    paddingTop: 'max(3.5rem, calc(env(safe-area-inset-top, 0px) + 1.25rem))',
  };

  const shellClass = bareMatchLayout
    ? `ilkkun-match-chat-shell flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
        matchPremiumUi ? 'bg-[#0f1218]' : 'bg-white'
      } ${className}`
    : `flex min-h-0 min-w-0 flex-col overflow-hidden border border-white/[0.08] bg-[#1a1c1e] shadow-2xl ${className}`;
  const shellStyle = bareMatchLayout
    ? undefined
    : {
        backgroundImage:
          'radial-gradient(ellipse 120% 80% at 50% -20%, rgba(45,212,191,0.12), transparent 50%), radial-gradient(ellipse 80% 50% at 100% 50%, rgba(99,102,241,0.08), transparent 45%), linear-gradient(180deg, #0a0f1a 0%, #070b14 40%, #050810 100%)',
      };

  return (
    <div className={shellClass} style={shellStyle}>
      {!composerChrome.chromeHidden && !hideHeader ? (
      <header
        className="shrink-0 border-b border-white/[0.07] bg-black/25 px-4 pb-3 backdrop-blur-xl"
        style={headerStyle}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {onClose && (
              <MobilePremiumBackButton onClick={onClose} className="-ml-0.5" />
            )}
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-lg ${
                isSupportMode
                  ? 'border-cyan-400/25 bg-gradient-to-br from-cyan-500/25 to-slate-900/80 text-cyan-300'
                  : 'border-violet-400/25 bg-gradient-to-br from-violet-500/20 to-slate-900/80 text-violet-200'
              }`}
            >
              {isSupportMode ? <Bot size={20} strokeWidth={2} /> : <User size={20} strokeWidth={2} />}
            </div>
            <div className="min-w-0 flex-1 py-0.5">
              <div className="flex min-w-0 items-center gap-2">
                <h4 className="truncate text-[15px] font-semibold tracking-tight text-white/95">{title}</h4>
                {matchMode && hasUnreadFromOther && (
                  <span
                    className="flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-rose-500 to-rose-700 px-1.5 text-[11px] font-black text-white shadow-[0_2px_12px_rgba(244,63,94,0.45)]"
                    aria-label="읽지 않은 메시지"
                  >
                    1
                  </span>
                )}
              </div>
              <p
                className={`mt-0.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-wide ${
                  isSupportMode ? 'text-emerald-400/90' : 'text-white/45'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${isSupportMode ? 'animate-pulse bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]' : 'bg-white/35'}`}
                />
                {matchMode ? '매칭 상대와의 대화' : isSupportMode ? '실시간 상담' : '채팅'}
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-full bg-white/[0.06] p-2.5 text-white/45 transition-colors hover:bg-white/10 hover:text-white/90"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </header>
      ) : null}

      <div
        className={`flex min-h-0 min-w-0 flex-1 flex-col ${bareMatchLayout ? 'px-0 pb-0 pt-0' : `px-3 pb-3 ${hideHeader ? 'pt-2' : 'pt-1'}`}`}
      >
        <div className={bareMatchLayout ? 'flex min-h-0 flex-1 flex-col' : 'ilkkun-map-frame min-h-0 flex-1'}>
          <div
            className={
              bareMatchLayout
                ? 'flex min-h-0 flex-1 flex-col'
                : 'ilkkun-double-frame-inner flex min-h-0 flex-1 flex-col overflow-hidden bg-black/30'
            }
          >
          <div
            ref={scrollRef}
            onScroll={onMessagesScroll}
            onTouchEnd={onMessagesTouchEnd}
            className={
              bareMatchLayout
                ? `ilkkun-match-chat-scroll custom-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 ${
                    matchPremiumUi ? 'bg-[#1a1c1e]' : 'bg-[#1a1c1e]'
                  }`
                : 'custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-5'
            }
          >
        {messages.length === 0 && (
          <div className="py-12" aria-hidden />
        )}
        {messages.map((msg) => {
          const isMe = isOwnMessage(msg);
          const showUnreadOne =
            matchMode && isMessageUnreadFromOther(msg) && !bareMatchLayout;
          const timeKr = formatTimeKorean(msg.timestamp);

          const authorLabel = msg.isAi
            ? norm(msg.senderName) || 'AI'
            : isMe
              ? norm(currentUser.name) || '나'
              : norm(msg.senderName) || '상대';

          const isAdminMessage = String(msg.senderId) === 'admin_inbox';
          const attachUrl = !msg.isAi && matchMode && msg.imageDataUrl ? msg.imageDataUrl : undefined;
          const bodyText = messageBodyForDisplay(msg.text);
          const { emojiLine, plain: plainAfterEmoji } = splitEmojiLineAndPlainText(bodyText);
          const hidePlainWhenPhotoOnly =
            !!attachUrl && (!plainAfterEmoji || plainAfterEmoji === '[사진]');

          if (msg.isAi) {
            return (
              <div key={msg.id} className="flex w-full justify-center animate-[fadeIn_0.35s_ease-out]">
                <div className="w-full max-w-[min(100%,22rem)]">
                  <div className="mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <Bot size={13} className="shrink-0 text-cyan-400/90" />
                    <span className="text-[11px] font-bold text-cyan-300/95">{authorLabel}</span>
                    <span className="text-[10px] font-medium text-white/45">{timeKr}</span>
                  </div>
                  {emojiLine ? (
                    <div
                      className="mb-2 flex w-full flex-wrap justify-center gap-x-1.5 gap-y-1"
                      role="img"
                      aria-label="이모티콘"
                    >
                      {graphemesForDisplay(emojiLine).map((g, i) => (
                        <span key={i} className="text-[28px] leading-none">
                          {g}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {plainAfterEmoji ? (
                    <div className="rounded-xl border-2 border-cyan-500/45 bg-slate-950/50 px-3.5 py-3">
                      <p className="text-[14px] leading-relaxed text-cyan-50/95">{plainAfterEmoji}</p>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              className={`ilkkun-match-msg-row flex w-full ${isMe ? 'justify-end' : 'justify-start'} animate-[fadeIn_0.35s_ease-out]`}
            >
              <div
                className={`flex w-full max-w-[min(100%,22rem)] flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`mb-2 flex w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 ${
                    isMe ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {showUnreadOne ? (
                    <span
                      className="flex h-6 min-w-[1.5rem] shrink-0 items-center justify-center rounded border-2 border-rose-400/60 bg-rose-600/90 text-xs font-black text-white"
                      aria-label="읽지 않음"
                    >
                      1
                    </span>
                  ) : null}
                  <span
                    className={`text-[11px] font-bold ${
                      matchPremiumUi
                        ? isMe
                          ? 'text-amber-200/90'
                          : isAdminMessage
                            ? 'text-[#B8860B]'
                            : 'text-white/85'
                        : bareMatchLayout
                          ? isMe
                            ? 'text-[#3d3500]'
                            : isAdminMessage
                              ? 'text-[#B8860B]'
                              : 'text-[#191919]'
                          : isMe
                            ? 'text-teal-300/95'
                            : isAdminMessage
                              ? 'text-[#B8860B]'
                              : 'text-white/85'
                    }`}
                  >
                    {authorLabel}
                  </span>
                  <span
                    className={`text-[10px] font-medium ${
                      matchPremiumUi
                        ? 'text-white/40'
                        : bareMatchLayout
                          ? 'text-slate-500'
                          : 'text-white/45'
                    }`}
                  >
                    {timeKr}
                  </span>
                </div>
                {attachUrl ? (
                  <div className={`mb-1.5 w-full max-w-full ${isMe ? 'ml-auto flex justify-end' : ''}`}>
                    <img
                      src={attachUrl}
                      alt=""
                      className={`max-h-52 max-w-[min(100%,16rem)] rounded-xl object-contain ${
                        bareMatchLayout
                          ? 'border border-slate-200 bg-slate-50'
                          : 'border border-white/15 bg-black/40'
                      }`}
                      loading="lazy"
                    />
                  </div>
                ) : null}
                {emojiLine ? (
                  <div
                    className={`mb-1.5 flex w-full max-w-full flex-wrap gap-x-1.5 gap-y-1 ${
                      isMe ? 'ml-auto justify-end' : 'justify-start'
                    }`}
                    role="img"
                    aria-label="이모티콘"
                  >
                    {graphemesForDisplay(emojiLine).map((g, i) => (
                      <span key={i} className="text-[28px] leading-none">
                        {g}
                      </span>
                    ))}
                  </div>
                ) : null}
                {plainAfterEmoji && !hidePlainWhenPhotoOnly ? (
                  <div
                    className={
                      bareMatchLayout && matchPremiumUi
                        ? `ilkkun-match-bubble ${isMe ? 'ilkkun-match-bubble--me' : isAdminMessage ? 'ilkkun-match-bubble--peer ilkkun-match-bubble--admin' : 'ilkkun-match-bubble--peer'}`
                        : `max-w-[78%] px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap break-words ${
                            isMe
                              ? 'ml-auto rounded-2xl rounded-tr-sm bg-[#ffeb33] text-[#191919] shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                              : isAdminMessage
                                ? 'rounded-2xl rounded-tl-sm bg-[#2a2c2e] text-[#B8860B] shadow-[0_1px_2px_rgba(0,0,0,0.2)]'
                                : 'rounded-2xl rounded-tl-sm bg-[#2a2c2e] text-[#e6e6e6] shadow-[0_1px_2px_rgba(0,0,0,0.2)]'
                          }`
                    }
                  >
                    {plainAfterEmoji}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
        <div ref={bottomSentinelRef} className="h-4 w-full shrink-0" aria-hidden />
          </div>
          </div>
        </div>
      </div>

      {!composerDisabled ? (
        <div className="relative z-20 mt-auto shrink-0">
          {matchMode ? (
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPickMatchImage} />
          ) : null}
          <MobileChatComposerBar
            className="relative z-20"
            flatBar={!!bareMatchLayout}
            disableSafeAreaPadding={!!bareMatchLayout}
            value={inputText}
            onChange={(v) => {
              setInputText(v);
              onComposerInputChange?.(v);
            }}
            onSend={() => void handleSend()}
            sending={isSending}
            placeholder="메시지 입력…"
            inputRef={inputRef}
            onFocus={() => {
              composerChrome.onComposerFocus();
              onComposerFocus?.();
            }}
            onBlur={() => {
              composerChrome.onComposerBlur();
              onComposerBlur?.();
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              if ((e.nativeEvent as unknown as { isComposing?: boolean }).isComposing) return;
              e.preventDefault();
              void handleSend();
            }}
            showEmoji={matchMode}
            emojiActive={showEmojiPicker}
            onToggleEmoji={() => setShowEmojiPicker((v) => !v)}
            showPhoto={matchMode}
            onPickPhoto={() => fileRef.current?.click()}
            onTakePhoto={handleTakePhoto}
            pendingImage={matchMode ? pendingImage : null}
            onClearPendingImage={() => setPendingImage(null)}
            childrenAbove={
              matchMode && showEmojiPicker ? (
                <div
                  className={`mx-2 mb-1 mt-2 overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-2 custom-scrollbar ${
                    extendedMatchEmojiPicker ? 'max-h-[min(56vh,26rem)]' : 'max-h-[min(46vh,20rem)]'
                  }`}
                  role="listbox"
                  aria-label="무료 이모티콘"
                >
                  <p className="mb-2 px-1 text-[10px] font-semibold tracking-wide text-slate-400">
                    무료 이모티콘{extendedMatchEmojiPicker ? ' · 확장' : ''}
                  </p>
                  <div
                    className={`grid gap-0.5 sm:gap-1 ${
                      extendedMatchEmojiPicker ? 'grid-cols-8 sm:grid-cols-10' : 'grid-cols-7 sm:grid-cols-9'
                    }`}
                  >
                    {matchEmojiPalette.map((emoji, index) => (
                      <button
                        key={`match-emoji-${index}`}
                        type="button"
                        onClick={() => insertEmoji(emoji)}
                        className="flex h-9 w-full items-center justify-center rounded-lg text-[20px] leading-none transition-colors hover:bg-slate-800 active:scale-95 sm:h-11 sm:text-[22px]"
                        aria-label="이모티콘 넣기"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null
            }
          />
          {matchMode && sendDisplayPrefix && !bareMatchLayout ? (
            <p className="relative z-20 bg-[#0f1419] px-3 pb-2 text-center text-[10px] font-medium tracking-wide text-slate-500">
              전송 데이터에는 <span className="text-cyan-400/80">[{sendDisplayPrefix}]</span> 구분이 붙고, 말풍선에는 본문만 표시됩니다
            </p>
          ) : null}
          {isSupportMode && !bareMatchLayout ? (
            <p className="relative z-20 flex items-center justify-center gap-1.5 bg-[#0f1419] px-3 pb-2 text-[9px] italic text-slate-500">
              <Info size={10} /> AI가 상담을 보조합니다
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export default ChatWindow;
