import { AppState, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import type { LlamaContext } from 'llama.rn';
import { buildOfflineMessages, cleanOfflineReply, type OfflineQuestion } from '@pranora/api';

/**
 * AI models that run on the phone itself, for use without internet. The person downloads one,
 * and llama.rn (llama.cpp) runs it. Ollama is not used: it needs a computer.
 *
 * llama.rn stays at 0.9: from 0.10 it needs React Native's new architecture. Newer models such as
 * Gemma 4 came after 0.9 and do not load in it.
 */
export type OfflineModelId = 'small' | 'large';

export interface OfflineModel {
  id: OfflineModelId;
  /** A fixed version of the file, so it can never change behind our back. */
  url: string;
  bytes: number;
  /** Phone memory in GB, as sold. */
  ramGb: number;
}

export const OFFLINE_MODELS: OfflineModel[] = [
  {
    id: 'small',
    url: 'https://huggingface.co/ggml-org/gemma-3-4b-it-GGUF/resolve/d0976223747697cb51e056d85c532013931fe52e/gemma-3-4b-it-Q4_K_M.gguf',
    bytes: 2_489_757_856,
    ramGb: 6,
  },
  {
    id: 'large',
    url: 'https://huggingface.co/unsloth/gemma-3n-E4B-it-GGUF/resolve/90fa8b0e431faeae50c305828bc260d6f71720e1/gemma-3n-E4B-it-Q4_K_M.gguf',
    bytes: 4_539_054_208,
    ramGb: 8,
  },
];

export const GEMMA_TERMS_URL = 'https://ai.google.dev/gemma/terms';

export type OfflineError = 'network' | 'space' | 'damaged' | 'failed';

export interface OfflineModelState {
  status: 'none' | 'downloading' | 'paused' | 'ready';
  written: number;
  error?: OfflineError;
}

export interface OfflineAiState {
  models: Record<OfflineModelId, OfflineModelState>;
  /** The downloaded model that answers, if any. */
  activeModel: OfflineModelId | null;
}

const ACTIVE_KEY = 'pranora-offline-ai';
const resumeKey = (id: OfflineModelId) => `pranora-offline-ai-resume:${id}`;
const KEEP_AWAKE = 'offline-ai';
const FOLDER = `${FileSystem.documentDirectory}offline-ai/`;
const fileOf = (id: OfflineModelId) => `${FOLDER}${id}.gguf`;
const partOf = (id: OfflineModelId) => `${FOLDER}${id}.part`;
/** Room the phone needs besides the file itself. */
const SPARE_BYTES = 500_000_000;

/** False in browsers, in Expo Go and on 32-bit phones. */
export const canRunOfflineAi =
  Platform.OS !== 'web' &&
  Boolean(NativeModules.RNLlama) &&
  (Platform.OS === 'ios' ||
    (Device.supportedCpuArchitectures ?? []).some((name) => name === 'arm64-v8a' || name === 'x86_64'));

/** Phones report a little less memory than they are sold with. */
export const hasMemoryFor = (model: OfflineModel) =>
  Device.totalMemory === null || Device.totalMemory >= model.ramGb * 0.85 * 1e9;

// ── State ────────────────────────────────────────────────────────────────────

let state: OfflineAiState = {
  models: { small: { status: 'none', written: 0 }, large: { status: 'none', written: 0 } },
  activeModel: null,
};
const listeners = new Set<() => void>();

export const getOfflineAi = () => state;

export function subscribeOfflineAi(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function change(next: Partial<OfflineAiState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

const setModel = (id: OfflineModelId, model: OfflineModelState) =>
  change({ models: { ...state.models, [id]: model } });

/** How far an unfinished download got, and what is needed to continue it. */
async function progressOf(id: OfflineModelId): Promise<{ written: number; resumeData?: string }> {
  // Android continues from the size of the part. iOS keeps the part itself and hands out resume data.
  if (Platform.OS === 'android') {
    const written = await sizeOf(partOf(id));
    return written > 0 ? { written, resumeData: String(written) } : { written: 0 };
  }
  const saved = await AsyncStorage.getItem(resumeKey(id)).catch(() => null);
  return saved ? JSON.parse(saved) : { written: 0 };
}

const sizeOf = async (uri: string) => {
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists ? info.size : 0;
};

/** Looks at the files once, when the app starts. */
async function load() {
  if (!canRunOfflineAi) return;
  await FileSystem.makeDirectoryAsync(FOLDER, { intermediates: true }).catch(() => undefined);
  const models = { ...state.models };
  for (const { id, bytes } of OFFLINE_MODELS) {
    if ((await sizeOf(fileOf(id))) === bytes) models[id] = { status: 'ready', written: bytes };
    else {
      const { written } = await progressOf(id);
      if (written > 0) models[id] = { status: 'paused', written };
    }
  }
  const saved = await AsyncStorage.getItem(ACTIVE_KEY).catch(() => null);
  const ready = OFFLINE_MODELS.map((m) => m.id).filter((id) => models[id].status === 'ready');
  change({ models, activeModel: ready.find((id) => id === saved) ?? ready[0] ?? null });
}
const loaded = load().catch(() => undefined);

export async function selectOfflineModel(id: OfflineModelId) {
  if (state.models[id].status !== 'ready') return;
  await releaseModel();
  change({ activeModel: id });
  await AsyncStorage.setItem(ACTIVE_KEY, id).catch(() => undefined);
}

// ── Download ─────────────────────────────────────────────────────────────────

interface Download {
  id: OfflineModelId;
  task?: FileSystem.DownloadResumable;
  stopped: boolean;
  pausing?: Promise<void>;
}
let download: Download | null = null;

/** Starts a download, or continues one that was paused or cut off. One at a time. */
export async function downloadOfflineModel(id: OfflineModelId) {
  await loaded;
  const model = OFFLINE_MODELS.find((m) => m.id === id)!;
  if (!canRunOfflineAi || download || state.models[id].status === 'ready') return;

  const part = partOf(id);
  let written = 0;
  const stop = async (error?: OfflineError) => {
    written = (await progressOf(id)).written;
    setModel(id, { status: written > 0 ? 'paused' : 'none', written, error });
  };
  const run: Download = { id, stopped: false };
  download = run;

  try {
    const before = await progressOf(id);
    written = before.written;
    // The app can be closed between the last byte and the rename
    if ((await sizeOf(part)) === model.bytes) return await finish(model);
    if ((await FileSystem.getFreeDiskStorageAsync()) < model.bytes - written + SPARE_BYTES) return await stop('space');

    setModel(id, { status: 'downloading', written });
    void activateKeepAwakeAsync(KEEP_AWAKE).catch(() => undefined);
    let shown = 0;
    const task = new FileSystem.DownloadResumable(
      model.url,
      part,
      {},
      ({ totalBytesWritten }) => {
        written = totalBytesWritten;
        if (run.stopped || Date.now() - shown < 500) return;
        shown = Date.now();
        setModel(id, { status: 'downloading', written: Math.min(written, model.bytes) });
      },
      before.resumeData
    );
    if (run.stopped) return await stop();
    run.task = task;

    const result = await (before.resumeData ? task.resumeAsync() : task.downloadAsync());
    if (!result) {
      await run.pausing;
      return await stop();
    }
    // Used up; the same data cannot continue a second download
    await AsyncStorage.removeItem(resumeKey(id));
    // An error page or a wrong length would look like a model and crash later
    if (![200, 206].includes(result.status) || (await sizeOf(part)) !== model.bytes) {
      await FileSystem.deleteAsync(part, { idempotent: true });
      return await stop([200, 206].includes(result.status) ? 'damaged' : 'failed');
    }
    await finish(model);
  } catch {
    await run.pausing;
    await stop(run.stopped ? undefined : 'network').catch(() => setModel(id, { status: 'none', written: 0, error: 'failed' }));
  } finally {
    download = null;
    void Promise.resolve(deactivateKeepAwake(KEEP_AWAKE)).catch(() => undefined);
  }
}

async function finish({ id, bytes }: OfflineModel) {
  await FileSystem.moveAsync({ from: partOf(id), to: fileOf(id) });
  setModel(id, { status: 'ready', written: bytes });
  if (!state.activeModel) await selectOfflineModel(id);
}

export function pauseOfflineDownload(id: OfflineModelId) {
  if (download?.id !== id || download.stopped) return;
  const run = download;
  const written = state.models[id].written;
  run.stopped = true;
  run.pausing = (async () => {
    const paused = await run.task?.pauseAsync();
    if (Platform.OS !== 'ios' || !paused?.resumeData) return;
    await AsyncStorage.setItem(resumeKey(id), JSON.stringify({ written, resumeData: paused.resumeData }));
  })().catch(() => undefined); // already finished or failed; the download reports its own result
}

/** Removes a model, or what was downloaded of it so far. */
export async function deleteOfflineModel(id: OfflineModelId) {
  if (download?.id === id) return;
  if (state.activeModel === id) {
    await releaseModel();
    change({ activeModel: OFFLINE_MODELS.find((m) => m.id !== id && state.models[m.id].status === 'ready')?.id ?? null });
  }
  await FileSystem.deleteAsync(fileOf(id), { idempotent: true });
  await FileSystem.deleteAsync(partOf(id), { idempotent: true });
  await AsyncStorage.removeItem(resumeKey(id)).catch(() => undefined);
  setModel(id, { status: 'none', written: 0 });
}

// ── Answers ──────────────────────────────────────────────────────────────────

let context: LlamaContext | null = null;
/** Opening, answering and closing never overlap: the model is one native object. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job, job);
  queue = result.catch(() => undefined);
  return result;
}

/** Gives the phone its memory back. */
const releaseModel = () =>
  inTurn(async () => {
    const open = context;
    context = null;
    await open?.release();
  }).catch(() => undefined);

AppState.addEventListener('change', (next) => {
  if (next === 'background') void releaseModel();
});

/** Asks the model on the phone. Null when there is none, or when it gave no usable answer. */
export async function askOfflineAi(question: OfflineQuestion): Promise<string | null> {
  await loaded;
  return inTurn(async () => {
    const id = state.activeModel;
    if (!canRunOfflineAi || !id) return null;
    if (!context) {
      // Loaded only here: browsers and Expo Go do not have the native part
      const { initLlama } = require('llama.rn') as typeof import('llama.rn');
      context = await initLlama({
        model: fileOf(id),
        n_ctx: 4096,
        n_gpu_layers: Platform.OS === 'ios' ? 99 : 0,
      });
    }
    const result = await context.completion({
      messages: buildOfflineMessages(question),
      n_predict: 400,
      temperature: 0.3,
      stop: ['<end_of_turn>', '<eos>'],
    });
    return cleanOfflineReply(result.text, result.stopped_limit > 0);
  });
}
