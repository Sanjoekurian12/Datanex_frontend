export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface StatMetric {
  id: string;
  label: string;
  value: number;
  delta: string;
  trend: 'up' | 'down' | 'neutral';
  icon: string;
  accent: 'indigo' | 'cyan' | 'emerald' | 'amber' | 'violet' | 'rose';
}

export interface ActivityItem {
  id: string;
  actor: string;
  actorRole: string;
  action: string;
  target: string;
  timestamp: string;
  tone: StatusTone;
}

export interface VelocityPoint {
  label: string;
  annotated: number;
  reviewed: number;
}
