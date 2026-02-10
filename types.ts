export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR',
}

export type LearningMode = 'practice' | 'learn';

export interface VolumeData {
  input: number;
  output: number;
}

export interface Suggestion {
  text: string;
  translation: string;
  romanization?: string;
}

export interface TranscriptItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  isComplete: boolean;
  suggestions?: Suggestion[];
  suggestionsStatus?: 'loading' | 'complete' | 'error';
}