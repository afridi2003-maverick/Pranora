'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Globe } from '@pranora/ui';
import type { Locale } from '@pranora/types';

export default function LanguageOnboardingPage() {
  const router = useRouter();
  const { locale, setLocale, isBangla } = useLocale();
  const [selectedLocale, setSelectedLocale] = useState<Locale>(locale);

  const handleSelect = async (loc: Locale) => {
    setSelectedLocale(loc);
    await setLocale(loc);
  };

  const handleContinue = () => {
    router.push(`/${selectedLocale}/login`);
  };

  return (
    <div className="min-h-screen bg-app-bg text-content-primary flex flex-col">
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-lg">
          {/* Header */}
          <div className="text-center mb-8">
            <span className="text-4xl mb-3 inline-block"><Globe className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <h1 className="text-2xl sm:text-3xl font-bold font-bangla text-accent">
              {isBangla ? 'ভাষা বেছে নিন' : 'Choose Your Language'}
            </h1>
            <p className="text-sm text-content-secondary mt-2 font-bangla max-w-md mx-auto">
              {isBangla
                ? 'প্রাণোরা বাংলায় সম্পূর্ণ সেবা প্রদান করে। আপনি যেকোনো সময় সেটিংসে ভাষা পরিবর্তন করতে পারবেন।'
                : 'Pranora is bilingual. You can switch your preferred language anytime in settings.'}
            </p>
          </div>

          <Card className="p-6 sm:p-8 bg-app-card shadow-md rounded-2xl border border-stroke-subtle">
            <div
              role="group"
              aria-label={isBangla ? 'ভাষা বেছে নিন' : 'Choose Your Language'}
              className="space-y-4 mb-8"
            >
              {/* Option 1: Bangla (Default) */}
              <button
                type="button"
                aria-pressed={selectedLocale === 'bn'}
                onClick={() => handleSelect('bn')}
                className={`w-full text-left p-5 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${
                  selectedLocale === 'bn'
                    ? 'border-stroke-active bg-app-tinted shadow-sm'
                    : 'border-stroke-subtle hover:border-stroke-medium bg-app-card'
                }`}
              >
                <span className="flex items-center gap-4">
                  <span className="w-12 h-12 rounded-full bg-app-tinted flex items-center justify-center text-xl font-bold text-accent">
                    বাং
                  </span>
                  <span className="block">
                    <span className="flex items-center gap-2">
                      <span className="text-lg font-bold text-content-primary font-bangla">
                        বাংলা
                      </span>
                      <span className="text-xs bg-green-600 text-white px-2 py-0.5 rounded-full font-bangla">
                        {isBangla ? 'ডিফল্ট' : 'Default'}
                      </span>
                    </span>
                    <span className="block text-xs text-content-secondary mt-0.5 font-bangla">
                      আপনার পোষা প্রাণীর সম্পূর্ণ সেবা বাংলায়
                    </span>
                  </span>
                </span>

                <span className="w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors border-stroke-active">
                  {selectedLocale === 'bn' && (
                    <span className="block w-3.5 h-3.5 rounded-full bg-green-600" />
                  )}
                </span>
              </button>

              {/* Option 2: English */}
              <button
                type="button"
                aria-pressed={selectedLocale === 'en'}
                onClick={() => handleSelect('en')}
                className={`w-full text-left p-5 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${
                  selectedLocale === 'en'
                    ? 'border-stroke-active bg-app-tinted shadow-sm'
                    : 'border-stroke-subtle hover:border-stroke-medium bg-app-card'
                }`}
              >
                <span className="flex items-center gap-4">
                  <span className="w-12 h-12 rounded-full bg-app-elevated flex items-center justify-center text-xl font-bold text-content-primary">
                    EN
                  </span>
                  <span className="block">
                    <span className="block text-lg font-bold text-content-primary">
                      English
                    </span>
                    <span className="block text-xs text-content-secondary mt-0.5">
                      Complete pet care services in English
                    </span>
                  </span>
                </span>

                <span className="w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors border-stroke-active">
                  {selectedLocale === 'en' && (
                    <span className="block w-3.5 h-3.5 rounded-full bg-green-600" />
                  )}
                </span>
              </button>
            </div>

            {/* Continue Button */}
            <Button
              variant="primary"
              size="lg"
              onClick={handleContinue}
              className="w-full font-bangla"
            >
              {selectedLocale === 'bn' ? 'চালিয়ে যান →' : 'Continue →'}
            </Button>
          </Card>
        </div>
      </main>
    </div>
  );
}
