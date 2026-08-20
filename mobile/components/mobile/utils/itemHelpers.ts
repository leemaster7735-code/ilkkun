
/**
 * 다양한 데이터 객체에서 고유 식별자(ID)를 안전하게 추출합니다.
 * 우선순위: id > jobId > no > postId > _id
 */
export const getItemId = (item: any): string | number | undefined => {
  if (!item) return undefined;
  // 명시적인 0은 유효한 ID로 취급
  if (item.id !== undefined && item.id !== null) return item.id;
  if (item.jobId !== undefined && item.jobId !== null) return item.jobId;
  if (item.no !== undefined && item.no !== null) return item.no;
  if (item.postId !== undefined && item.postId !== null) return item.postId;
  if (item._id !== undefined && item._id !== null) return item._id;
  
  return undefined;
};
