import type { TypedSupabaseClient } from '../client';

export type ServiceJobStatus = 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';

/** A booking as the sitter or trainer sees it. */
export interface ServiceJob {
  kind: 'sitting' | 'training';
  id: string;
  /** The sitting service, or the training programme. */
  service: string;
  startDate: string;
  startTime: string | null;
  /** Hours for sitting, sessions for training. */
  amount: number;
  totalPrice: number;
  address: string;
  notes: string | null;
  status: ServiceJobStatus;
  petName: string | null;
  ownerName: string | null;
  /** Only while the job is accepted or running. */
  ownerPhone: string | null;
}

export interface MyServiceJobs {
  /** False for people who are neither a sitter nor a trainer. */
  isWorker: boolean;
  jobs: ServiceJob[];
}

/** The caller's bookings as a sitter or trainer, newest day first. */
export async function getMyServiceJobs(client: TypedSupabaseClient): Promise<MyServiceJobs> {
  const { data, error } = await (client as any).rpc('get_my_service_jobs');
  if (error) throw error;
  return data as MyServiceJobs;
}

export async function updateServiceJob(
  client: TypedSupabaseClient,
  job: Pick<ServiceJob, 'kind' | 'id'>,
  status: ServiceJobStatus
): Promise<void> {
  const { error } = await (client as any).rpc('update_service_job', {
    p_kind: job.kind,
    p_booking_id: job.id,
    p_status: status,
  });
  if (error) throw error;
}

/** What a sitter or trainer can do with a job next. Keep in step with update_service_job. */
export function nextJobSteps(
  job: Pick<ServiceJob, 'status' | 'startDate'>,
  today: string
): ServiceJobStatus[] {
  if (job.status === 'pending') return ['confirmed', 'cancelled'];
  if (job.status === 'confirmed') {
    return job.startDate <= today ? ['in_progress', 'cancelled'] : ['cancelled'];
  }
  return job.status === 'in_progress' ? ['completed'] : [];
}
