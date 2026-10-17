import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        // Public MP4s are static files; pin the MIME type so players and
        // `curl -I` see `video/mp4` instead of a generic octet-stream.
        source: "/media/:path*.mp4",
        headers: [
          { key: "Content-Type", value: "video/mp4" },
          { key: "Accept-Ranges", value: "bytes" },
          { key: "X-Robots-Tag", value: "all" },
        ],
      },
    ];
  },
};

export default nextConfig;
