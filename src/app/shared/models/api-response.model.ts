export interface ApiMeta {
  timestamp: string;
  request_id?: string;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  error?: ApiErrorDetail;
  meta: ApiMeta;
}
