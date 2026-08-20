import { MOCK_JOB_POSTINGS, MOCK_SEEKER_PROFILES } from '../mockData/jobData';
import { isDevOrLegacyAuctionSampleRow } from '../mockData/devAuctionProgressSamples';
import { menuScopedLocalKey } from '../storage/menuScopedStorage';
import { Job } from '../repositories/jobsRepo';
import { DashboardStats, StatsRange } from '../repositories/statsRepo';
import { ChatMessage, ChatRoom } from '../repositories/chatRepo';
import {
  applyPublicJobsOutputPipeline,
  errandMatchHistoryStatusForBackendWrite,
  isErrandCategoryRow,
  jobForPublicApiResponse,
} from '@ilkkun/errand-rules';

/** Mock repo async pacing */
async function delay(ms: number): Promise<void> {
  await new Promise((r) => {
    setTimeout(r, ms);
  });
}

// Mobile-only build: admin-like placeholders to keep repositories self-contained
const MOCK_SEEKERS: any[] = [];
const MOCK_EMPLOYERS: any[] = [];
const MOCK_MATCHES: any[] = [];
const CHART_DATA: any[] = [];


// --- In-Memory Persistence Storage with LocalStorage (?�이지·?�브메뉴�???분리) ---
const LEGACY_STORAGE_KEY_JOBS = 'ilkkun_mock_jobs_v9';
const LEGACY_STORAGE_KEY_SEEKERS = 'ilkkun_mock_seekers_v4';

/** 비어 ?�으�??�거???�역 ???�전 빌드 ?�환) */
function mockStorageKeys(pageLabel: string): { jobs: string; seekers: string } {
  const t = String(pageLabel || '').trim();
  if (!t) {
    return { jobs: LEGACY_STORAGE_KEY_JOBS, seekers: LEGACY_STORAGE_KEY_SEEKERS };
  }
  return {
    jobs: menuScopedLocalKey(t, 'mock_jobs_v9'),
    seekers: menuScopedLocalKey(t, 'mock_seekers_v4'),
  };
}

/** ?�재 메모리�? ?�?�되???�벨(`''` = ?�거???�역) */
let mockPageLabel = '';

/** ?�?�본??기본 ?�플 ?�에 ?�어, 코드???�로 추�????�드(출근?�자 ??가 ??��?�이지 ?�게 ??*/
const mergeSamplesWithStored = (defaultData: any[], parsed: any[]) => {
    const defById = new Map<string, any>(defaultData.map((i) => [String(i?.id), i]));
    const stoById = new Map<string, any>(parsed.map((i) => [String(i?.id), i]));
    const ids = new Set<string>([...defById.keys(), ...stoById.keys()]);
    return Array.from(ids).map((id) => {
        const def = defById.get(id) || {};
        const sto = stoById.get(id);
        if (sto) return { ...def, ...sto };
        return { ...def };
    });
};

const loadData = (key: string, defaultData: any[], kind: 'jobs' | 'seekers') => {
    try {
        const stored = localStorage.getItem(key);
        if (!stored) return defaultData;
        const parsed = JSON.parse(stored);
        if (!Array.isArray(parsed)) return defaultData;

        const merged = mergeSamplesWithStored(defaultData, parsed);
        if (kind === 'jobs') {
            return merged.filter((r) => !isDevOrLegacyAuctionSampleRow(r));
        }
        return merged;
    } catch (e) {
        console.error('Failed to load mock data', e);
        return defaultData;
    }
};

const stripDevAuctionFromJobs = (jobs: any[]) => jobs.filter((j) => !isDevOrLegacyAuctionSampleRow(j));

const saveData = () => {
    liveJobPostings = stripDevAuctionFromJobs(liveJobPostings);
    try {
        const keys = mockStorageKeys(mockPageLabel);
        localStorage.setItem(keys.jobs, JSON.stringify(liveJobPostings));
        localStorage.setItem(keys.seekers, JSON.stringify(liveSeekerProfiles));
    } catch (e) {
        console.error('Failed to save mock data', e);
    }
};

