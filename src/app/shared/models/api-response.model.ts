export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  error_code?: string;
}

export interface ApiErrorInfo {
  code?: string;
  message?: string;
  details?: any;
}

export function extractApiError(err: any): ApiErrorInfo {
  const body = err?.error;
  if (!body || typeof body !== 'object') {
    return { message: err?.message };
  }
  return {
    code: body.error_code ?? body.error?.code,
    message: body.message ?? body.error?.message,
    details: body.data ?? body.error?.details,
  };
}
