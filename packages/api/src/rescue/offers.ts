import type { AnimalReportRow, RescueAssignmentWithReport } from './index';

/** Joins assignment rows with their full report, or with its preview when that is all we may see. */
export function withOfferPreviews(rows: any[], previews: any[]): RescueAssignmentWithReport[] {
  const previewByAssignment = new Map(previews.map((p) => [p.assignment_id, p]));
  return rows.flatMap(({ rescue_case, ...assignment }) => {
    if (!rescue_case) return [];
    const { report: fullReport, ...rescueCase } = rescue_case;
    if (fullReport) return [{ assignment, rescueCase, report: fullReport }];

    const preview = previewByAssignment.get(assignment.id);
    if (!preview) return [];
    const { assignment_id: _id, report_id, approx_lat, approx_lng, ...shared } = preview;
    const report: AnimalReportRow = {
      ...shared,
      id: report_id,
      reporter_id: '',
      pet_id: null,
      contact_phone: null,
      location: null,
      lat: approx_lat,
      lng: approx_lng,
      duplicate_of: null,
      reviewed_by: null,
      reviewed_at: null,
    };
    return [{ assignment, rescueCase, report }];
  });
}
