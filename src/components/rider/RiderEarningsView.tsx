'use client';

import { Wallet } from 'lucide-react';

export function RiderEarningsView({ lang = 'en' }: { lang?: 'en' | 'ta' }) {
  return (
    <section className="max-w-md mx-auto rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2">
      <Wallet aria-hidden="true" className="h-5 w-5 text-[#047857]" />
      <h2 className="text-xl font-black text-[#0F172A]">
        {lang === 'ta' ? 'வருமானம் & ரொக்கம்' : 'Earnings & Cash'}
      </h2>
      <p className="text-sm text-[#475569]">
        {lang === 'ta'
          ? 'வருமானம் மற்றும் ரொக்கக் கணக்கிற்கு கடையை அணுகவும்.'
          : 'Contact the store for your confirmed rider payout and cash settlement.'}
      </p>
    </section>
  );
}
