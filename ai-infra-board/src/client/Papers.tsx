import { lazy, Suspense, useEffect, useState } from 'react';
import { readService } from '../../../shared/service-client.js';
import type { Paper, PaperPage } from '../shared/papers';

const Markdown = lazy(() => import('./TopicArticle').then(m => ({default: m.TopicMarkdown})));
async function copy(id: string) {
  const command = `细聊 ${id}`;
  try { await navigator.clipboard.writeText(command); }
  catch {
    const field = document.createElement('textarea');
    field.value = command;
    document.body.append(field);
    field.select();
    try { if (!document.execCommand('copy')) throw Error(); }
    finally { field.remove(); }
  }
}
function navigate(changes: Record<string,string>) {
  const url = new URL(location.href);
  for (const [key,value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key,value);
    else url.searchParams.delete(key);
  }
  url.hash = '';
  history.pushState(null,'',url);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0,0);
}
export function Papers() {
  return <PaperView key={location.search} />;
}
function PaperView() {
  const params = new URLSearchParams(location.search);
  const id = params.get('paper'), tag = params.get('paperTag') || '', q = params.get('paperQ') || '';
  const offset = Number(params.get('paperOffset') || 0);
  const [page,setPage] = useState<PaperPage>();
  const [message,setMessage] = useState('');
  const [error,setError] = useState(false);
  const [retry,setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    const request = id ? readService<{paper:Paper}>(`papers/${id}`).then(({paper}) => ({items:[paper],total:1,nextOffset:null}))
      : readService<PaperPage>('papers?' + new URLSearchParams({tag,q,offset:String(offset)}));
    request.then(data => { if (active) setPage(data); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  },[id,tag,q,offset,retry]);
  return <section className="papers">
    {id ? <button onClick={()=>navigate({paper:''})}>返回论文列表</button> : <>
      <h1>推荐论文</h1>
      <form onSubmit={event=>{event.preventDefault(); navigate({paperQ:String(new FormData(event.currentTarget).get('q')).trim(),paperOffset:''});}}>
        <input name="q" type="search" maxLength={200} defaultValue={q} placeholder="搜索标题、摘要或推荐理由" /><button>搜索</button>
        {tag && <button type="button" onClick={()=>navigate({paperTag:'',paperOffset:''})}>{tag} ×</button>}
      </form>
    </>}
    {error ? <p role="alert">论文读取失败，请检查网络或论文地址。<button onClick={()=>setRetry(retry+1)}>重试</button></p> : !page ? <p>正在读取论文…</p> : !page.items.length && <p>没有匹配的论文</p>}
    {page?.items.map(p => <article key={p.arxiv_id} className="topicReading">
      <p><strong>{{top:'首推',picks:'精选',extra:'加餐'}[p.tier]}</strong> · {p.paper_date} · HF {p.upvotes ?? '—'} 票</p>
      <h2>{id ? p.title : <button className="paperTitle" onClick={()=>navigate({paper:p.slug})}>{p.title}</button>}</h2>
      {id && <p>{p.authors}</p>}
      {p.tags.map(t=><button key={t} onClick={()=>navigate({paper:'',paperTag:t,paperOffset:''})}>{t}</button>)}
      <p>{p.recommendation}</p>
      {id && <>
        {Object.entries({arXiv:p.arxiv_url,PDF:p.pdf_url,HuggingFace:p.hf_url}).map(([label,url])=>url && /^https:\/\//i.test(url) && <a key={label} href={url} target="_blank" rel="noopener noreferrer">{label} </a>)}
        <button onClick={()=>copy(p.arxiv_id).then(()=>setMessage('已复制，粘贴到 Orca 的 Paper Agent 聊天即可细聊'),()=>setMessage(`请手动复制：细聊 ${p.arxiv_id}`))}>复制细聊指令</button>
        <p role="status">{message}</p>
        {p.body_md ? <Suspense fallback="正在载入正文…"><Markdown body={p.body_md}/></Suspense> : <p>{p.abstract}</p>}
      </>}
    </article>)}
    {!id && page && <footer>共 {page.total} 篇 {offset > 0 && <button onClick={()=>navigate({paperOffset:String(Math.max(0,offset-50))})}>上一页</button>}
      {page.nextOffset != null && <button onClick={()=>navigate({paperOffset:String(page.nextOffset)})}>下一页</button>}</footer>}
  </section>;
}
