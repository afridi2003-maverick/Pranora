import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator } from '../../features/theme/primitives';
import { useLocalSearchParams } from 'expo-router';
import { ArticleDetailScreen } from '../../features/tips';
import { useLocale } from '@pranora/i18n';
import type { Article } from '@pranora/api';
import { getArticleBySlug, getRelatedArticles, MOCK_ARTICLES } from '@pranora/api';

export default function ArticleDetailRoute() {
  const { isBangla } = useLocale();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [article, setArticle] = useState<Article | null>(() => {
    return MOCK_ARTICLES.find((a) => a.slug === slug) ?? null;
  });
  const [related, setRelated] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      if (!slug) return;
      const res = await getArticleBySlug(null, slug);
      if (res.data) {
        setArticle(res.data);
        const relRes = await getRelatedArticles(null, slug, res.data.category, 3);
        setRelated(relRes.data);
      }
      setLoading(false);
    }
    loadData();
  }, [slug]);

  if (loading && !article) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator size="large" color="#16a34a" />
      </View>
    );
  }

  if (!article) {
    return (
      <View className="flex-1 items-center justify-center bg-white px-6">
        <Text className="text-sm text-gray-600 text-center">
          {isBangla ? 'এই লেখাটি পাওয়া যায়নি।' : 'This article could not be found.'}
        </Text>
      </View>
    );
  }

  return <ArticleDetailScreen article={article} relatedArticles={related} />;
}
