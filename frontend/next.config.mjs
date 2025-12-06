/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone', // required for the tiny, self-contained runtime image
  images: {
    unoptimized: true,
  },
 experimental: {
    serverComponentsExternalPackages: ["konva", "react-konva"],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals.push({
        canvas: "canvas"
      });
    }
    return config;
  },
};
export default nextConfig;