function reloadMockMemoryFromStorage(label: string) {
    const keys = mockStorageKeys(label);
    liveJobPostings = loadData(keys.jobs, [...MOCK_JOB_POSTINGS], 'jobs');
    liveSeekerProfiles = loadData(keys.seekers, [...MOCK_SEEKER_PROFILES], 'seekers');
}

let liveJobPostings = loadData(LEGACY_STORAGE_KEY_JOBS, [...MOCK_JOB_POSTINGS], 'jobs');
let liveSeekerProfiles = loadData(LEGACY_STORAGE_KEY_SEEKERS, [...MOCK_SEEKER_PROFILES], 'seekers');

/**
 * SubPageView `title` ?�이 바�????�출 ???�전 ?�벨 메모리�? ?�?�한 ?????�벨 ?�?�소�?메모리에 ?�립?�다.
 * @param pageLabel �?문자?�이�??�거???�역 ?��? ?�용?�니??
 */
export function syncMockRepoPageScope(pageLabel: string) {
    const next = String(pageLabel ?? '').trim();
    if (next === mockPageLabel) return;
    saveData();
    mockPageLabel = next;
    reloadMockMemoryFromStorage(mockPageLabel);
}

const MOCK_MESSAGES: Record<string, ChatMessage[]> = {
  'room_01': [
    { id: 'm1', senderId: 'admin_01', senderName: '관리자', text: '안녕하세요. 무엇을 도와드릴까요?', timestamp: new Date(Date.now() - 3600000).toISOString(), isAi: false },
    { id: 'm2', senderId: 'user_01', senderName: '홍길동', text: '매칭 확인 관련해 문의드립니다.', timestamp: new Date(Date.now() - 1800000).toISOString(), isAi: false },
    { id: 'm3', senderId: 'user_01', senderName: '홍길동', text: '오류는 모두 해결했습니다.', timestamp: new Date(Date.now() - 1790000).toISOString(), isAi: false },
  ],
  'room_02': [
    { id: 'm2_1', senderId: 'user_02', senderName: '김사장', text: '구인 공고가 등록이 안됩니다.', timestamp: new Date(Date.now() - 7200000).toISOString(), isAi: false },
    { id: 'm2_2', senderId: 'admin_01', senderName: '관리자', text: '어떤 오류 메시지가 나나요?', timestamp: new Date(Date.now() - 7100000).toISOString(), isAi: false },
    { id: 'm2_3', senderId: 'user_02', senderName: '김사장', text: '빨간색으로 필수항목 누락이라고 합니다.', timestamp: new Date(Date.now() - 100000).toISOString(), isAi: false },
  ],
  'room_03': [
    { id: 'm3_1', senderId: 'user_03', senderName: '이영희', text: '탈퇴는 어떻게 하나요?', timestamp: new Date(Date.now() - 500000).toISOString(), isAi: false },
  ]
};

// Mock Chat Rooms Data
const MOCK_CHAT_ROOMS: ChatRoom[] = [
    { 
        id: 'room_02', 
        userId: 'user_02', 
        userName: '김사장', 
        userRole: 'Employer',
        lastMessage: '빨간색으로 필수항목 누락이라고 합니다.', 
        lastTimestamp: new Date(Date.now() - 100000).toISOString(),
        unreadCount: 1,
        avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=100'
    },
    { 
        id: 'room_01', 
        userId: 'user_01', 
        userName: '홍길동', 
        userRole: 'Worker',
        lastMessage: '오류는 모두 해결했습니다.', 
        lastTimestamp: new Date(Date.now() - 1790000).toISOString(),
        unreadCount: 0,
        avatar: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?auto=format&fit=crop&q=80&w=100'
    },
    { 
        id: 'room_03', 
        userId: 'user_03', 
        userName: '이영희', 
        userRole: 'Worker',
        lastMessage: '탈퇴는 어떻게 하나요?', 
        lastTimestamp: new Date(Date.now() - 500000).toISOString(),
        unreadCount: 1,
        avatar: undefined
    },
    {
        id: 'room_04',
        userId: 'user_04',
        userName: '박대표',
        userRole: 'Employer',
        lastMessage: '결제 영수증 발급 부탁드립니다.',
        lastTimestamp: new Date(Date.now() - 86400000).toISOString(),
        unreadCount: 0,
        avatar: undefined
    }
];

