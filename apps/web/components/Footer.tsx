'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { BiText } from './BiText';
import { ArrowUpRight, MapPin, Phone, Mail, PawPrint } from '@pranora/ui';
import { useCanUseAssistant } from '../hooks/useDashboardAccess';
import { useSession } from '../hooks/useSession';

export function Footer() {
  const { locale } = useLocale();
  const { isAuthenticated } = useSession();
  const hasAssistant = useCanUseAssistant();

  const columns = [
    {
      titleBn: 'কোম্পানি',
      titleEn: 'Company',
      links: [
        { href: `/${locale}`, labelBn: 'হোম', labelEn: 'Home' },
        { href: `/${locale}/services`, labelBn: 'সেবাসমূহ', labelEn: 'Services' },
        { href: `/${locale}/adoption`, labelBn: 'দত্তক পোর্টাল', labelEn: 'Adoption' },
        { href: `/${locale}/rescue/report`, labelBn: 'উদ্ধার রিপোর্ট', labelEn: 'Rescue Report' },
      ],
    },
    {
      titleBn: 'সেবা',
      titleEn: 'Services',
      links: [
        { href: `/${locale}/clinics`, labelBn: 'ভেট ক্লিনিক', labelEn: 'Vet Clinics' },
        ...(hasAssistant
          ? [{ href: `/${locale}/assistant`, labelBn: 'AI ভেট সহায়ক', labelEn: 'AI Vet Assistant' }]
          : []),
        { href: `/${locale}/vaccination`, labelBn: 'টিকা ও চিকিৎসা', labelEn: 'Vaccines & Health' },
        { href: `/${locale}/shop`, labelBn: 'প্রাণোরা শপ', labelEn: 'Pranora Shop' },
      ],
    },
    {
      titleBn: 'রিসোর্স',
      titleEn: 'Resources',
      links: [
        { href: `/${locale}/tips`, labelBn: 'যত্ন ও পরামর্শ', labelEn: 'Care Tips' },
        { href: `/${locale}/emergency`, labelBn: 'জরুরি সেবা', labelEn: 'Emergency SOS' },
        { href: `/${locale}/notifications`, labelBn: 'নোটিফিকেশন', labelEn: 'Notifications' },
        { href: `/${locale}/get-app`, labelBn: 'মোবাইল অ্যাপ', labelEn: 'Mobile App' },
      ],
    },
  ];

  return (
    <footer className="relative mt-16 border-t border-stroke-subtle bg-app-bg overflow-hidden">
      {/* Subtle blended atmospheric backdrop (placeholder for footer-pet.webp) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 80% 55% at 50% 85%, rgba(111, 175, 122, 0.14) 0%, transparent 70%)',
        }}
      />

      <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-16 sm:pt-20 pb-8 space-y-12">
        {/* Top Row: Left Headline + Login CTA | Right Contact Info Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-6 space-y-6">
            <h2 className="section-title text-content-primary max-w-md">
              <BiText block bn="প্রতিটি প্রাণের যত্নে, একসাথে" en="Caring for every life, together" />
            </h2>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={isAuthenticated ? `/${locale}/dashboard` : `/${locale}/login`}
                className="group inline-flex items-center gap-2 px-6 py-3 rounded-full bg-btn-primary text-btn-primary-text text-sm font-semibold hover:opacity-90 transition-opacity"
              >
                <span>
                  {isAuthenticated ? (
                    <BiText bn="ড্যাশবোর্ড" en="Dashboard" />
                  ) : (
                    <BiText bn="লগইন করুন" en="Sign In" />
                  )}
                </span>
                <ArrowUpRight className="w-4 h-4 arrow-nudge" aria-hidden="true" />
              </Link>

              <Link
                href={`/${locale}/emergency`}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-emergency-600/40 bg-emergency-600/10 text-danger hover:bg-emergency-600/20 text-sm font-semibold transition-colors"
              >
                <span><BiText bn="জরুরি সহায়তা" en="Emergency Help" /></span>
              </Link>
            </div>
          </div>

          {/* Real Contact Data Grid (Office hours hidden — no real data source) */}
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-6 lg:pl-8">
            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary">
                <MapPin className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                <span><BiText bn="অবস্থান" en="Location" /></span>
              </p>
              <p className="text-sm font-medium text-content-primary">
                <BiText block bn="ঢাকা, বাংলাদেশ" en="Dhaka, Bangladesh" />
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary">
                <Phone className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                <span><BiText bn="হেল্পলাইন" en="Helpline" /></span>
              </p>
              <p className="text-sm font-medium text-content-primary">+880 9612-PRANORA</p>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary">
                <Mail className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                <span><BiText bn="ইমেইল" en="Email" /></span>
              </p>
              <a
                href="mailto:pranora9@gmail.com"
                className="block text-sm font-medium text-content-primary hover:text-accent transition-colors"
              >
                pranora9@gmail.com
              </a>
            </div>
          </div>
        </div>

        {/* Thin Divider */}
        <div className="border-t border-stroke-subtle" />

        {/* 3 Link Columns (existing routes only) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-8">
          {columns.map((col) => (
            <div key={col.titleEn} className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">
                <BiText block bn={col.titleBn} en={col.titleEn} />
              </h3>
              <ul className="space-y-2.5">
                {col.links.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-sm text-content-secondary hover:text-content-primary transition-colors"
                    >
                      <BiText block bn={item.labelBn} en={item.labelEn} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Giant Full-Width Faded Wordmark (not clipped) */}
        <div className="pt-4 pb-2 select-none overflow-visible text-center" aria-hidden="true">
          <div className="inline-flex items-center justify-center gap-3 text-content-primary opacity-[0.06] font-bold leading-[1.15] tracking-normal text-[clamp(56px,15vw,190px)]">
            <PawPrint className="w-[0.7em] h-[0.7em] shrink-0" strokeWidth={1.6} />
            <span><BiText bn="প্রাণোরা" en="Pranora" /></span>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="border-t border-stroke-subtle pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-content-secondary">
          <p>© 2026 Pranora. <BiText bn="সর্বস্বত্ব সংরক্ষিত।" en="All rights reserved." /></p>
          <div className="flex items-center gap-5">
            <Link href={`/${locale}/terms`} className="hover:text-content-primary transition-colors">
              <BiText bn="ব্যবহারের শর্তাবলী" en="Terms" />
            </Link>
            <Link href={`/${locale}/privacy`} className="hover:text-content-primary transition-colors">
              <BiText bn="গোপনীয়তা নীতি" en="Privacy" />
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
