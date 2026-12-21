import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listArticles,
  getArticleBySlug,
  getFeaturedArticles,
  getRelatedArticles,
  MOCK_ARTICLES,
} from '../index.ts';

test('SVC-TIPS: loads seeded articles with fallback', async () => {
  const res = await listArticles();
  assert.ok(res.data.length >= 5);
});

test('SVC-TIPS: filters articles by category', async () => {
  const res = await listArticles(null, { category: 'diet' });
  assert.ok(res.data.length > 0);
  assert.equal(res.data.every((a) => a.category === 'diet'), true);
});

test('SVC-TIPS: filters articles by species', async () => {
  const res = await listArticles(null, { species: 'cat' });
  assert.ok(res.data.length > 0);
  assert.equal(res.data.every((a) => a.species.includes('cat') || a.species.includes('all')), true);
});

test('SVC-TIPS: fetches featured articles', async () => {
  const res = await getFeaturedArticles();
  assert.ok(res.data.length > 0);
  assert.equal(res.data.every((a) => a.is_featured), true);
});

test('SVC-TIPS: retrieves article by slug in Bangla and English', async () => {
  const res = await getArticleBySlug(null, 'hot-weather-cat-hydration-care');
  assert.notEqual(res.data, null);
  assert.ok(res.data?.title_bn.includes('বিড়ালের পানিশূন্যতা'));
  assert.ok(res.data?.author_name_bn.includes('ডাঃ সাকিব হাসান'));
});

test('SVC-TIPS: retrieves related articles', async () => {
  const current = MOCK_ARTICLES[0]!;
  const res = await getRelatedArticles(null, current.slug, current.category);
  assert.equal(res.data.every((r) => r.slug !== current.slug), true);
});
