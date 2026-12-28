import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { getArticleBySlug, getRelatedArticles, MOCK_ARTICLES, type Article } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppStateView } from '../../components/ui';
import { ArticleDetailScreen } from '../../features/tips';
import { useLiveData } from '../../hooks/useLiveData';

interface ArticleData {
  article: Article | null;
  related: Article[];
}
const NO_ARTICLE: ArticleData = { article: null, related: [] };

export default function ArticleDetailRoute() {
  const { isBangla } = useLocale();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [{ article, related }, state] = useLiveData<ArticleData>(
    async (client) => {
      const found = await getArticleBySlug(client, slug);
      if (found.error) throw new Error(found.error);
      if (!found.data) return NO_ARTICLE;
      // The article is worth reading even when the list below it did not load
      const more = await getRelatedArticles(client, slug, found.data.category, 3);
      return { article: found.data, related: more.data };
    },
    {
      empty: NO_ARTICLE,
      sample: { article: MOCK_ARTICLES.find((a) => a.slug === slug) ?? null, related: [] },
      deps: [slug],
    }
  );

  return (
    <LoadGate state={state}>
      {article ? (
        <ArticleDetailScreen article={article} relatedArticles={related} />
      ) : (
        <AppStateView
          title={isBangla ? 'এই লেখাটি পাওয়া যায়নি।' : 'This article could not be found.'}
        />
      )}
    </LoadGate>
  );
}
