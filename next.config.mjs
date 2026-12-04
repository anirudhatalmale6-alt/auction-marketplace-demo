const base = process.env.NEXT_BASE || '';
export default {
  output: 'export',
  basePath: base,
  assetPrefix: base || undefined,
  images: { unoptimized: true },
  trailingSlash: true,
};
