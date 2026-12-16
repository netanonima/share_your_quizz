export interface Choice {
  id: number;
  choice: string;
  is_correct: boolean;
}

export interface Media {
  id: number;
  filename: string;
  extension: string;
  type: 'image' | 'audio' | 'video' | string;
}

export interface Question {
  id: number;
  question: string;
  media: Media | null;
  choices: Choice[];
  listen_first?: boolean;
  progressive_image?: boolean;
}
