export const REQUIRED_LEGACY_COLUMNS = [
  'Id',
  'question_no',
  'Stage_No',
  'choice_one',
  'choice_two',
  'choice_three',
  'choice_four',
  'actual_answer',
  'asked_flag',
  'point',
  'url_question',
  'url_answer',
  'category',
  'url_picture'
] as const

export const DEFAULT_EPISODE_ROOT = 'C:\\LeyuTune\\Episodes'
export const QUESTIONS_TABLE_NAME = 'questions'
export const ARCHIVE_TABLE_NAME = 'questions_archive'

export const SUPPORTED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'] as const
export const SUPPORTED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'] as const

export const MEDIA_PATH_FIELDS = ['url_question', 'url_answer', 'url_picture'] as const

export const APP_STEPS = [
  { id: 'select-zip', label: 'Select Zip' },
  { id: 'validate', label: 'Validate Package' },
  { id: 'extract', label: 'Choose Extraction Folder' },
  { id: 'mysql', label: 'MySQL Connection' },
  { id: 'db-load', label: 'Existing DB Load' },
  { id: 'preview', label: 'Import Preview' },
  { id: 'confirm', label: 'Confirm Archive + Clear + Import' },
  { id: 'result', label: 'Result' },
  { id: 'archive-history', label: 'Archive History' }
] as const

export type StepId = (typeof APP_STEPS)[number]['id']
export type StepStatus = 'pending' | 'complete' | 'error'
