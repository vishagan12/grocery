import StorefrontView from '@/components/StorefrontView';

export const metadata = { alternates: { canonical: '/products' } };

export default function Page() {
  return <StorefrontView initialPage="products" />;
}
