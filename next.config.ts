import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Native ONNX runtime for local text-to-speech: load from node_modules, don't bundle.
  serverExternalPackages: ["kokoro-js", "@huggingface/transformers", "onnxruntime-node"],
};

export default nextConfig;
