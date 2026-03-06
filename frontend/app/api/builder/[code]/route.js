import { NextResponse } from 'next/server';
import { getBuilderProfile } from '../../../../lib/db';

export async function GET(request, { params }) {
  try {
    const { code } = await params;
    const profile = await getBuilderProfile(decodeURIComponent(code));
    if (!profile) {
      return NextResponse.json({ error: 'Builder not found' }, { status: 404 });
    }
    return NextResponse.json(profile, {
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  } catch (e) {
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