export const chatMockRepo = {
  getChatRooms: async (): Promise<ChatRoom[]> => {
    await delay(300);
    // Sort by timestamp desc
    return [...MOCK_CHAT_ROOMS].sort((a, b) => new Date(b.lastTimestamp).getTime() - new Date(a.lastTimestamp).getTime());
  },
  getMessages: async (roomId: string): Promise<ChatMessage[]> => {
    await delay(300);
    
    // [FIX] 메시지를 불러올 때 해당 채팅방의 읽지 않음 카운트를 0으로 초기화
    const room = MOCK_CHAT_ROOMS.find(r => r.id === roomId);
    if (room) {
        room.unreadCount = 0;
    }

    return MOCK_MESSAGES[roomId] || [];
  },
  sendMessage: async (roomId: string, message: Partial<ChatMessage>): Promise<ChatMessage> => {
    await delay(200);
    const newMessage: ChatMessage = {
      id: `m_${Date.now()}`,
      senderId: message.senderId || 'unknown',
      senderName: message.senderName || 'Unknown',
      text: message.text || '',
      timestamp: new Date().toISOString(),
      isAi: !!message.isAi
    };
    if (!MOCK_MESSAGES[roomId]) MOCK_MESSAGES[roomId] = [];
    MOCK_MESSAGES[roomId].push(newMessage);
    
    // Update Mock Room info
    const roomIndex = MOCK_CHAT_ROOMS.findIndex(r => r.id === roomId);
    if (roomIndex !== -1) {
        MOCK_CHAT_ROOMS[roomIndex].lastMessage = newMessage.text;
        MOCK_CHAT_ROOMS[roomIndex].lastTimestamp = newMessage.timestamp;
        if (newMessage.senderId !== 'admin_01') {
            MOCK_CHAT_ROOMS[roomIndex].unreadCount += 1;
        }
    }

    return newMessage;
  }
};

