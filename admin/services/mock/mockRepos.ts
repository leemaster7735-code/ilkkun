
import { MOCK_JOB_POSTINGS, MOCK_SEEKER_PROFILES } from '../mockData/jobData';
import { MOCK_SEEKERS, MOCK_EMPLOYERS, MOCK_MATCHES, CHART_DATA } from '../../components/admin/data/mockAdminData';
import { Job } from '../repositories/jobsRepo';
import { NotificationItem } from '../repositories/notificationsRepo';
import { DashboardStats, StatsRange } from '../repositories/statsRepo';
import { ChatMessage, ChatRoom } from '../repositories/chatRepo';

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

// --- In-Memory Persistence Storage with LocalStorage ---
const STORAGE_KEY_JOBS = 'ilkkun_mock_jobs_v1';
const STORAGE_KEY_SEEKERS = 'ilkkun_mock_seekers_v1';

// Load initial data from LocalStorage or fall back to defaults
const loadData = (key: string, defaultData: any[]) => {
    try {
        const stored = localStorage.getItem(key);
        return stored ? JSON.parse(stored) : defaultData;
    } catch (e) {
        console.error("Failed to load mock data", e);
        return defaultData;
    }
};

const saveData = () => {
    try {
        localStorage.setItem(STORAGE_KEY_JOBS, JSON.stringify(liveJobPostings));
        localStorage.setItem(STORAGE_KEY_SEEKERS, JSON.stringify(liveSeekerProfiles));
    } catch (e) {
        console.error("Failed to save mock data", e);
    }
};

let liveJobPostings = loadData(STORAGE_KEY_JOBS, [...MOCK_JOB_POSTINGS]);
let liveSeekerProfiles = loadData(STORAGE_KEY_SEEKERS, [...MOCK_SEEKER_PROFILES]);

const MOCK_NOTIFICATIONS: NotificationItem[] = [
  { 
    id: 'n1', 
    type: 'MATCH', 
    title: '새로운 매칭 요청', 
    message: '김철수님으로부터 매칭 요청이 왔습니다.', 
    createdAt: new Date().toISOString(), 
    isRead: false 
  },
  { 
    id: 'n2', 
    type: 'STATUS', 
    title: '가입 승인 완료', 
    message: '회원가입 승인이 완료되었습니다. 일꾼 서비스를 이용해보세요!', 
    createdAt: new Date(Date.now() - 3600000).toISOString(), 
    isRead: true 
  },
  { 
    id: 'n3', 
    type: 'NOTICE', 
    title: '시스템 점검 안내', 
    message: '금일 새벽 2시부터 4시까지 시스템 점검이 예정되어 있습니다.', 
    createdAt: new Date(Date.now() - 86400000).toISOString(), 
    isRead: false 
  }
];

/** 샘플 채팅 비사용 — Mock 모드에서도 목록·내역은 비어 있음(실 API 연동 전까지) */
const MOCK_MESSAGES: Record<string, ChatMessage[]> = {};

const MOCK_CHAT_ROOMS: ChatRoom[] = [];

