import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { API_URL } from '@/lib/api';
import { Product, Template } from '@/lib/types';
import { ProductDetail } from './ProductDetail';

async function getProduct(slug: string): Promise<Product | null> {
  try {
    const response = await fetch(`${API_URL}/api/products/${slug}`, { next: { revalidate: 30 } });
    if (!response.ok) return null;
    return (await response.json()).data as Product;
  } catch {
    return null;
  }
}

async function getRelated(productId: number): Promise<Template[]> {
  try {
    const response = await fetch(`${API_URL}/api/products/${productId}/templates`, {
      next: { revalidate: 60 },
    });
    if (!response.ok) return [];
    return ((await response.json()).data ?? []) as Template[];
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: 'T-shirt not found' };
  return {
    title: product.name,
    description: product.description ?? `Customise the ${product.name} with your own artwork.`,
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const related = await getRelated(product.id);
  return <ProductDetail product={product} related={related} />;
}
