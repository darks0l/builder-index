import { NextResponse } from 'next/server';
import { listBuilders } from '../../../lib/db';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const result = await listBuilders({
      page: Number(searchParams.get('page')) || 1,
      pageSize: Math.min(Number(searchParams.get('pageSize')) || 100, 200),
      sort: searchParams.get('sort') || 'tx_count',
      order: searchParams.get('order') || 'desc',
      search: searchParams.get('search') || '',
      category: searchParams.get('category') || '',
    });
    return NextResponse.json(result, {
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  } catch (e) {
    return NextResponse.json({ items: [], total: 0 });
  }
}
