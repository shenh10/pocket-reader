export function normalizeId(input: string) {
  const match = /^(?:https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\/|arxiv:\s*)?(\d{2}(?:0[1-9]|1[012])\.\d{4,5})(?:v\d+)?(?:\.pdf)?(?:[?#].*)?$/i.exec(input.trim());
  if (!match) throw Error('Invalid arXiv ID');
  return match[1];
}
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export interface Paper {
  arxiv_id: string; slug: string; title: string; authors: string | null; abstract: string | null;
  arxiv_url: string; pdf_url: string | null; hf_url: string | null;
  tags: string[]; tier: 'top' | 'picks' | 'extra'; upvotes: number | null;
  paper_date: string; recommendation: string; body_md?: string | null;
}
export interface PaperPage { items: Paper[]; total: number; nextOffset: number | null }
