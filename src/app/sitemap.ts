import type { MetadataRoute } from 'next';
import { readParliamentariansSnapshot } from '@/services/snapshotStore';
import { SITE_URL } from '@/lib/siteConfig';

export default function sitemap(): MetadataRoute.Sitemap {
  const snapshot = readParliamentariansSnapshot();
  const lastModified = snapshot?.updatedAt
    ? new Date(snapshot.updatedAt)
    : new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/`,
      lastModified,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/ranking`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/partidos`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/estados`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/votacoes`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/gastos`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/premiacoes`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/comparar`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/como-funciona`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.75,
    },
    {
      url: `${SITE_URL}/metodologia`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/governanca`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.65,
    },
  ];

  const parliamentarianRoutes: MetadataRoute.Sitemap = (
    snapshot?.items ?? []
  ).map((p) => ({
    url: `${SITE_URL}/parlamentar/${encodeURIComponent(p.id)}`,
    lastModified,
    changeFrequency: 'weekly',
    priority: p.excludedFromRanking ? 0.5 : 0.7,
  }));

  return [...staticRoutes, ...parliamentarianRoutes];
}
