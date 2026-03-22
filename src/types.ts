export type AnalysisType = 'pros-cons' | 'table' | 'swot';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  createdAt: string;
}

export interface Decision {
  id?: string;
  userId: string;
  title: string;
  context: string;
  analysisType: AnalysisType;
  result: string;
  imageUrl?: string;
  videoUrl?: string;
  createdAt: string;
}
