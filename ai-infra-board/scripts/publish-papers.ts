import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { normalizeId, slugPattern } from '../src/shared/papers';

export function prepare(input: Record<string, unknown>) {
  const text = (key: string, fallback = '') => {
    const value = input[key] ?? fallback;
    if (typeof value !== 'string') throw Error(key);
    return value.trim();
  };
  const arxiv_id = normalizeId(text('arxiv_id'));
  const slug = text('slug', arxiv_id);
  if (slug !== arxiv_id && !slugPattern.test(slug)) throw Error('slug');
  const paper_date = text('paper_date');
  if (new Date(paper_date).toISOString().slice(0,10) !== paper_date) throw Error('paper_date');
  const tags = input.tags ?? [], published = input.published ?? true, upvotes = input.upvotes ?? null;
  if (!Array.isArray(tags) || tags.some(t => typeof t !== 'string' || !t.trim() || t.length > 80)) throw Error('tags');
  if (typeof published !== 'boolean') throw Error('published');
  if (upvotes !== null && (typeof upvotes !== 'number' || !Number.isInteger(upvotes) || upvotes < 0 || upvotes > 2147483647)) throw Error('upvotes');
  const title = text('title'), recommendation = text('recommendation'), tier = text('tier','picks');
  if (!title || !recommendation || !['top','picks','extra'].includes(tier)) throw Error('title/recommendation/tier');
  const link = (key: string) => {
    const value = text(key);
    if (value && new URL(value).protocol !== 'https:') throw Error(key);
    return value || null;
  };
  const row = { arxiv_id, slug, title, authors: text('authors'), abstract: text('abstract'),
    arxiv_url: `https://arxiv.org/abs/${arxiv_id}`, pdf_url: link('pdf_url'), hf_url: link('hf_url'),
    tags: [...new Set(tags.map(t => t.trim()))], tier, upvotes, paper_date, recommendation, body_md: text('body_md'), published };
  return { ...row, content_hash: createHash('sha256').update(JSON.stringify(row)).digest('hex') };
}

async function main() {
  const {values} = parseArgs({ options: { file: {type:'string'}, 'dry-run': {type:'boolean'}, migrate: {type:'boolean'}, help: {type:'boolean'} } });
  if (values.help || !values.file) {
    console.log('publish:papers --file papers.json [--dry-run] [--migrate]\n{"papers":[{"arxiv_id":"2611.10611","title":"Example","paper_date":"2026-11-12","recommendation":"公开理由"}]}\nOptional: slug, authors (string), abstract, pdf_url, hf_url, tags (string[]), tier (top/picks/extra), upvotes, body_md, published (false to withdraw full record)');
    if (!values.help) process.exitCode = 1;
    return;
  }
  const {papers} = JSON.parse(await readFile(values.file,'utf8'));
  if (!Array.isArray(papers)) throw Error('Expected {papers: [...]}');
  const rows = new Map<string, ReturnType<typeof prepare>>();
  let errors = 0;
  papers.forEach((item, index) => {
    try { const row = prepare(item); rows.set(row.arxiv_id, row); }
    catch (error) { errors++; console.error(index + 1, (error as Error).message); }
  });
  console.log({ upserts: rows.size, duplicates: papers.length - rows.size - errors, errors });
  if (errors) throw Error('Invalid papers');
  if (values['dry-run']) return;
  const connectionString = process.env.POCKET_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw Error('Missing POCKET_DATABASE_URL or DATABASE_URL');
  const client = new pg.Client({connectionString});
  await client.connect();
  try {
    await client.query('BEGIN');
    if (values.migrate) await client.query(await readFile(new URL('../db/papers-schema.sql', import.meta.url),'utf8'));
    for (const row of rows.values()) {
      const columns = Object.keys(row);
      await client.query(`INSERT INTO public.papers (${columns.join()}) VALUES (${columns.map((_,i)=>`$${i+1}`).join()})
        ON CONFLICT (arxiv_id) DO UPDATE SET ${columns.slice(1).map(k=>`${k}=excluded.${k}`).join()}, updated_at=now()
        WHERE papers.content_hash IS DISTINCT FROM excluded.content_hash`, Object.values(row));
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { await client.end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => {
  console.error(error.message); process.exitCode = 1;
});
