import { NextResponse } from 'next/server';
import { getGlobalStats } from '../../../lib/db';

export const revalidate = 10;

export async function GET() {
  try {
    const stats = await getGlobalStats();
    return NextResponse.json(stats, {
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  } catch (e) {
    return NextResponse.json({ total_builders: 0, total_transactions: 0, active_builders_24h: 0, last_processed_block: null });
  }
}
