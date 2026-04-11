import { NextResponse } from 'next/server';

import { createApiResponse } from '@/lib/utils';

export async function GET() {
  return NextResponse.json(
    createApiResponse({ status: 'ok', timestamp: new Date().toISOString() }),
    { status: 200 },
  );
}
