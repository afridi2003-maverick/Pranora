'use client';

import React from 'react';
import { useParams, notFound } from 'next/navigation';
import { ArticleDetail } from '../../../../features/tips';
import type { Article, TypedSupabaseClient } from '@pranora/api';
import { getArticleBySlug, getRelatedArticles } from '@pranora/api';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';

export default function ArticleDetailPage() {
  const params = useParams();
  const slug = (params?.slug as string) ?? '';
  const load = async (client: TypedSupabaseClient | null) => {
    const res = await getArticleBySlug(client, slug);
    if (res.error) throw new Error(res.error);
    if (!res.data) return { article: null, related: [] };
    const more = await getRelatedArticles(client, slug, res.data.category, 3);
    return { article: res.data, related: more.data };
  };
  const [{ article, related }, , loadState] = useLiveData<{
    article: Article | null;
    related: Article[];
  }>(load, {
    empty: { article: null, related: [] },
    sample: () => load(null),
    deps: [slug],
    requireAuth: false,
  });

  if (loadState.status === 'ready' && !article) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-app-bg">
      <main className="max-w-6xl mx-auto px-4 py-8 sm:py-12">
        <LoadGate state={loadState}>
          {article && <ArticleDetail article={article} relatedArticles={related} />}
        </LoadGate>
      </main>
    </div>
  );
}
