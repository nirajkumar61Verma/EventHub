type ProviderWithServicePincodes = {
  service_areas?: { pincode?: string; enabled?: boolean }[];
  service_pincodes?: string[];
};

export function getProviderServicePincodes(provider: ProviderWithServicePincodes): string[] {
  return [...new Set([
    ...(provider.service_areas || [])
      .filter((area) => area.enabled !== false)
      .map((area) => area.pincode || ""),
    ...(provider.service_pincodes || []),
  ].filter(Boolean))].sort();
}
