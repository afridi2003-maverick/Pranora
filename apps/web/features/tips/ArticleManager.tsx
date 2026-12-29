'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { pickLocale, toAsciiDigits, useLocale } from '@pranora/i18n';
import { Button, Card, ConfirmModal, Input, Textarea } from '@pranora/ui';
import { ArticleInputSchema, type Article } from '@pranora/validation';
import { AdminPager } from '../../components/AdminPager';
import { EmptyState, PageHeading } from '../../components/dashboard';
import { useToast } from '../../components/ToastProvider';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSession } from '../../hooks/useSession';
import { useStepBack } from '../../hooks/useStepBack';
import { CheckField } from '../provider/CheckField';
import { SelectField } from '../provider/SelectField';

const PAGE_SIZE = 15;
const CATEGORIES = {
  diet: 'categoryDiet',
  grooming: 'categoryGrooming',
  vaccine: 'categoryVaccine',
  health: 'categoryHealth',
  seasonal: 'categorySeasonal',
  first_aid: 'categoryFirstAid',
} as const;
type Category = keyof typeof CATEGORIES;

/** Admins write, publish and delete the articles of the Tips page. */
export function ArticleManager() {
  const { t, locale } = useLocale();
  const { authFetch } = useSession();
  const { showToast } = useToast();
  const [articles, setArticles] = useState<Article[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [editing, setEditing] = useState<Article | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Article | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    // A slow answer for another page must not replace a newer one
    const request = ++latest.current;
    setStatus('loading');
    try {
      const res = await authFetch(`/api/admin/articles?page=${page}&pageSize=${PAGE_SIZE}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (request !== latest.current) return;
      setArticles(data.items);
      setTotal(data.total);
      setStatus('ready');
    } catch {
      if (request === latest.current) setStatus('error');
    }
  }, [authFetch, page]);

  useEffect(() => {
    void load();
  }, [load]);

  // Pages start at 1 here and at 0 in useStepBack
  const stepTo = useCallback((index: number) => setPage(index + 1), []);
  useStepBack(status, articles.length, page - 1, stepTo);

  async function send(url: string, init: RequestInit) {
    setBusy(true);
    try {
      const res = await authFetch(url, init);
      if (!res.ok) throw new Error();
      showToast({ type: 'success', message: t('dash-admin:articles.saved') });
      await load();
    } catch {
      showToast({ type: 'warning', message: t('common:load.actionFailed') });
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  }

  if (editing) {
    return (
      <>
        <PageHeading title={t(`dash-admin:articles.${editing === 'new' ? 'new' : 'edit'}`)} />
        <ArticleForm
          article={editing === 'new' ? null : editing}
          onBack={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      </>
    );
  }

  return (
    <>
      <PageHeading title={t('dash-admin:articles.title')} text={t('dash-admin:articles.text')} />
      <Button onClick={() => setEditing('new')}>{t('dash-admin:articles.new')}</Button>
      {status === 'error' && (
        <p role="alert" className="text-base text-danger">
          {t('common:load.failed')}
        </p>
      )}
      {status === 'ready' && articles.length === 0 && (
        <EmptyState title={t('dash-admin:articles.empty')} />
      )}
      {status !== 'error' && (
        <ul className="space-y-3" aria-busy={status === 'loading'}>
          {articles.map((article) => (
            <li key={article.id}>
              <Card className="p-4 border-stroke-subtle flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-semibold text-content-primary break-words">
                    {pickLocale(article as Record<string, unknown>, 'title', locale)}
                  </p>
                  <p className="text-sm text-content-secondary">
                    {t(`dash-admin:articles.${article.published_at ? 'published' : 'draft'}`)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" disabled={busy} onClick={() => setEditing(article)}>
                    {t('dash-admin:articles.edit')}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      send('/api/admin/articles', {
                        method: 'PATCH',
                        body: JSON.stringify({ id: article.id, published: !article.published_at }),
                      })
                    }
                  >
                    {t(`dash-admin:articles.${article.published_at ? 'unpublish' : 'publish'}`)}
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-danger"
                    disabled={busy}
                    onClick={() => setDeleting(article)}
                  >
                    {t('dash-admin:articles.delete')}
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <AdminPager
        page={page}
        totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        onChange={setPage}
      />
      {deleting && (
        <ConfirmModal
          isOpen
          loading={busy}
          onClose={() => setDeleting(null)}
          onConfirm={() =>
            void send(`/api/admin/articles?id=${deleting.id}`, { method: 'DELETE' })
          }
          title={t('dash-admin:articles.deleteTitle')}
          message={t('dash-admin:articles.deleteText')}
          confirmLabel={t('dash-admin:articles.delete')}
          cancelLabel={t('common:actions.cancel')}
        />
      )}
    </>
  );
}

function ArticleForm({
  article,
  onBack,
  onSaved,
}: {
  article: Article | null;
  onBack: () => void;
  onSaved: () => void;
}) {
  const { t } = useLocale();
  const { authFetch } = useSession();
  const { showToast } = useToast();
  const [values, setValues] = useState({
    title_bn: article?.title_bn ?? '',
    title_en: article?.title_en ?? '',
    slug: article?.slug ?? '',
    excerpt_bn: article?.excerpt_bn ?? '',
    excerpt_en: article?.excerpt_en ?? '',
    body_bn: article?.body_bn ?? '',
    body_en: article?.body_en ?? '',
    read_time_minutes: String(article?.read_time_minutes ?? 3),
    cover_url: article?.cover_url ?? '',
  });
  const [category, setCategory] = useState<Category>((article?.category as Category) ?? 'health');
  const [featured, setFeatured] = useState(article?.is_featured ?? false);
  const [invalid, setInvalid] = useState<string[]>([]);
  const formRef = useFocusFirstError<HTMLFormElement>(invalid);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /** What a text field needs, for a one-line or a long one. */
  const field = (name: keyof typeof values, label: string) => ({
    label: t(`dash-admin:articles.${label}`),
    value: values[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { value } = e.target;
      setValues((prev) => ({ ...prev, [name]: value }));
    },
    error: invalid.includes(name) ? t(`dash-admin:articles.errors.${name}`) : undefined,
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setProblem(null);
    const result = ArticleInputSchema.safeParse({
      ...values,
      excerpt_bn: values.excerpt_bn.trim() || null,
      excerpt_en: values.excerpt_en.trim() || null,
      cover_url: values.cover_url.trim() || null,
      read_time_minutes: Number(toAsciiDigits(values.read_time_minutes.trim()) || NaN),
      category,
      is_featured: featured,
    });
    setInvalid(result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])));
    if (!result.success) return;
    setSaving(true);
    try {
      const res = await authFetch('/api/admin/articles', {
        method: 'POST',
        body: JSON.stringify({ id: article?.id ?? null, article: result.data }),
      });
      if (res.ok) {
        showToast({ type: 'success', message: t('dash-admin:articles.saved') });
        onSaved();
        return;
      }
      setProblem(t(`dash-admin:articles.${res.status === 409 ? 'slugTaken' : 'failed'}`));
    } catch {
      setProblem(t('dash-admin:articles.failed'));
    }
    setSaving(false);
  }

  return (
    <Card className="p-4 border-stroke-subtle">
      <form ref={formRef} className="space-y-4" noValidate onSubmit={submit}>
        <Input {...field('title_bn', 'titleBn')} />
        <Input {...field('title_en', 'titleEn')} />
        <Input {...field('slug', 'slug')} autoCapitalize="none" />
        <SelectField
          label={t('dash-admin:articles.category')}
          value={category}
          onChange={setCategory}
          options={(Object.keys(CATEGORIES) as Category[]).map((value) => ({
            value,
            label: t(`tips:${CATEGORIES[value]}`),
          }))}
        />
        <Textarea {...field('excerpt_bn', 'excerptBn')} rows={2} />
        <Textarea {...field('excerpt_en', 'excerptEn')} rows={2} />
        <Textarea {...field('body_bn', 'bodyBn')} rows={12} />
        <Textarea {...field('body_en', 'bodyEn')} rows={12} />
        <Input {...field('read_time_minutes', 'minutes')} inputMode="numeric" />
        <Input {...field('cover_url', 'cover')} type="url" />
        <CheckField
          label={t('dash-admin:articles.featured')}
          checked={featured}
          onChange={setFeatured}
        />
        {problem && (
          <p role="alert" className="text-base text-danger">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={saving}>
            {t('dash-admin:articles.save')}
          </Button>
          <Button type="button" variant="ghost" disabled={saving} onClick={onBack}>
            {t('dash-admin:articles.back')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
