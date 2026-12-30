'use client';

import React from 'react';
import Link from 'next/link';
import { Siren, ClipboardList, Phone, MapIcon, Bot } from '@pranora/ui';
import { useLocale } from '@pranora/i18n';
import { useCanUseAssistant } from '../../../hooks/useDashboardAccess';

export default function EmergencyPage() {
  const { locale, isBangla } = useLocale();
  const hasAssistant = useCanUseAssistant();

  return (
    <div className="min-h-screen bg-danger-soft text-content-primary">
      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Hero Banner */}
        <div className="bg-emergency-600 rounded-3xl p-6 sm:p-8 shadow-lg text-white">
          <h1 className="text-2xl sm:text-3xl font-black mb-2 flex items-center gap-2">
            <span><Siren className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            {isBangla ? 'জরুরি ভেটেরিনারি সেবা' : 'Emergency Veterinary Help'}
          </h1>
          <p className="text-white text-sm sm:text-base">
            {isBangla
              ? 'প্রাণোরা জরুরি নেটওয়ার্ক: নিকটস্থ ২৪/৭ ক্লিনিক ও ট্রায়াজ সাপোর্ট'
              : 'Pranora Emergency Network: Nearest 24/7 clinics and emergency triage support'}
          </p>
        </div>

        {/* First-Aid Guidelines */}
        <div className="bg-app-card rounded-2xl p-6 border border-danger-line shadow-sm">
          <h2 className="text-lg font-bold text-content-primary mb-3 flex items-center gap-2">
            <span><ClipboardList className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            {isBangla ? 'জরুরি প্রাথমিক সতর্কতা' : 'Urgent First-Aid Precautions'}
          </h2>
          <ul className="space-y-2 text-sm text-content-primary leading-relaxed">
            <li className="flex items-start gap-2">
              <span className="text-danger mt-0.5">•</span>
              {isBangla
                ? 'পোষা প্রাণীকে শান্ত রাখুন এবং শ্বাস চলাচলের পথ খোলা রাখুন।'
                : 'Keep your pet calm and ensure airways are unobstructed.'}
            </li>
            <li className="flex items-start gap-2">
              <span className="text-danger mt-0.5">•</span>
              {isBangla
                ? 'রক্তপাত হলে পরিষ্কার কাপড় দিয়ে মৃদু চাপ দিয়ে রাখুন।'
                : 'For bleeding, apply gentle direct pressure with a clean cloth.'}
            </li>
            <li className="flex items-start gap-2">
              <span className="text-danger mt-0.5">•</span>
              {isBangla
                ? 'চিকিৎসকের নির্দেশনা ছাড়া কোনো ওষুধ বা বমি করানোর চেষ্টা করবেন না।'
                : 'Do not administer medications or induce vomiting without vet instruction.'}
            </li>
            <li className="flex items-start gap-2">
              <span className="text-danger mt-0.5">•</span>
              {isBangla
                ? 'পোষা প্রাণী খিঁচুনিতে থাকলে ধারালো বা কঠিন বস্তু সরিয়ে জোর করে ধরবেন না।'
                : 'During seizures, clear away sharp or hard objects and do not restrain your pet.'}
            </li>
          </ul>
        </div>

        {/* Hotline Card */}
        <div className="bg-app-card rounded-2xl p-6 border border-danger-line shadow-sm">
          <h2 className="text-base font-bold text-content-primary mb-1 flex items-center gap-2">
            <span><Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            {isBangla ? 'কেন্দ্রীয় জরুরি হটলাইন' : 'Central Emergency Hotline'}
          </h2>
          <p className="text-danger font-black text-2xl mb-4">
            +880 1711-223344
          </p>
          <a
            href="tel:+8801711223344"
            className="inline-flex items-center justify-center w-full sm:w-auto px-6 py-3 bg-emergency-600 hover:bg-emergency-700 text-white font-bold text-sm rounded-xl shadow transition"
          >
            <Phone className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'এখনই কল করুন' : 'Call Emergency Hotline'}
          </a>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            href={`/${locale}/map?emergency=true`}
            className="flex-1 flex items-center justify-center gap-2 py-4 bg-emergency-600 hover:bg-emergency-700 text-white font-black text-base rounded-xl shadow transition text-center"
          >
            <MapIcon className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'জরুরি ক্লিনিক ম্যাপ দেখুন' : 'View Emergency Clinic Map'}
          </Link>

          {hasAssistant && (
            <Link
              href={`/${locale}/assistant`}
              className="flex-1 flex items-center justify-center gap-2 py-4 bg-app-card hover:bg-app-elevated border border-stroke-medium text-content-primary font-semibold text-sm rounded-xl transition text-center"
            >
              <Bot className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'এআই সহকারীর সাথে কথা বলুন' : 'Talk to AI Assistant'}
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}
