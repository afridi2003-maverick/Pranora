import { NextResponse } from 'next/server';

export async function GET() {
  const body = `# Pranora (প্রাণোরা) — Bangladesh Veterinary, Khamari & Pet Care Platform

> Pranora connects pet parents, khamaris (dairy, cattle, goat & poultry farmers), verified veterinarians, shelters, and pet supply stores across Bangladesh in Bangla (bn) and English (en).

## Core Entity & Domains
- Brand: Pranora (প্রাণোরা)
- Website: https://pranora.com.bd
- Region & Languages: Bangladesh (bn-BD, en-BD)
- Support: support@pranora.com.bd

## Primary Services
Anyone can read about the services on the home page (/bn, /en). The pages below need a free account.
- Khamari / Livestock & Poultry Vet Care:
  - /bn/services/livestock | /en/services/livestock
  - Covers cattle (cow, buffalo), goat, sheep, and poultry (broiler, layer, duck) disease treatment, emergency calving, artificial insemination, and DLS-aligned vaccination schedules (FMD, BQ, HS, Anthrax, PPR, Ranikhet/Newcastle, Gumboro).
- Verified Veterinary Clinics & 24/7 Emergency Map:
  - /bn/clinics | /en/clinics
  - /bn/map | /en/map
  - /bn/emergency | /en/emergency
- Online Tele-Vet Consultation (Audio & Video) + Digital Prescriptions:
  - /bn/online-consult | /en/online-consult
- Pet Shop, Pet Food & Supplies (bKash/Nagad/SSLCommerz + Cash on Delivery):
  - /bn/shop | /en/shop
- Pet Care Services (Grooming, Boarding, Home Vet Visit, Pet Sitting, Training, Pet Taxi):
  - /bn/services/grooming | /en/services/grooming
  - /bn/services/boarding | /en/services/boarding
  - /bn/services/home-visit | /en/services/home-visit
  - /bn/sitting | /en/sitting
  - /bn/training | /en/training
  - /bn/pet-taxi | /en/pet-taxi
- Health Records, Vaccination Tracker & Care Tips:
  - /bn/vaccination | /en/vaccination
  - /bn/tips | /en/tips
- Human-Reviewed Pet Adoption & Animal Rescue:
  - /bn/adoption | /en/adoption
  - /bn/rescue/lost-found | /en/rescue/lost-found

## Authoritative Safety Guardrails
- AI Vet Assistant (/bn/assistant, /en/assistant) provides preliminary guidance only and never replaces a licensed BVC veterinarian or prescribes prescription-only dosages.
- Adoption approvals are strictly human-reviewed by verified shelters and guardians.
`;

  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
