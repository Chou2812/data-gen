import type { ApiResponse } from '@/types';

/**
 * Merge Tailwind class names (lightweight, no clsx/twMerge dependency required
 * for simple use-cases; swap in clsx + tailwind-merge if you need conflict resolution).
 */
export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * Build a standard API success response.
 */
export function createApiResponse<T>(data: T, message?: string): ApiResponse<T> {
  return { data, message, success: true };
}

/**
 * Build a standard API error response.
 */
export function createApiError(message: string, statusCode = 500): Response {
  return Response.json({ message, success: false }, { status: statusCode });
}
