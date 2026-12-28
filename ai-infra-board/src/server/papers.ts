import type { Pool } from 'pg';
import { normalizeId, slugPattern } from '../shared/papers';

const fields = 'arxiv_id, slug, title, authors, abstract, arxiv_url, pdf_url, hf_url, tags, tier, upvotes, paper_date::text, recommendation';
const expose = (row: Record<string, unknown>, detail = false) => Object.fromEntries(
  (fields.replace('::text', '') + (detail ? ', body_md' : '')).split(', ').map(key => [key, row[key]])
);
export function paperHandler(db: Pick<Pool, 'query'>) {
  return async (route: string, params: URLSearchParams, reply: (data: unknown, status?: number) => Response) => {
    if (route !== 'papers') {
      let id = route.slice(7);
      if (!slugPattern.test(id)) {
        try { id = normalizeId(id); } catch { return reply({ error: 'Invalid paper id' }, 400); }
      }
      const { rows } = await db.query(`SELECT ${fields}, body_md FROM public.papers WHERE published = true AND (slug=$1 OR arxiv_id=$1)`, [id]);
      return rows.length ? reply({ paper: expose(rows[0], true) }) : reply({ error: 'Paper not found' }, 404);
    }
    const offset = Number(params.get('offset') ?? 0), limit = Number(params.get('limit') ?? 50);
    const tag = params.get('tag')?.trim() || '', q = params.get('q')?.trim() || '';
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 200 || tag.length > 80 || q.length > 200 || (tag + q).includes('\0'))
      return reply({ error: 'Invalid paper filters' }, 400);
    const { rows: [page] } = await db.query(`WITH matches AS (
      SELECT ${fields} FROM public.papers WHERE published = true AND ($1='' OR $1=ANY(tags))
      AND ($2='' OR position(lower($2) in lower(title))>0 OR position(lower($2) in lower(abstract))>0
        OR position(lower($2) in lower(recommendation))>0)
    ) SELECT count(*)::int AS total, ARRAY(SELECT row_to_json(p) FROM
      (SELECT * FROM matches ORDER BY paper_date DESC, arxiv_id DESC LIMIT $3 OFFSET $4) p) AS items FROM matches`, [tag,q,limit,offset]);
    const next = offset + page.items.length;
    return reply({ items: page.items.map((row: Record<string, unknown>) => expose(row)), total: page.total, offset, limit, nextOffset: next < page.total ? next : null });
  };
}
