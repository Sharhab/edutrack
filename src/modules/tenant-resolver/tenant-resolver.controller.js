import {
  getPublicTenantPage,\n  getPublicTrustSnapshot,
  resolveTenantByDomain,
  resolveTenantBySlug,
} from "./tenant-resolver.service.js";

export async function resolveTenantBySlugHandler(req, res) {
  const data = await resolveTenantBySlug(req.params.slug);

  res.json({
    success: true,
    message: "Tenant resolved successfully",
    data,
  });
}

export async function resolveTenantByDomainHandler(req, res) {
  const data = await resolveTenantByDomain(req.params.domain);

  res.json({
    success: true,
    message: "Tenant resolved successfully",
    data,
  });
}

export async function getPublicTenantPageHandler(req, res) {
  const data = await getPublicTenantPage(req.params.slug);

  res.json({
    success: true,
    message: "Tenant page fetched successfully",
    data,
  });
}

export async function getPublicTrustSnapshotHandler(req, res) {
  const data = await getPublicTrustSnapshot();
  res.set("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
  res.json({
    success: true,
    message: "Public school community fetched successfully",
    data,
  });
}
