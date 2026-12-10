import type { Metadata } from 'next';
import StorefrontView from '@/components/StorefrontView';

export default function Page() {
  return <StorefrontView initialPage="checkout" />;
}

export const metadata: Metadata = { robots: { index: false, follow: false } };
