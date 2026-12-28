import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { TypedSupabaseClient } from '../client.ts';
import { getDocumentLink, isStoredDocument, storeDocumentPhotos, storeDocuments } from '../documents.ts';
import { readDataUrl, storePhotos } from '../photos.ts';

const USER = '00000000-0000-4000-8000-000000000001';
const PHOTO = `data:image/png;base64,${Buffer.from('picture').toString('base64')}`;

function storage(userId: string | null = USER, uploadError: { message: string } | null = null) {
  const uploads: Array<{ bucket: string; path: string; type: string; content: unknown }> = [];
  const links: number[] = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, content: unknown, options: { contentType: string }) => {
          uploads.push({ bucket, path, type: options.contentType, content });
          return { error: uploadError };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files.test/${path}` } }),
        createSignedUrl: async (path: string, seconds: number) => {
          links.push(seconds);
          return { data: { signedUrl: `https://files.test/${path}?signed` }, error: null };
        },
      }),
    },
  } as unknown as TypedSupabaseClient;
  return { client, uploads, links };
}

describe('Private papers', () => {
  test('a paper goes to the private bucket, in the folder of its owner', async () => {
    const { client, uploads } = storage();
    const file = new Blob(['x'], { type: 'application/pdf' });
    const [path] = await storeDocuments(client, [file]);
    assert.ok(isStoredDocument(path!));
    assert.ok(path!.startsWith(`${USER}/`) && path!.endsWith('.pdf'));
    assert.equal(uploads[0]!.bucket, 'documents');
  });

  test('sending a form again does not store the same file twice, except for another account', async () => {
    const file = new Blob(['x'], { type: 'image/png' });
    const { client, uploads } = storage();
    const first = await storeDocuments(client, [file]);
    assert.deepEqual(await storeDocuments(client, [file]), first);
    assert.equal(uploads.length, 1);

    const other = storage('00000000-0000-4000-8000-000000000002');
    assert.notDeepEqual(await storeDocuments(other.client, [file]), first);
  });

  test('photos of papers are private too', async () => {
    const { client, uploads } = storage();
    const [path] = await storeDocumentPhotos(client, [PHOTO]);
    assert.ok(isStoredDocument(path!));
    assert.equal(uploads[0]!.bucket, 'documents');
    assert.equal(uploads[0]!.type, 'image/png');
  });

  test('visitors cannot store anything, and a failed upload is an error', async () => {
    const file = new Blob(['x'], { type: 'image/png' });
    await assert.rejects(storeDocuments(storage(null).client, [file]), /Sign in/);
    await assert.rejects(storeDocumentPhotos(storage(null).client, [PHOTO]), /Sign in/);
    await assert.rejects(storePhotos(storage(null).client, [PHOTO]), /Sign in/);
    await assert.rejects(storeDocuments(storage(USER, { message: 'too big' }).client, [file]), /too big/);
  });

  test('typed links and tricky paths do not count as stored papers', () => {
    const name = '11111111-1111-4111-8111-111111111111.pdf';
    assert.equal(isStoredDocument(`${USER}/${name}`), true);
    for (const path of ['https://example.test/a.pdf', `../${USER}/${name}`, `${USER}/../${name}`, `${USER}/a.pdf`, `${USER}/${name}.html`, '']) {
      assert.equal(isStoredDocument(path), false, path);
    }
  });

  test('a link to a paper stops working after five minutes', async () => {
    const { client, links } = storage();
    await getDocumentLink(client, `${USER}/a.pdf`);
    assert.deepEqual(links, [300]);
  });
});

describe('Photos', () => {
  test('a picked photo is read back as it was', () => {
    const { type, bytes } = readDataUrl(PHOTO);
    assert.equal(type, 'image/png');
    assert.equal(Buffer.from(bytes).toString(), 'picture');
  });

  test('phones without atob read the same content', () => {
    const { atob } = globalThis;
    try {
      Reflect.deleteProperty(globalThis, 'atob');
      for (const text of ['', 'a', 'ab', 'abc', 'picture', '\u00ff\u0000\u0080']) {
        const bytes = Buffer.from(text, 'latin1');
        const read = readDataUrl(`data:image/png;base64,${bytes.toString('base64')}`).bytes;
        assert.deepEqual(Buffer.from(read), bytes);
      }
    } finally {
      globalThis.atob = atob;
    }
  });

  test('photos keep their order, and ones that already have an address are left alone', async () => {
    const { client, uploads } = storage();
    const result = await storePhotos(client, ['https://files.test/old.jpg', PHOTO]);
    assert.equal(result[0], 'https://files.test/old.jpg');
    assert.match(result[1]!, new RegExp(`^https://files\\.test/${USER}/.+\\.png$`));
    assert.equal(uploads.length, 1);
    assert.deepEqual(await storePhotos(client, null), []);
  });
});