export const jobsMockRepo = {
  /** 매칭?�역: 구인+구직+?��?�???mock ?�체�???번에 (?��??�소 `getJobsFullListForMatchHistory` ?�?? */
  getJobsFullListForMatchHistory: async (): Promise<any[]> => {
    await delay(300);
    const jobs = stripDevAuctionFromJobs([...liveJobPostings, ...liveSeekerProfiles]);
    return applyPublicJobsOutputPipeline(jobs);
  },
  // context???�라 구인공고 ?�는 구직???�로??반환 (메모�?변???�용)
  getJobsList: async (context: string = '구인'): Promise<any[]> => {
    await delay(300); // ?�레?��? ?�짝 줄여 반응??개선
    if (context === '구직') {
      return applyPublicJobsOutputPipeline([...liveSeekerProfiles]);
    }
    const jobs = stripDevAuctionFromJobs(liveJobPostings);
    // 구인·?�당 ?????��?름�? `errandMockRepo` ?�용
    return applyPublicJobsOutputPipeline(jobs.filter((j) => !isErrandCategoryRow(j)));
  },
  getJobDetail: async (id: string): Promise<Job> => {
    await delay(200);
    const all = [...liveJobPostings, ...liveSeekerProfiles];
    // 문자???�자 비교 ?�전?�게 처리
    const found = all.find((j) => String(j.id) === String(id)) || liveJobPostings[0];
    return jobForPublicApiResponse(found) as Job;
  },
  createJob: async (data: any) => {
    await delay(200);
    const newJob = { ...data };
    if (!newJob.id) newJob.id = Date.now();
    const mhWrite = errandMatchHistoryStatusForBackendWrite(newJob);
    if (mhWrite != null) newJob.status = mhWrite;
    else if (!String(newJob.status ?? '').trim()) newJob.status = '?�기중';

    if (newJob.type === 'seeker') {
        liveSeekerProfiles = [newJob, ...liveSeekerProfiles];
    } else {
        liveJobPostings = [newJob, ...liveJobPostings];
    }
    saveData(); // Save to LocalStorage
    console.log('[MockRepo] Job Created & Saved:', newJob);
    return jobForPublicApiResponse(newJob) as any;
  },
  // Mock Update
  updateJob: async (data: any) => {
    await delay(200);
    const mergeWithStatus = (j: any) => {
      if (String(j.id) !== String(data.id)) return j;
      const merged = { ...j, ...data };
      const mw = errandMatchHistoryStatusForBackendWrite(merged);
      if (mw != null) merged.status = mw;
      return merged;
    };
    if (data.type === 'seeker') {
        liveSeekerProfiles = liveSeekerProfiles.map(mergeWithStatus);
    } else {
        liveJobPostings = liveJobPostings.map(mergeWithStatus);
    }
    saveData(); // Save to LocalStorage
    const merged =
      data.type === 'seeker'
        ? liveSeekerProfiles.find((j) => String(j.id) === String(data.id))
        : liveJobPostings.find((j) => String(j.id) === String(data.id));
    return jobForPublicApiResponse(merged || data) as any;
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

const filterMockAuctionRows = (rows: any[]) =>
  rows.filter((r) => String(r?.category || '').trim() === '?�업?�품');

/** ?��?�???`errandRepo` mock */
export const errandMockRepo = {
  getErrandList: async () => {
    const jobs = stripDevAuctionFromJobs(liveJobPostings);
    return applyPublicJobsOutputPipeline(jobs.filter((j) => isErrandCategoryRow(j)));
  },
  getErrandListPage: async (opts?: { page?: number; limit?: number }) => {
    const all = await errandMockRepo.getErrandList();
    const page = Math.max(1, Number(opts?.page) || 1);
    const limit = Math.max(1, Number(opts?.limit) || 20);
    const start = (page - 1) * limit;
    const slice = all.slice(start, start + limit + 1);
    const hasMore = slice.length > limit;
    return {
      items: hasMore ? slice.slice(0, limit) : slice,
      page,
      limit,
      hasMore,
    };
  },
  getErrandDetail: jobsMockRepo.getJobDetail,
  createErrandListing: jobsMockRepo.createJob,
  updateErrandListing: jobsMockRepo.updateJob,
  deleteErrandListing: jobsMockRepo.deleteJob,
  createErrandJob: jobsMockRepo.createJob,
  updateErrandJob: jobsMockRepo.updateJob,
  deleteErrandJob: jobsMockRepo.deleteJob,
};

/** 상품판매 — `auctionRepo` mock (jobs API와 동일 저장소, category 필터만) */
export const auctionMockRepo = {
  getAuctionList: async () => {
    const rows = await jobsMockRepo.getJobsList('구인');
    return filterMockAuctionRows(rows);
  },
  getAuctionDetail: jobsMockRepo.getJobDetail,
  createAuctionListing: jobsMockRepo.createJob,
  updateAuctionListing: jobsMockRepo.updateJob,
  updateAuctionBidState: jobsMockRepo.updateJob,
  deleteAuctionListing: jobsMockRepo.deleteJob,
};

export const matchesMockRepo = {
  requestMatch: async (jobId: string, requesterId: string) => {
    await delay(150);
    return {
      id: `mock_mh_${jobId}_${Date.now()}`,
      jobId,
      requesterId,
      status: 'PENDING' as const,
    };
  },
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
  getApprovalNotifications: async (): Promise<NotificationItem[]> => {
    await delay(200);
    return [];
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
      summary: { totalUsers: 1240 * multiplier, newUsers: 24, pendingApproval: 5, liveMatches: 12, unmatched: 2, withdrawn: 1 }
    };
  }
};
