export type ReadingStatus = 'to-read' | 'reading' | 'read';

export interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string;
  genre: string;
  publishedYear?: number;
  status: ReadingStatus;
  rating?: number;
  spicyRating?: number;
  isFavorite?: boolean;
  notes: string;
  coverUrl: string;
  spineColor?: string;
  pageCount?: number;
  createdAt: string;
  updatedAt: string;
}

export const STATUS_LABELS: Record<ReadingStatus, string> = {
  'to-read': 'Da leggere',
  reading: 'In lettura',
  read: 'Letto',
};
