import { NextResponse, type NextRequest } from 'next/server';
import { getCtx } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fileResponse, readFile } from '@/lib/files';

/** A photo or document on a production order, for people who can see that order. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getCtx())) return new NextResponse('Not signed in', { status: 401 });
  const { data: f } = await (await supabaseServer()).from('production_files').select('name, path').eq('id', id).maybeSingle();
  if (!f) return new NextResponse('Not found', { status: 404 });
  const file = await readFile('production', f.path);
  if (!file) return new NextResponse('File not found', { status: 404 });
  return fileResponse(file, f.name, { download: req.nextUrl.searchParams.has('download'), cache: true });
}
