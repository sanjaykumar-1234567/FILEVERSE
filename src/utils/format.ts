import { FileCategory } from '../types/fileverse';

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = parseFloat((bytes / Math.pow(k, i)).toFixed(dm));
  return `${val} ${sizes[i]}`;
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(timestamp);
}

export function getExtension(filename: string): string {
  const parts = filename.split('.');
  if (parts.length < 2) return '';
  return parts[parts.length - 1].toLowerCase();
}

export function inferCategory(filename: string, mimeType: string): FileCategory {
  const ext = getExtension(filename);
  const mime = mimeType.toLowerCase();

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp'].includes(ext)) {
    return 'Image';
  }
  if (['csv', 'xlsx', 'xls', 'ods', 'tsv'].includes(ext) || mime.includes('spreadsheet') || mime.includes('excel')) {
    return 'Spreadsheet';
  }
  if (
    ['ts', 'tsx', 'js', 'jsx', 'py', 'java', 'cpp', 'c', 'rs', 'go', 'html', 'css', 'json', 'yaml', 'yml', 'sql', 'sh'].includes(
      ext
    )
  ) {
    return 'Code';
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || mime.includes('zip') || mime.includes('compressed')) {
    return 'Archive';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(ext)) {
    return 'Audio';
  }
  if (mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv', 'avi'].includes(ext)) {
    return 'Video';
  }
  if (
    ['pdf', 'txt', 'md', 'doc', 'docx', 'rtf', 'odt', 'ppt', 'pptx'].includes(ext) ||
    mime.includes('pdf') ||
    mime.startsWith('text/')
  ) {
    return 'Document';
  }
  return 'Other';
}

export function getCategoryColor(category: FileCategory): string {
  switch (category) {
    case 'Document':
      return '#3478FF';
    case 'Image':
      return '#00E5FF';
    case 'Code':
      return '#8B5CF6';
    case 'Spreadsheet':
      return '#10B981';
    case 'Archive':
      return '#D6B66A';
    case 'Audio':
      return '#F472B6';
    case 'Video':
      return '#FF5263';
    default:
      return '#8E9BB8';
  }
}
