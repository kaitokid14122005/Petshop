/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [
      {
        source: "/trangchu/trangchu/trangchu.html",
        destination: "/trangchu",
        permanent: false,
      },
      {
        source: "/asset/index.html",
        destination: "/",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
