import { test, expect } from '@playwright/test';
test('论文筛选、阅读和细聊', async ({page,context}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  const paper = {arxiv_id:'2611.10611', slug:'example',title:'Example',tier:'top',tags:['RL'],body_md:'## Mechanism'};
  await page.route('**/pocket-reader/v1/**',route=>{
    const url = new URL(route.request().url());
    const items = url.searchParams.get('tag') === 'RL' ? [paper] : [paper,{...paper,arxiv_id:'2611.10612',title:'Other',tags:[]}];
    return route.fulfill({headers:{'access-control-allow-origin':'*'},json:url.pathname.endsWith('/example') ? {paper} : {items,total:items.length,nextOffset:null}});
  });
  await page.goto('/pocket-reader/ai-infra-board/index.html?view=topics');
  await page.getByRole('button',{name:'论文'}).click();
  await expect(page.getByText('Other')).toBeVisible();
  await page.getByText('RL',{exact:true}).click();
  await expect(page.getByText('Other')).toHaveCount(0);
  await page.getByText('Example').click();
  await expect(page.getByRole('heading',{name:'Mechanism'})).toBeVisible();
  await page.getByText('复制细聊指令').click();
  await expect(page.getByText(/已复制/)).toBeVisible();
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('细聊 2611.10611');
});
