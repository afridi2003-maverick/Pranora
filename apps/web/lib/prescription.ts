interface MedicineRow {
  medicine: string;
  dosage?: string | null;
  frequency?: string | null;
  duration_days?: number | null;
  instructions?: string | null;
}

const filled = (value?: string | null) => Boolean(value?.trim());

/** A row the doctor never used. It is left out of the prescription. */
export const isEmptyMedicine = (row: MedicineRow) =>
  ![row.medicine, row.dosage, row.frequency, row.instructions].some(filled) && !row.duration_days;

/** What is missing from a row that was started. An unused row is missing nothing. */
export const missingFromMedicine = (row: MedicineRow) => {
  const used = !isEmptyMedicine(row);
  return { medicine: used && !filled(row.medicine), dosage: used && !filled(row.dosage) };
};
