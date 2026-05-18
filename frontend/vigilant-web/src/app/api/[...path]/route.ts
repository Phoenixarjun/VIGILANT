import { NextRequest, NextResponse } from 'next/server';

const GATEWAY_URL = (process.env.NEXT_PUBLIC_API_GATEWAY_URL || 'http://localhost:8081').replace('localhost', '127.0.0.1');

async function handler(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const targetPath = `/api/${path.join('/')}`;
  const targetUrl = `${GATEWAY_URL}${targetPath}`;

  // Build clean headers — only forward relevant ones to avoid
  // issues with accept-encoding, connection, and other hop-by-hop headers
  const forwardHeaders: Record<string, string> = {
    'Content-Type': request.headers.get('content-type') || 'application/json',
  };

  const authHeader = request.headers.get('authorization');
  if (authHeader) {
    forwardHeaders['Authorization'] = authHeader;
  }

  const tenantHeader = request.headers.get('x-tenant-id');
  if (tenantHeader) {
    forwardHeaders['X-Tenant-Id'] = tenantHeader;
  }

  const fetchOptions: RequestInit = {
    method: request.method,
    headers: forwardHeaders,
  };

  // Forward the request body for non-GET/HEAD methods
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    fetchOptions.body = await request.text();
  }

  try {
    const response = await fetch(targetUrl, fetchOptions);
    const body = await response.text();

    return new NextResponse(body, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/json',
      },
    });
  } catch (error) {
    console.error(`[API Proxy] ${request.method} ${targetUrl} failed:`, error);
    return NextResponse.json(
      { error: 'Gateway unreachable', message: 'Could not connect to the API gateway' },
      { status: 502 }
    );
  }
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const DELETE = handler;
export const PATCH = handler;
