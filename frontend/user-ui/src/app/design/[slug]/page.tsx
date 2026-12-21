import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { API_URL } from '@/lib/api';
import { Product, Template } from '@/lib/types';
import { TemplateDetail } from './TemplateDetail';

async function getTemplate(slug: string): Promise<Template | null> {
  try {
    const response = await fetch(`${API_URL}/api/templates/${slug}`, { next: { revalidate: 30 } });
    if (!response.ok) return null;
    return (await response.json()).data as Template;
  } catch {
    return null;
  }
}

async function getProduct(id: number): Promise<Product | null> {
  try {
    const response = await fetch(`${API_URL}/api/products/${id}`, { next: { revalidate: 30 } });
    if (!response.ok) return null;
    return (await response.json()).data as Product;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const template = await getTemplate(slug);
  if (!template) return { title: 'Design not found' };
  return {
    title: template.name,
    description: `${template.name} printed on a ${template.productName}. Buy as is or customise it.`,
  };
}

export default async function TemplatePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const template = await getTemplate(slug);
  if (!template) notFound();

  const product = await getProduct(template.productId);
  if (!product) notFound();

  return <TemplateDetail template={template} product={product} />;
}
