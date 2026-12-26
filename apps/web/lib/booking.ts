/** Clinics work in Dhaka time, whatever the visitor's device is set to. */
const DHAKA = 'Asia/Dhaka';

export const toDhakaDate = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: DHAKA });

export const formatTime = (iso: string, isBangla: boolean) =>
  new Date(iso).toLocaleTimeString(isBangla ? 'bn-BD' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: DHAKA,
  });

/** "25 Dec", for places too small for the full date. */
export const formatDay = (iso: string, isBangla: boolean) =>
  new Date(iso).toLocaleDateString(isBangla ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: DHAKA,
  });

export const formatDateTime = (iso: string | null | undefined, isBangla: boolean) =>
  iso
    ? new Date(iso).toLocaleString(isBangla ? 'bn-BD' : 'en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: DHAKA,
      })
    : '—';
