import { NextResponse } from 'next/server';
import { getLeaderboard } from '../../../lib/db';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const period = searchParams.get('period') || '7d';
    const limit = Math.min(Number(searchParams.get('limit')) || 25, 200);
    const data = await getLeaderboard(period, limit);
    return NextResponse.json(data, {
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  } catch (e) {
    return NextResponse.json([]);
  }
}
