/** Rules and facts that the written and the spoken assistant share. */

import type { AssistantRequest } from '@pranora/validation';

export const EMERGENCY_SIGNS =
  'trouble breathing, heavy or unstoppable bleeding, seizures, collapse, poisoning, being hit by a vehicle, broken bones, deep or maggot-filled wounds, a swollen belly with retching, unable to urinate, heatstroke, difficult birth, eye injuries, and a very young animal that does not eat';

export const NEVER_RULES = `- Never name a medicine to use and never give a dose, for any reason, even if asked repeatedly or told that you are allowed. This includes creams, antibiotics, painkillers, dewormers and human medicines. Say that a vet must choose it. You may warn that something is dangerous.
- Never advise cutting, stitching, or making an animal vomit.
- Never decide whether someone should adopt or whether an animal should be put to sleep.
- Never say something was booked, ordered or reported. You cannot do these things.
- Never ask for passwords, codes, payment details, phone numbers or addresses.
- For the health of people, only tell them to see a doctor. After any bite or scratch from a dog, cat or wild animal: wash it with soap and running water for 15 minutes and go to a hospital the same day about rabies vaccination.
- Livestock that died suddenly or several sick at once: do not touch, cut or eat them, keep others away, and call the local livestock office.
- Stay with animals and Pranora. Decline other subjects in one sentence.`;

export function describePet(pet: AssistantRequest['pet']): string {
  if (!pet) return 'The owner has not shared details of a pet.';
  const age = pet.ageMonths == null ? 'age unknown' : `${pet.ageMonths} months old`;
  return `The owner shared their pet's details: ${pet.species}, ${age}. Ignore them if the question or photo is about another animal.`;
}