export const chatMockRepo = {
  getChatRooms: async (): Promise<ChatRoom[]> => {
    await delay(300);
    // Sort by timestamp desc
    return [...MOCK_CHAT_ROOMS].sort((a, b) => new Date(b.lastTimestamp).getTime() - new Date(a.lastTimestamp).getTime());
  },
  getMessages: async (roomId: string): Promise<ChatMessage[]> => {
    await delay(300);
    
    // [FIX] 메시지를 불러올 때, 해당 채팅방의 읽지 않음 카운트를 0으로 초기화
    const room = MOCK_CHAT_ROOMS.find(r => r.id === roomId);
    if (room) {
        room.unreadCount = 0;
    }

    return MOCK_MESSAGES[roomId] || [];
  },
  sendMessage: async (roomId: string, message: Partial<ChatMessage>): Promise<ChatMessage> => {
    await delay(200);
    const roomMeta = MOCK_CHAT_ROOMS.find((r) => r.id === roomId);
    if (roomMeta?.sessionClosed) {
      throw new Error('종료된 상담방입니다. 동일 이용자의 새 문의는 새 상담 방에서 진행됩니다.');
    }
    const imgs =
      Array.isArray(message.imageUrls) && message.imageUrls.length > 0
        ? message.imageUrls.filter((u): u is string => typeof u === 'string' && u.length > 0)
        : undefined;
    const newMessage: ChatMessage = {
      id: `m_${Date.now()}`,
      senderId: message.senderId || 'unknown',
      senderName: message.senderName || 'Unknown',
      text: message.text || '',
      imageUrls: imgs?.length ? [...imgs] : undefined,
      timestamp: new Date().toISOString(),
      isAi: !!message.isAi,
    };
    if (!MOCK_MESSAGES[roomId]) MOCK_MESSAGES[roomId] = [];
    MOCK_MESSAGES[roomId].push(newMessage);
    
    // Update Mock Room info
    const roomIndex = MOCK_CHAT_ROOMS.findIndex(r => r.id === roomId);
    if (roomIndex !== -1) {
        const preview =
          (newMessage.text || '').trim() ||
          (newMessage.imageUrls?.length ? `📷${newMessage.imageUrls.length}` : '');
        MOCK_CHAT_ROOMS[roomIndex].lastMessage = preview || '메시지';
        MOCK_CHAT_ROOMS[roomIndex].lastTimestamp = newMessage.timestamp;
        if (newMessage.senderId !== 'admin_01') {
            MOCK_CHAT_ROOMS[roomIndex].unreadCount += 1;
        }
    }

    return newMessage;
  },

  deleteChatRoom: async (roomId: string): Promise<void> => {
    await delay(100);
    const next = MOCK_CHAT_ROOMS.filter((r) => r.id !== roomId);
    MOCK_CHAT_ROOMS.splice(0, MOCK_CHAT_ROOMS.length, ...next);
    delete MOCK_MESSAGES[roomId];
  },

  closeChatSession: async (roomId: string) => {
    await delay(120);
    const idx = MOCK_CHAT_ROOMS.findIndex((r) => r.id === roomId);
    if (idx === -1) return;
    MOCK_CHAT_ROOMS[idx] = { ...MOCK_CHAT_ROOMS[idx], sessionClosed: true };
  },

  isSessionClosed: async (roomId: string) => {
    await delay(0);
    const r = MOCK_CHAT_ROOMS.find((x) => x.id === roomId);
    return !!r?.sessionClosed;
  },

  /** 종료된 방과 동일 이용자의 새 상담 방(빈 대화) */
  createFollowUpChatRoom: async (closedRoomId: string): Promise<ChatRoom> => {
    await delay(150);
    const src = MOCK_CHAT_ROOMS.find((r) => r.id === closedRoomId);
    if (!src) throw new Error('상담 방을 찾을 수 없습니다.');
    const newId = `room_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newRoom: ChatRoom = {
      id: newId,
      userId: src.userId,
      userName: src.userName,
      userRole: src.userRole,
      lastMessage: '새 상담',
      lastTimestamp: new Date().toISOString(),
      unreadCount: 0,
      avatar: src.avatar,
      sessionClosed: false,
    };
    MOCK_CHAT_ROOMS.unshift(newRoom);
    MOCK_MESSAGES[newId] = [];
    return newRoom;
  },
};

export const jobsMockRepo = {
  // context에 따라 구인공고 또는 구직자 프로필 반환 (메모리 변수 사용)
  getJobsList: async (context: string = '구인'): Promise<any[]> => {
    await delay(300); // 딜레이를 살짝 줄여 반응성 개선
    if (context === '구직') {
      return [...liveSeekerProfiles];
    }
    // 구인, 일당 등 기타 context는 Job Postings 반환
    return [...liveJobPostings];
  },
  getJobDetail: async (id: string): Promise<Job> => {
    await delay(200);
    const all = [...liveJobPostings, ...liveSeekerProfiles];
    // 문자열/숫자 비교 안전하게 처리
    return all.find(j => String(j.id) === String(id)) || liveJobPostings[0];
  },
  createJob: async (data: any) => {
    await delay(200);
    const newJob = { ...data };
    if (!newJob.id) newJob.id = Date.now();

    if (newJob.type === 'seeker') {
        liveSeekerProfiles = [newJob, ...liveSeekerProfiles];
    } else {
        liveJobPostings = [newJob, ...liveJobPostings];
    }
    saveData(); // Save to LocalStorage
    console.log('[MockRepo] Job Created & Saved:', newJob); 
    return newJob;
  },
  // Mock Update
  updateJob: async (data: any) => {
    await delay(200);
    if (data.type === 'seeker') {
        liveSeekerProfiles = liveSeekerProfiles.map(j => String(j.id) === String(data.id) ? { ...j, ...data } : j);
    } else {
        liveJobPostings = liveJobPostings.map(j => String(j.id) === String(data.id) ? { ...j, ...data } : j);
    }
    saveData(); // Save to LocalStorage
    return data;
  },
  // Mock Delete
  deleteJob: async (id: string | number) => {
    await delay(200);
    liveSeekerProfiles = liveSeekerProfiles.filter(j => String(j.id) !== String(id));
    liveJobPostings = liveJobPostings.filter(j => String(j.id) !== String(id));
    saveData(); // Save to LocalStorage
    return true;
  }
};

export const matchesMockRepo = {
  getLiveMatches: async () => {
    await delay(600);
    return { seekers: MOCK_SEEKERS, employers: MOCK_EMPLOYERS };
  },
  getCompletedMatches: async () => {
    await delay(400);
    return MOCK_MATCHES;
  }
};

export const usersMockRepo = {
  getMyInfo: async () => {
    await delay(300);
    return { name: '홍길동', role: 'Worker', phone: '010-1234-5678' };
  }
};

export const notificationsMockRepo = {
  getNotifications: async (): Promise<NotificationItem[]> => {
    await delay(300);
    return [...MOCK_NOTIFICATIONS].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  markAsRead: async (id: string) => {
    const note = MOCK_NOTIFICATIONS.find(n => n.id === id);
    if (note) note.isRead = true;
    await delay(200);
  }
};

export const statsMockRepo = {
  getDashboardStats: async (range: StatsRange): Promise<DashboardStats> => {
    await delay(700);
    const multiplier = range === '7d' ? 7 : range === '30d' ? 30 : range === 'all' ? 100 : 1;
    return {
      chartData: CHART_DATA.map(item => ({ ...item, users: item.users * multiplier })),
      summary: {
        totalUsers: 1240 * multiplier,
        newUsers: 24,
        pendingApproval: 5,
        liveMatches: 12,
        unmatched: 2,
        withdrawn: 1,
        unmatchedToday: range === 'today' ? 1 : 0,
        withdrawnToday: range === 'today' ? 1 : 0,
      },
    };
  }
};
