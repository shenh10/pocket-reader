import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare } from './publish-papers';
import { paperHandler } from '../src/server/papers';
import { createReaderHandler, type ReaderStore } from '../src/server/public-api';

const input = { arxiv_id:'2611.10611', title:'Example', recommendation:'公开', paper_date:'2026-11-12' };
test('paper identity and hash', () => {
  const row = prepare(input);
  assert.deepEqual(prepare({...input,arxiv_id:'https://arxiv.org/pdf/2611.10611v3.pdf',privateNote:'secret'}), row);
  assert.notEqual(prepare({...input,published:false}).content_hash,row.content_hash);
  assert.throws(()=>prepare({...input,arxiv_id:'bad'}));
});
test('public paper projection, filters, version lookup and bounds', async () => {
  const row = {...input,privateNote:'secret',body_md:'body'};
  const papers = paperHandler({query: async (sql:string, args:unknown[]) => {
    assert.match(sql,/WHERE published = true/);
    if (args.length === 1) return {rows:args[0] === input.arxiv_id ? [row] : []};
    assert.deepEqual(args,['RL','%_',1,2]);
    assert.match(sql,/ANY\(tags\)/);
    return {rows:[{total:4,items:[row]}]};
  }} as any);
  const handler = createReaderHandler({papers} as ReaderStore);
  const get = (suffix:string)=>handler(new Request('https://example.org/v1/papers'+suffix));
  const page = await (await get('?tag=RL&q=%25_&offset=2&limit=1')).json();
  assert.deepEqual(page,{items:[input],total:4,offset:2,limit:1,nextOffset:3});
  assert.deepEqual(await (await get('/2611.10611v2')).json(),{paper:{...input,body_md:'body'}});
  assert.equal((await get('/missing')).status,404);
  for (const arg of ['limit=201','limit=0','offset=-1','q='+'x'.repeat(201)]) assert.equal((await get('?'+arg)).status,400);
});
