import React, { useState } from 'react';
import { View } from 'react-native';
import type { TypedSupabaseClient } from '@pranora/api';
import { pickLocale, toAsciiDigits, useLocale } from '@pranora/i18n';
import { ArticleInputSchema, type Article, type ArticleInput } from '@pranora/validation';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormSheet } from '../../components/FormSheet';
import { LoadGate } from '../../components/LoadGate';
import { Pager, useStepBack } from '../../components/Pager';
import { SwitchRow } from '../../components/SwitchRow';
import { AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { webApi, WebApiError } from '../../lib/web-api';
import { Btn, Card, Choices, Notice, Page, StatusTag, Txt } from '../payments/kit';

const PAGE_SIZE = 15;
const NOTHING = { items: [], total: 0 };
const PATH = '/api/admin/articles';
const CATEGORIES = {
  diet: 'categoryDiet',
  grooming: 'categoryGrooming',
  vaccine: 'categoryVaccine',
  health: 'categoryHealth',
  seasonal: 'categorySeasonal',
  first_aid: 'categoryFirstAid',
} as const;
type Category = keyof typeof CATEGORIES;

/** Admins write, publish and delete the articles of the Tips screen. */
export function ArticleManager() {
  const { t, locale } = useLocale();
  const text = (key: string) => t(`dash-admin:articles.${key}`);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Article | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Article | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [{ items, total }, state] = useLiveData<{ items: Article[]; total: number }>(
    (client) => webApi(client, `${PATH}?page=${page + 1}&pageSize=${PAGE_SIZE}`),
    { empty: NOTHING, sample: NOTHING, deps: [page] }
  );
  useStepBack(state.status, items.length, page, setPage);

  const change = async (run: (client: TypedSupabaseClient) => Promise<unknown>) => {
    setBusy(true);
    const { error } = await state.save(async (client) => {
      await run(client);
    });
    setBusy(false);
    setDeleting(null);
    setNotice(error ?? text('saved'));
  };

  /** Gives the message to show when it was not saved. */
  const save = async (article: ArticleInput): Promise<string | null> => {
    const id = editing === 'new' ? null : (editing?.id ?? null);
    const { error } = await state.save(
      async (client) => {
        await webApi(client, PATH, { method: 'POST', body: { id, article } });
      },
      (problem) =>
        text(problem instanceof WebApiError && problem.status === 409 ? 'slugTaken' : 'failed')
    );
    if (error) return error;
    setEditing(null);
    setNotice(text('saved'));
    return null;
  };

  return (
    <Page title={text('title')} subtitle={text('text')}>
      <Notice text={notice} />
      <Btn
        label={text('new')}
        onPress={() => {
          setNotice(null);
          setEditing('new');
        }}
      />
      <LoadGate state={state}>
        {items.length === 0 && <Txt tone="textSecondary">{text('empty')}</Txt>}
        {items.map((article) => (
          <Card key={article.id}>
            <Txt size={16} bold>
              {pickLocale(article as Record<string, unknown>, 'title', locale)}
            </Txt>
            <View style={{ flexDirection: 'row' }}>
              <StatusTag
                status={article.published_at ? 'verified' : 'draft'}
                label={text(article.published_at ? 'published' : 'draft')}
              />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Btn
                flex
                kind="secondary"
                label={text('edit')}
                disabled={busy}
                onPress={() => {
                  setNotice(null);
                  setEditing(article);
                }}
              />
              <Btn
                flex
                kind="secondary"
                label={text(article.published_at ? 'unpublish' : 'publish')}
                disabled={busy}
                onPress={() =>
                  void change((client) =>
                    webApi(client, PATH, {
                      method: 'PATCH',
                      body: { id: article.id, published: !article.published_at },
                    })
                  )
                }
              />
              <Btn
                flex
                kind="danger"
                label={text('delete')}
                disabled={busy}
                onPress={() => setDeleting(article)}
              />
            </View>
          </Card>
        ))}
        <Pager
          page={page}
          hasMore={(page + 1) * PAGE_SIZE < total}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          onChange={setPage}
        />
      </LoadGate>

      {editing && (
        <ArticleForm
          article={editing === 'new' ? null : editing}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          danger
          title={text('deleteTitle')}
          text={text('deleteText')}
          confirmLabel={text('delete')}
          busy={busy}
          onConfirm={() =>
            void change((client) =>
              webApi(client, `${PATH}?id=${deleting.id}`, { method: 'DELETE' })
            )
          }
          onClose={() => setDeleting(null)}
        />
      )}
    </Page>
  );
}

function ArticleForm({
  article,
  onSave,
  onClose,
}: {
  article: Article | null;
  onSave: (article: ArticleInput) => Promise<string | null>;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const text = (key: string) => t(`dash-admin:articles.${key}`);
  const [initial] = useState({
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
  const [values, setValues] = useState(initial);
  const [category, setCategory] = useState<Category>((article?.category as Category) ?? 'health');
  const [isFeatured, setIsFeatured] = useState(article?.is_featured ?? false);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  const field = (name: keyof typeof values, label: string) => ({
    label: text(label),
    value: values[name],
    onChangeText: (value: string) => setValues((prev) => ({ ...prev, [name]: value })),
    error: invalid.includes(name) ? text(`errors.${name}`) : undefined,
  });

  const requestClose = () => {
    if (isSaving) return;
    if (JSON.stringify(values) === JSON.stringify(initial)) onClose();
    else setIsLeaving(true);
  };

  const submit = async () => {
    setProblem(null);
    const result = ArticleInputSchema.safeParse({
      ...values,
      excerpt_bn: values.excerpt_bn.trim() || null,
      excerpt_en: values.excerpt_en.trim() || null,
      cover_url: values.cover_url.trim() || null,
      read_time_minutes: Number(toAsciiDigits(values.read_time_minutes.trim()) || NaN),
      category,
      is_featured: isFeatured,
    });
    const fields = result.success ? [] : result.error.issues.map((issue) => String(issue.path[0]));
    setInvalid(fields);
    if (!result.success) {
      // The field itself may be far up the form
      setProblem(text(`errors.${fields[0]}`));
      return;
    }
    setIsSaving(true);
    const failed = await onSave(result.data);
    if (!failed) return;
    setProblem(failed);
    setIsSaving(false);
  };

  return (
    <FormSheet title={text(article ? 'edit' : 'new')} onClose={requestClose}>
      <AppTextField {...field('title_bn', 'titleBn')} />
      <AppTextField {...field('title_en', 'titleEn')} />
      <AppTextField {...field('slug', 'slug')} autoCapitalize="none" autoCorrect={false} />
      <Txt bold>{text('category')}</Txt>
      <Choices
        value={category}
        onChange={setCategory}
        options={(Object.keys(CATEGORIES) as Category[]).map((id) => ({
          id,
          label: t(`tips:${CATEGORIES[id]}`),
        }))}
      />
      <AppTextField {...field('excerpt_bn', 'excerptBn')} multiline />
      <AppTextField {...field('excerpt_en', 'excerptEn')} multiline />
      <AppTextField {...field('body_bn', 'bodyBn')} multiline style={{ minHeight: 220 }} />
      <AppTextField {...field('body_en', 'bodyEn')} multiline style={{ minHeight: 220 }} />
      <AppTextField {...field('read_time_minutes', 'minutes')} keyboardType="number-pad" />
      <AppTextField {...field('cover_url', 'cover')} keyboardType="url" autoCapitalize="none" />
      <SwitchRow label={text('featured')} value={isFeatured} onChange={setIsFeatured} />
      {problem && <Txt tone="dangerText">{problem}</Txt>}
      <Btn label={text('save')} disabled={isSaving} onPress={() => void submit()} />
      <Btn kind="secondary" label={text('back')} disabled={isSaving} onPress={requestClose} />
      {isLeaving && (
        <ConfirmDialog
          danger
          title={t('dash-work:vendor.form.discardTitle')}
          text={text('discardText')}
          confirmLabel={t('dash-work:vendor.form.discard')}
          cancelLabel={t('dash-work:vendor.form.keepEditing')}
          onConfirm={onClose}
          onClose={() => setIsLeaving(false)}
        />
      )}
    </FormSheet>
  );
}
