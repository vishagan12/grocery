import StorefrontView from '@/components/StorefrontView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { alternates: { canonical: '/products/' + encodeURIComponent(id) } };
}

export default function Page() {
  return <StorefrontView initialPage="product-detail" />;
}
